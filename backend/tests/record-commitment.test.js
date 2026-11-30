import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { keccak256, toUtf8Bytes } from "ethers";
import {
  medicalCommitment,
  privateBinding,
  calculateCommitment,
  chainHash,
  maskInsurance,
  publicMaskedInsurance,
} from "../src/services/record-commitment.js";
const keys = { v1: crypto.randomBytes(32).toString("hex") };
test("Requirement hash is UTF8 BHYT + ICD10 + CID; snapshot encrypted and immutable values are used", () => {
  const id = "record";
  const metadata = privateBinding("DN4010123456789", "J00", id, keys, "v1");
  const row = {
    id,
    icd10: "J00",
    cid: "bafy-encrypted",
    recordHash: "sha256-file",
    metadata,
  };
  const value = calculateCommitment(row, keys);
  assert.equal(
    value,
    keccak256(toUtf8Bytes("DN4010123456789J00bafy-encrypted")),
  );
  assert.ok(!metadata.binding.includes("DN4010123456789"));
  assert.equal(metadata.maskedInsuranceId, "***********6789");
  metadata.anchorHash = value;
  assert.equal(chainHash(row), value);
  assert.notEqual(
    calculateCommitment({ ...row, cid: "another-cid" }, keys),
    value,
  );
  assert.throws(() => calculateCommitment({ ...row, icd10: "J01" }, keys));
});
test("Legacy records keep SHA and public masking never reveals plaintext", () => {
  assert.equal(chainHash({ recordHash: "legacy" }), "legacy");
  assert.equal(calculateCommitment({ recordHash: "legacy" }, keys), "legacy");
  assert.equal(maskInsurance("1234567890"), "******7890");
  assert.equal(publicMaskedInsurance("DN4010123456789"), null);
  assert.equal(publicMaskedInsurance("***********6789"), "***********6789");
  assert.throws(() => medicalCommitment("", "J00", "cid"));
});
