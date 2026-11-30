import crypto from "node:crypto";
export function canonical(value) {
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  if (value && typeof value === "object")
    return (
      "{" +
      Object.keys(value)
        .sort()
        .map((k) => JSON.stringify(k) + ":" + canonical(value[k]))
        .join(",") +
      "}"
    );
  return JSON.stringify(value);
}
export function auditPayload(row) {
  return {
    id: String(row.id),
    actorId: row.actorId ? String(row.actorId) : null,
    recordId: row.recordId ? String(row.recordId) : null,
    action: row.action,
    outcome: row.outcome,
    createdAt: new Date(row.createdAt).toISOString(),
    context: row.context || {},
  };
}
export function signAudit(row, key) {
  if (!/^[a-f0-9]{64}$/i.test(key || ""))
    throw new Error("AUDIT_SIGNING_KEY_REQUIRED");
  const eventHash = crypto
    .createHash("sha256")
    .update(canonical(auditPayload(row)))
    .digest("hex");
  return {
    eventHash,
    eventSignature: crypto
      .createHmac("sha256", Buffer.from(key, "hex"))
      .update(eventHash)
      .digest("hex"),
  };
}
export function validAudit(row, key) {
  const expected = signAudit(row, key);
  return (
    row.eventHash === expected.eventHash &&
    row.eventSignature === expected.eventSignature
  );
}
