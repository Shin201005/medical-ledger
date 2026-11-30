import { keccak256, toUtf8Bytes } from "ethers";
import { encrypt, decrypt, digest } from "./crypto.js";
import { assert } from "../utils/errors.js";
export const HASH_SCHEME = "keccak256-bhyt-icd10-cid-v1";
export function maskInsurance(value) {
  const text = String(value || "");
  return /^(?:\d{10}|\d{12}|[A-Z]{2}\d{13})$/.test(text)
    ? "*".repeat(text.length - 4) + text.slice(-4)
    : null;
}
export function medicalCommitment(insuranceId, icd10, cid) {
  assert(
    /^(?:\d{10}|\d{12}|[A-Z]{2}\d{13})$/.test(insuranceId || "") &&
      /^[A-Z]\d{2}(?:\.\d{1,4})?$/.test(icd10 || "") &&
      typeof cid === "string" &&
      cid.length > 0,
    422,
    "MEDICAL_BINDING_REQUIRED",
  );
  // Requirement formula: UTF-8 concatenation BHYT + ICD-10 + encrypted-file CID.
  return keccak256(toUtf8Bytes(insuranceId + icd10 + cid));
}
export function privateBinding(insuranceId, icd10, id, keys, keyId) {
  const bytes = Buffer.from(JSON.stringify({ insuranceId, icd10 }));
  try {
    const ciphertext = encrypt(bytes, keys[keyId], id + ":binding", keyId);
    return {
      hashScheme: HASH_SCHEME,
      binding: ciphertext.toString(),
      bindingHash: digest(ciphertext),
      maskedInsuranceId: maskInsurance(insuranceId),
    };
  } finally {
    bytes.fill(0);
  }
}
export function calculateCommitment(record, keys) {
  const metadata = record.metadata || {};
  if (metadata.hashScheme !== HASH_SCHEME) return record.recordHash;
  const bytes = decrypt(
    Buffer.from(metadata.binding),
    keys,
    record.id + ":binding",
    metadata.bindingHash,
  );
  try {
    const snapshot = JSON.parse(bytes.toString());
    assert(snapshot.icd10 === record.icd10, 409, "CHAIN_INTEGRITY_FAILURE");
    return medicalCommitment(snapshot.insuranceId, snapshot.icd10, record.cid);
  } finally {
    bytes.fill(0);
  }
}
export function chainHash(record) {
  if (record.metadata?.hashScheme !== HASH_SCHEME) return record.recordHash;
  assert(
    /^0x[0-9a-f]{64}$/i.test(record.metadata.anchorHash || ""),
    409,
    "CHAIN_INTEGRITY_FAILURE",
  );
  return record.metadata.anchorHash;
}

export function publicMaskedInsurance(value) {
  return typeof value === "string" &&
    /^(?:\*{6}|\*{8}|\*{11})\d{4}$/.test(value)
    ? value
    : null;
}
