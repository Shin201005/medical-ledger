import fs from "node:fs";
import crypto from "node:crypto";
const path = new URL("../.env", import.meta.url);
let source = fs.readFileSync(path, "utf8");
const found = source.match(/^AUDIT_SIGNING_KEY=(.*)$/m);
if (found && /^[a-f0-9]{64}$/i.test(found[1].trim())) {
  console.log("Audit key exists; kept unchanged.");
} else {
  if (found && found[1].trim() && found[1].trim() !== "GENERATE_ME")
    throw new Error(
      "AUDIT_SIGNING_KEY invalid; correct manually, do not rotate existing audit keys.",
    );
  const line = "AUDIT_SIGNING_KEY=" + crypto.randomBytes(32).toString("hex");
  source = found
    ? source.replace(/^AUDIT_SIGNING_KEY=.*$/m, line)
    : source + "\n" + line + "\n";
  fs.copyFileSync(path, new URL("../.env.before-security", import.meta.url));
  fs.chmodSync(new URL("../.env.before-security", import.meta.url), 0o600);
  fs.writeFileSync(path, source, { mode: 0o600 });
  console.log(
    "Created audit signing key locally. Existing settings preserved; never upload .env or its backup.",
  );
}

if (process.argv.includes("--cluster")) {
  let content = fs.readFileSync(path, "utf8");
  for (const [name, value] of [
    ["CASSANDRA_USERNAME", "medical_app"],
    ["CASSANDRA_PASSWORD", crypto.randomBytes(32).toString("hex")],
  ]) {
    const expression = new RegExp("^" + name + "=.*$", "m");
    const matched = content.match(expression);
    if (!matched) content += "\n" + name + "=" + value + "\n";
    else if (!matched[0].slice(matched[0].indexOf("=") + 1).trim())
      content = content.replace(expression, name + "=" + value);
  }
  for (const [name, value] of [
    ["CASSANDRA_ENABLE_AUTH", "true"],
    ["AUDIT_AUTO_SCHEMA", "false"],
  ]) {
    const expression = new RegExp("^" + name + "=.*$", "m");
    content = expression.test(content)
      ? content.replace(expression, name + "=" + value)
      : content + "\n" + name + "=" + value + "\n";
  }
  fs.writeFileSync(path, content, { mode: 0o600 });
  const admin = new URL("../.env.audit-admin", import.meta.url);
  if (!fs.existsSync(admin))
    fs.writeFileSync(
      admin,
      "CASSANDRA_ADMIN_PASSWORD=" +
        crypto.randomBytes(32).toString("hex") +
        "\n",
      { mode: 0o600, flag: "wx" },
    );
  console.log(
    "Cluster app credentials and separate .env.audit-admin prepared; admin key is not passed to backend/worker.",
  );
}
