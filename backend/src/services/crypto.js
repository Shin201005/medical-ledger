import crypto from "node:crypto";
export const digest = (b) =>
  "0x" + crypto.createHash("sha256").update(b).digest("hex");
export function encrypt(buffer, key, id, keyId) {
  const iv = crypto.randomBytes(12),
    c = crypto.createCipheriv("aes-256-gcm", Buffer.from(key, "hex"), iv);
  c.setAAD(Buffer.from(id));
  const body = Buffer.concat([c.update(buffer), c.final()]);
  return Buffer.from(
    JSON.stringify({
      v: 1,
      keyId,
      iv: iv.toString("base64"),
      tag: c.getAuthTag().toString("base64"),
      body: body.toString("base64"),
    }),
  );
}
export function decrypt(envelope, keys, id, expectedHash) {
  if (digest(envelope) !== expectedHash)
    throw Object.assign(new Error("INTEGRITY_FAILURE"), {
      status: 409,
      code: "INTEGRITY_FAILURE",
    });
  const e = JSON.parse(envelope);
  if (e.v !== 1 || !keys[e.keyId])
    throw Object.assign(new Error("KEY_UNAVAILABLE"), {
      status: 503,
      code: "KEY_UNAVAILABLE",
    });
  const d = crypto.createDecipheriv(
    "aes-256-gcm",
    Buffer.from(keys[e.keyId], "hex"),
    Buffer.from(e.iv, "base64"),
  );
  d.setAAD(Buffer.from(id));
  d.setAuthTag(Buffer.from(e.tag, "base64"));
  return Buffer.concat([d.update(Buffer.from(e.body, "base64")), d.final()]);
}
