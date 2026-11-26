import crypto from "node:crypto";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import cassandra from "cassandra-driver";
import { initAudit, flushAudit, cass } from "../backend/src/services/audit.js";
import { Audit, db } from "../backend/src/config/db.js";
const keyspace = "medical_restore_" + crypto.randomBytes(6).toString("hex"),
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "medical-cassandra-"));
let created = false;
try {
  await initAudit();
  const audit = await Audit.create({
    action: "SYNTHETIC_RESTORE_TEST",
    outcome: "OK",
  });
  while ((await Audit.count({ where: { deliveredAt: null } })) > 0)
    await flushAudit();
  const day = audit.createdAt.toISOString().slice(0, 10);
  const query = () =>
    cass.execute("SELECT * FROM medical_audit.events WHERE day=?", [day], {
      prepare: true,
    });
  let all = (await query()).rows;
  assert.equal(
    all.filter((r) => r.outbox_id.toString() === audit.id).length,
    1,
  );
  await audit.update({ deliveredAt: null });
  await flushAudit();
  all = (await query()).rows;
  assert.equal(
    all.filter((r) => r.outbox_id.toString() === audit.id).length,
    1,
  );
  const rows = all.map((r) =>
    Object.fromEntries(
      Object.entries(r).map(([k, v]) => [k, v === null ? null : v.toString()]),
    ),
  );
  const backup = path.join(dir, "audit.json");
  fs.writeFileSync(backup, JSON.stringify(rows));
  await cass.execute(
    `CREATE KEYSPACE ${keyspace} WITH replication={'class':'SimpleStrategy','replication_factor':1}`,
  );
  created = true;
  await cass.execute(
    `CREATE TABLE ${keyspace}.events (day text,event_id timeuuid,outbox_id uuid,actor_id uuid,record_id uuid,action text,outcome text,context text,PRIMARY KEY(day,event_id))`,
  );
  for (const row of JSON.parse(fs.readFileSync(backup))) {
    await cass.execute(
      `INSERT INTO ${keyspace}.events (day,event_id,outbox_id,actor_id,record_id,action,outcome,context) VALUES (?,?,?,?,?,?,?,?)`,
      [
        row.day,
        cassandra.types.TimeUuid.fromString(row.event_id),
        cassandra.types.Uuid.fromString(row.outbox_id),
        row.actor_id ? cassandra.types.Uuid.fromString(row.actor_id) : null,
        row.record_id ? cassandra.types.Uuid.fromString(row.record_id) : null,
        row.action,
        row.outcome,
        row.context || "{}",
      ],
      { prepare: true },
    );
  }
  const restored = (
    await cass.execute(`SELECT * FROM ${keyspace}.events WHERE day=?`, [day], {
      prepare: true,
    })
  ).rows;
  assert.equal(restored.length, rows.length);
  console.log(
    `PASS Cassandra outbox delivery, deterministic replay, logical backup/restore: ${rows.length} events.`,
  );
} finally {
  if (created) await cass.execute(`DROP KEYSPACE ${keyspace}`);
  await cass.shutdown();
  await db.close();
  fs.rmSync(dir, { recursive: true, force: true });
}
