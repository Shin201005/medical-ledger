import fs from "node:fs";
import dotenv from "dotenv";
import cassandra from "cassandra-driver";
const admin = dotenv.parse(fs.readFileSync("/run/audit-admin.env"));
const hosts = (
  process.env.CASSANDRA_HOST || "cassandra,cassandra2,cassandra3"
).split(",");
const quote = (s) => "'" + String(s).replaceAll("'", "''") + "'";
if (
  !/^[a-f0-9]{64}$/i.test(admin.CASSANDRA_ADMIN_PASSWORD || "") ||
  !/^medical_app$/.test(process.env.CASSANDRA_USERNAME || "") ||
  !/^[a-f0-9]{64}$/i.test(process.env.CASSANDRA_PASSWORD || "")
)
  throw new Error("Run upgrade-security.mjs --cluster to prepare credentials.");
let client;
for (let attempt = 0; attempt < 60 && !client; attempt++) {
  for (const password of [
    admin.CASSANDRA_ADMIN_PASSWORD,
    admin.CASSANDRA_INITIAL_PASSWORD || "cassandra",
  ]) {
    const candidate = new cassandra.Client({
      contactPoints: hosts,
      localDataCenter: "datacenter1",
      credentials: { username: "cassandra", password },
      socketOptions: { connectTimeout: 5000 },
    });
    try {
      await candidate.connect();
      client = candidate;
      break;
    } catch {
      await candidate.shutdown();
    }
  }
  if (!client) await new Promise((resolve) => setTimeout(resolve, 2000));
}
if (!client)
  throw new Error(
    "Cassandra not ready or wrong bootstrap password. No data reset was performed.",
  );
try {
  await client.execute(
    "ALTER KEYSPACE system_auth WITH replication={'class':'NetworkTopologyStrategy','datacenter1':3}",
  );
  await client.execute(
    "CREATE KEYSPACE IF NOT EXISTS medical_audit WITH replication={'class':'NetworkTopologyStrategy','datacenter1':3}",
  );
  await client.execute(
    "ALTER KEYSPACE medical_audit WITH replication={'class':'NetworkTopologyStrategy','datacenter1':3}",
  );
  await client.execute(
    "CREATE TABLE IF NOT EXISTS medical_audit.events (day text,event_id timeuuid,outbox_id uuid,actor_id uuid,record_id uuid,action text,outcome text,context text,event_hash text,event_signature text,PRIMARY KEY(day,event_id))",
  );
  const columns = (
    await client.execute(
      "SELECT column_name FROM system_schema.columns WHERE keyspace_name='medical_audit' AND table_name='events'",
    )
  ).rows.map((r) => r.column_name);
  for (const name of ["context", "event_hash", "event_signature"])
    if (!columns.includes(name))
      await client.execute(`ALTER TABLE medical_audit.events ADD ${name} text`);
  await client.execute(
    `CREATE ROLE IF NOT EXISTS medical_app WITH PASSWORD=${quote(process.env.CASSANDRA_PASSWORD)} AND LOGIN=true AND SUPERUSER=false`,
  );
  await client.execute(
    `ALTER ROLE medical_app WITH PASSWORD=${quote(process.env.CASSANDRA_PASSWORD)} AND LOGIN=true AND SUPERUSER=false`,
  );
  await client.execute(
    "GRANT SELECT ON TABLE medical_audit.events TO medical_app",
  );
  await client.execute(
    "GRANT MODIFY ON TABLE medical_audit.events TO medical_app",
  );
  await client.execute(
    `ALTER ROLE cassandra WITH PASSWORD=${quote(admin.CASSANDRA_ADMIN_PASSWORD)}`,
  );
  console.log(
    "Audit schema RF=3 and non-superuser app role ready. Run nodetool repair on all 3 nodes when upgrading existing data. Cassandra MODIFY includes DELETE; signed verification is still required, this is not WORM.",
  );
} finally {
  await client.shutdown();
}
