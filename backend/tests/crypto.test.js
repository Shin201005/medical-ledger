import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { encrypt, decrypt, digest } from "../src/services/crypto.js";
test("GCM round-trip, random IV, rotation, tamper, wrong AAD and missing key", () => {
  const keys = {
    v1: crypto.randomBytes(32).toString("hex"),
    v2: crypto.randomBytes(32).toString("hex"),
  };
  const clear = Buffer.from("DỮ LIỆU GIẢ");
  const a = encrypt(clear, keys.v1, "record-1", "v1"),
    b = encrypt(clear, keys.v1, "record-1", "v1");
  assert.notDeepEqual(a, b);
  assert.deepEqual(decrypt(a, keys, "record-1", digest(a)), clear);
  const rotated = encrypt(clear, keys.v2, "record-1", "v2");
  assert.deepEqual(decrypt(rotated, keys, "record-1", digest(rotated)), clear);
  assert.throws(() => decrypt(a, keys, "record-2", digest(a)));
  const mutated = Buffer.from(a);
  mutated[30] ^= 1;
  assert.throws(() => decrypt(mutated, keys, "record-1", digest(a)));
  const parsed = JSON.parse(a);
  parsed.tag = crypto.randomBytes(16).toString("base64");
  const modified = Buffer.from(JSON.stringify(parsed));
  assert.throws(() => decrypt(modified, keys, "record-1", digest(modified)));
  assert.throws(() => decrypt(a, { v2: keys.v2 }, "record-1", digest(a)));
});
