import pg from "pg";
import dotenv from "dotenv";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
dotenv.config();
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
const target = "medical_restore_" + crypto.randomBytes(6).toString("hex");
const temporary = fs.mkdtempSync(
  path.join(os.tmpdir(), "medical-backup-test-"),
);
const dump = path.join(temporary, "postgres.dump");
let created = false;
function docker(args, options = {}) {
  const r = spawnSync("docker", ["compose", ...args], { ...options });
  if (r.status !== 0) throw new Error("DOCKER_BACKUP_TEST_FAILED");
  return r;
}
try {
  const before = await client.query(
    "SELECT (SELECT count(*) FROM users)::int as users,(SELECT count(*) FROM organizations)::int as organizations",
  );
  const fd = fs.openSync(dump, "w", 0o600);
  try {
    docker(
      [
        "exec",
        "-T",
        "postgres",
        "sh",
        "-c",
        'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc',
      ],
      { stdio: ["ignore", fd, "inherit"] },
    );
  } finally {
    fs.closeSync(fd);
  }
  await client.query(`CREATE DATABASE "${target}"`);
  created = true;
  const read = fs.openSync(dump, "r");
  try {
    docker(
      [
        "exec",
        "-T",
        "postgres",
        "sh",
        "-c",
        `pg_restore --exit-on-error -U "$POSTGRES_USER" -d ${target}`,
      ],
      { stdio: [read, "inherit", "inherit"] },
    );
  } finally {
    fs.closeSync(read);
  }
  const url = new URL(process.env.DATABASE_URL);
  url.pathname = "/" + target;
  const restored = new pg.Client({ connectionString: url.href });
  await restored.connect();
  try {
    const after = await restored.query(
      "SELECT (SELECT count(*) FROM users)::int as users,(SELECT count(*) FROM organizations)::int as organizations",
    );
    if (JSON.stringify(before.rows) !== JSON.stringify(after.rows))
      throw new Error("RESTORE_COUNT_MISMATCH");
    const versions = await restored.query(
      'SELECT count(*)::int AS count FROM "SequelizeMeta"',
    );
    if (versions.rows[0].count < 1)
      throw new Error("MIGRATION_HISTORY_MISSING");
    console.log(
      "PASS PostgreSQL custom-format backup/restore into isolated database; row counts and migration history match.",
    );
  } finally {
    await restored.end();
  }
} finally {
  if (created) await client.query(`DROP DATABASE "${target}" WITH (FORCE)`);
  await client.end();
  fs.rmSync(temporary, { recursive: true, force: true });
}
