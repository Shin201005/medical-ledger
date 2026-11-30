import test from "node:test";
import assert from "node:assert/strict";
import { signAudit, validAudit } from "../src/services/audit-signature.js";
const key = "ab".repeat(32);
const row = {
  id: "123",
  createdAt: new Date("2026-01-01"),
  actorId: null,
  recordId: null,
  action: "OPEN",
  outcome: "OK",
  context: { z: 1, a: "value" },
};
test("Canonical audit HMAC detects altered content/context/wrong key", () => {
  const signed = { ...row, ...signAudit(row, key) };
  assert.equal(validAudit(signed, key), true);
  assert.equal(
    validAudit({ ...signed, context: { a: "value", z: 1 } }, key),
    true,
  );
  assert.equal(validAudit({ ...signed, outcome: "CHANGED" }, key), false);
  assert.equal(validAudit(signed, "cd".repeat(32)), false);
  assert.throws(() => signAudit(row, ""));
});
