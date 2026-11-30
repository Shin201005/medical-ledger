// Creates and removes an isolated database on an explicitly supplied LOCAL PostgreSQL server.
import pg from "pg";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
if (!process.env.TEST_DATABASE_URL)
  throw new Error(
    "Set TEST_DATABASE_URL to a local PostgreSQL test server (not production).",
  );
const url = new URL(process.env.TEST_DATABASE_URL);
if (!["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
  throw new Error("Only a local PostgreSQL test server is allowed.");
const admin = new pg.Client({ connectionString: url.href });
await admin.connect();
const name = "medical_image_lab_test_" + crypto.randomBytes(6).toString("hex");
await admin.query(`CREATE DATABASE "${name}"`);
url.pathname = "/" + name;
const environment = {
  ...process.env,
  AUDIT_SIGNING_KEY: process.env.AUDIT_SIGNING_KEY || crypto.randomBytes(32).toString("hex"),
  DATABASE_URL: url.href,
  CHAIN_ID: "31337",
  SEPOLIA_RPC_URL: "",
  RPC_URL: "http://127.0.0.1:8545",
  CONTRACT_ADDRESS: "",
  JWT_SECRET: crypto.randomBytes(32).toString("hex"),
  AI_SERVICE_TOKEN: crypto.randomBytes(32).toString("hex"),
  ENCRYPTION_KEYS: JSON.stringify({
    test: crypto.randomBytes(32).toString("hex"),
  }),
  ACTIVE_KEY_ID: "test",
  RUN_IMAGE_LAB_INTEGRATION: "true",
};
let code = 0;
try {
  for (const args of [
    ["backend/src/config/migrate.js"],
    ["--test", "backend/tests/image-lab.integration.test.js"],
  ]) {
    const result = spawnSync(process.execPath, args, {
      cwd: root,
      env: environment,
      stdio: "inherit",
    });
    if (result.status !== 0) {
      code = result.status || 1;
      break;
    }
  }
} finally {
  await admin.query(`DROP DATABASE "${name}" WITH (FORCE)`);
  await admin.end();
}
process.exitCode = code;
