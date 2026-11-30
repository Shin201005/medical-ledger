import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url)),
  env = path.join(root, ".env");
if (fs.existsSync(env)) {
  console.log(".env exists; preserving keys and credentials.");
  process.exit(0);
}
let content = fs.readFileSync(path.join(root, process.argv.includes("--local") ? ".env.local.example" : ".env.example"), "utf8");
const pg = crypto.randomBytes(24).toString("hex");
content = content
  .replaceAll(
    "GENERATE_AT_LEAST_32_RANDOM_CHARACTERS",
    crypto.randomBytes(48).toString("hex"),
  )
  .replace(
    "REPLACE_WITH_64_HEX_CHARACTERS",
    crypto.randomBytes(32).toString("hex"),
  )
  .replaceAll("postgres:GENERATE_ME", "postgres:" + pg)
  .replace("POSTGRES_PASSWORD=GENERATE_ME", "POSTGRES_PASSWORD=" + pg)
  .replace("medical:GENERATE_ME", "medical:" + pg)
  .replace(
    "AI_SERVICE_TOKEN=GENERATE_ME",
    "AI_SERVICE_TOKEN=" + crypto.randomBytes(32).toString("hex"),
  )
  .replace("AUDIT_SIGNING_KEY=GENERATE_ME",crypto.randomBytes(32).toString("hex"))
  .replace(
    "DEMO_PASSWORD=GENERATE_ME",
    "DEMO_PASSWORD=" + crypto.randomBytes(18).toString("hex"),
  );
fs.writeFileSync(env, content, { mode: 0o600, flag: "wx" });
console.log("Created .env. Read DEMO_PASSWORD locally; do not share .env.");
