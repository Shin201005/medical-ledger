import dotenv from "dotenv";
import pg from "pg";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
dotenv.config({ path: new URL("../.env", import.meta.url) });
if (Number(process.env.CHAIN_ID || 31337) !== 31337) throw new Error("Integration tests require a separate local chain; never run against Sepolia");
const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
await admin.connect();
const name = "medical_test_" + crypto.randomBytes(6).toString("hex");
await admin.query(`CREATE DATABASE "${name}"`);
const connection = new URL(process.env.DATABASE_URL);
connection.pathname = "/" + name;
const environment = {
  ...process.env,
  AUDIT_SIGNING_KEY: process.env.AUDIT_SIGNING_KEY || crypto.randomBytes(32).toString("hex"),
  DATABASE_URL: connection.href,
  RUN_INTEGRATION: "true",
};
let code = 0;
try {
  for (const args of [
    ["backend/src/config/migrate.js"],
    ["--test", "backend/tests/api.integration.test.js"],
  ]) {
    const r = spawnSync(process.execPath, args, {
      env: environment,
      cwd: root,
      stdio: "inherit",
    });
    if (r.status !== 0) {
      code = r.status || 1;
      break;
    }
  }
} finally {
  await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
  await admin.end();
}
process.exitCode = code;
