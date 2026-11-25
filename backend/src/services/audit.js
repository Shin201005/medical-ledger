import cassandra from "cassandra-driver";
import { requestContext } from "./request-context.js";
import { Audit } from "../config/db.js";
export const cass = new cassandra.Client({
  contactPoints: [process.env.CASSANDRA_HOST || "localhost"],
  localDataCenter: "datacenter1",
  credentials: process.env.CASSANDRA_USERNAME
    ? {
        username: process.env.CASSANDRA_USERNAME,
        password: process.env.CASSANDRA_PASSWORD,
      }
    : undefined,
});
export const audit = (
  actorId,
  action,
  recordId = null,
  outcome = "OK",
  transaction,
) =>
  Audit.create(
    {
      actorId,
      action,
      recordId,
      outcome,
      context: { ...(requestContext.getStore() || { source: "background" }) },
    },
    { transaction },
  );
export async function initAudit() {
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
  if (!columns.rows.some((column) => column.column_name === "context"))
    await cass.execute("ALTER TABLE medical_audit.events ADD context text");
}
export async function flushAudit(client = cass) {
  const rows = await Audit.findAll({
    where: { deliveredAt: null },
    limit: 100,
    order: [["createdAt", "ASC"]],
  });
  for (const r of rows) {
    await client.execute(
      "INSERT INTO medical_audit.events (day,event_id,outbox_id,actor_id,record_id,action,outcome,context) VALUES (?,?,?,?,?,?,?,?)",
      [
        r.createdAt.toISOString().slice(0, 10),
        cassandra.types.TimeUuid.fromDate(
          r.createdAt,
          0,
          Buffer.from(r.id.replaceAll("-", "").slice(0, 12), "hex"),
          Buffer.from(r.id.replaceAll("-", "").slice(12, 16), "hex"),
        ),
        cassandra.types.Uuid.fromString(r.id),
        r.actorId ? cassandra.types.Uuid.fromString(r.actorId) : null,
        r.recordId ? cassandra.types.Uuid.fromString(r.recordId) : null,
        r.action,
        r.outcome,
        JSON.stringify(r.context || {}),
      ],
      { prepare: true },
    );
    await r.update({ deliveredAt: new Date() });
  }
}
