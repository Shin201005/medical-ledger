import crypto from "node:crypto";
import { signAudit, validAudit } from "./audit-signature.js";
import { AppError } from "../utils/errors.js";
import cassandra from "cassandra-driver";
import { requestContext } from "./request-context.js";
import { Audit } from "../config/db.js";
export const cass = new cassandra.Client({
  contactPoints: (process.env.CASSANDRA_HOST || "localhost").split(","),
  localDataCenter: "datacenter1",
  queryOptions: {
    consistency: (process.env.CASSANDRA_HOST || "localhost").includes(",")
      ? cassandra.types.consistencies.localQuorum
      : cassandra.types.consistencies.localOne,
  },
  credentials: process.env.CASSANDRA_USERNAME
    ? {
        username: process.env.CASSANDRA_USERNAME,
        password: process.env.CASSANDRA_PASSWORD,
      }
    : undefined,
});
export async function audit(
  actorId,
  action,
  recordId = null,
  outcome = "OK",
  transaction,
) {
  const row = {
    id: crypto.randomUUID(),
    actorId,
    recordId,
    action,
    outcome,
    createdAt: new Date(),
    context: { ...(requestContext.getStore() || { source: "background" }) },
  };
  return Audit.create(
    { ...row, ...signAudit(row, process.env.AUDIT_SIGNING_KEY) },
    { transaction },
  );
}
export async function initAudit() {
  if (process.env.AUDIT_AUTO_SCHEMA === "false") return;
  await cass.execute(
    "CREATE KEYSPACE IF NOT EXISTS medical_audit WITH replication = {'class':'SimpleStrategy','replication_factor':1}",
  );
  await cass.execute(
    "CREATE TABLE IF NOT EXISTS medical_audit.events (day text, event_id timeuuid, outbox_id uuid, actor_id uuid, record_id uuid, action text, outcome text, context text, PRIMARY KEY(day,event_id))",
  );
  const columns = await cass.execute(
    "SELECT column_name FROM system_schema.columns WHERE keyspace_name = ? AND table_name = ?",
    ["medical_audit", "events"],
    { prepare: true },
  );
  for (const name of ["event_hash", "event_signature"])
    if (!columns.rows.some((column) => column.column_name === name))
      await cass.execute(`ALTER TABLE medical_audit.events ADD ${name} text`);
  if (!columns.rows.some((column) => column.column_name === "context"))
    await cass.execute("ALTER TABLE medical_audit.events ADD context text");
}
export async function flushAudit(
  client = cass,
  { adoptTrustedLegacy = false } = {},
) {
  const rows = await Audit.findAll({
    where: { deliveredAt: null },
    limit: 100,
    order: [["createdAt", "ASC"]],
  });
  for (const r of rows) {
    if (!r.eventHash)
      await r.update(signAudit(r, process.env.AUDIT_SIGNING_KEY));
    if (!validAudit(r, process.env.AUDIT_SIGNING_KEY))
      throw new AppError(409, "AUDIT_INTEGRITY_FAILURE");
    const day = r.createdAt.toISOString().slice(0, 10);
    const eventId = cassandra.types.TimeUuid.fromDate(
      r.createdAt,
      0,
      Buffer.from(r.id.replaceAll("-", "").slice(0, 12), "hex"),
      Buffer.from(r.id.replaceAll("-", "").slice(12, 16), "hex"),
    );
    const values = [
      day,
      eventId,
      cassandra.types.Uuid.fromString(r.id),
      r.actorId ? cassandra.types.Uuid.fromString(r.actorId) : null,
      r.recordId ? cassandra.types.Uuid.fromString(r.recordId) : null,
      r.action,
      r.outcome,
      JSON.stringify(r.context || {}),
      r.eventHash,
      r.eventSignature,
    ];
    const result = await client.execute(
      "INSERT INTO medical_audit.events (day,event_id,outbox_id,actor_id,record_id,action,outcome,context,event_hash,event_signature) VALUES (?,?,?,?,?,?,?,?,?,?) IF NOT EXISTS",
      values,
      { prepare: true },
    );
    if (!result.first()["[applied]"]) {
      const stored = result.first();
      const original = {
        id: String(stored.outbox_id),
        actorId: stored.actor_id ? String(stored.actor_id) : null,
        recordId: stored.record_id ? String(stored.record_id) : null,
        createdAt: r.createdAt,
        action: stored.action,
        outcome: stored.outcome,
        context: JSON.parse(stored.context || "{}"),
        eventHash: stored.event_hash,
        eventSignature: stored.event_signature,
      };
      if (
        !original.eventHash &&
        !original.eventSignature &&
        adoptTrustedLegacy
      ) {
        const signed = signAudit(original, process.env.AUDIT_SIGNING_KEY);
        if (signed.eventHash !== r.eventHash)
          throw new AppError(409, "AUDIT_INTEGRITY_FAILURE");
        const adopted = await client.execute(
          "UPDATE medical_audit.events SET event_hash=?,event_signature=? WHERE day=? AND event_id=? IF event_hash=null AND event_signature=null",
          [r.eventHash, r.eventSignature, day, eventId],
          { prepare: true },
        );
        if (!adopted.first()["[applied]"])
          throw new AppError(409, "AUDIT_INTEGRITY_FAILURE");
        original.eventHash = r.eventHash;
        original.eventSignature = r.eventSignature;
      }
      // Các dòng Cassandra cũ có thể chưa ký; không âm thầm ghi đè khi phát hiện dòng xung đột.
      if (
        !validAudit(original, process.env.AUDIT_SIGNING_KEY) ||
        original.eventHash !== r.eventHash
      )
        throw new AppError(409, "AUDIT_INTEGRITY_FAILURE");
    }
    await r.update({ deliveredAt: new Date() });
  }
}
export async function auditIntegrity() {
  const rows = await Audit.findAll({
    limit: 200,
    order: [["createdAt", "DESC"]],
  });
  const total = await Audit.count();
  const issues = [];
  let pending = 0,
    legacy = 0;
  for (const row of rows) {
    if (!row.eventHash) {
      legacy++;
      continue;
    }
    if (!validAudit(row, process.env.AUDIT_SIGNING_KEY)) {
      issues.push({ id: row.id, reason: "POSTGRES_SIGNATURE" });
      continue;
    }
    if (!row.deliveredAt) {
      pending++;
      continue;
    }
    const day = row.createdAt.toISOString().slice(0, 10);
    const eventId = cassandra.types.TimeUuid.fromDate(
      row.createdAt,
      0,
      Buffer.from(row.id.replaceAll("-", "").slice(0, 12), "hex"),
      Buffer.from(row.id.replaceAll("-", "").slice(12, 16), "hex"),
    );
    const stored = (
      await cass.execute(
        "SELECT * FROM medical_audit.events WHERE day=? AND event_id=?",
        [day, eventId],
        { prepare: true },
      )
    ).first();
    if (!stored) {
      issues.push({ id: row.id, reason: "CASSANDRA_MISSING" });
      continue;
    }
    const copy = {
      id: String(stored.outbox_id),
      actorId: stored.actor_id ? String(stored.actor_id) : null,
      recordId: stored.record_id ? String(stored.record_id) : null,
      createdAt: row.createdAt,
      action: stored.action,
      outcome: stored.outcome,
      context: JSON.parse(stored.context || "{}"),
      eventHash: stored.event_hash,
      eventSignature: stored.event_signature,
    };
    if (
      !validAudit(copy, process.env.AUDIT_SIGNING_KEY) ||
      copy.eventHash !== row.eventHash
    )
      issues.push({ id: row.id, reason: "CASSANDRA_CHANGED" });
  }
  return {
    checked: rows.length,
    total,
    complete: total <= 200,
    pending,
    legacyUnsigned: legacy,
    issues,
    valid: !issues.length && !legacy && !pending,
    notice:
      "Kiểm tra tối đa 200 sự kiện mới nhất. Không chứng nhận WORM; quản trị viên toàn hệ thống vẫn có quyền hạ tầng.",
  };
}
