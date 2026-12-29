import {
  privateBinding,
  calculateCommitment,
  chainHash,
} from "../../services/record-commitment.js";
import { randomUUID } from "node:crypto";
import { Op } from "sequelize";
import { db, User, Consent, Profile } from "../../config/db.js";
import { records, entries } from "./repository.js";
import { assert } from "../../utils/errors.js";
import { env } from "../../config/env.js";
import { encrypt, decrypt, digest } from "../../services/crypto.js";
import { ipfs } from "../../services/ipfs.js";
import { registry, codeHash, chainHealth } from "../../services/blockchain.js";
import {
  assertRecordNetwork,
  assertSafeWallet,
} from "../../services/network.js";
import { audit } from "../../services/audit.js";
export const recordView = (r) => ({
  id: r.id,
  blockchainHash: r.metadata?.anchorHash || r.recordHash || null,
  hashScheme: r.metadata?.hashScheme || "sha256-ciphertext-legacy",
  recordType: r.metadata?.recordType || "MEDICAL",
  ownerId: r.ownerId,
  issuerId: r.issuerId,
  organizationId: r.organizationId,
  title: r.title,
  icd10: r.icd10,
  status: r.status,
  txHash: r.txHash,
  createdAt: r.createdAt,
  chainId: r.metadata?.chainId ?? r.metadata?.intendedChainId ?? 31337,
});
export function metadataAccess(u, r) {
  return (
    (u.role === "HOLDER" && r.ownerId === u.id) ||
    (u.role === "ISSUER" &&
      u.organizationId &&
      u.organizationId === r.organizationId) ||
    (u.role === "MANAGER" &&
      u.organizationId &&
      u.organizationId === r.organizationId)
  );
}
export async function access(u, r, file = false) {
  assert(r, 404, "RECORD_NOT_FOUND");
  assertRecordNetwork(r);
  let permitted = metadataAccess(u, r) && (!file || u.role !== "MANAGER");
  if (!permitted && !["ADMIN", "MANAGER"].includes(u.role)) {
    const c = await Consent.findOne({
      where: {
        recordId: r.id,
        granteeId: u.id,
        expiresAt: { [Op.gt]: new Date() },
      },
    });
    permitted = Boolean(
      c &&
      u.wallet &&
      (await registry(r.metadata?.chainContract).hasAccess(
        codeHash(r.id),
        u.wallet,
      )),
    );
  }
  await audit(
    u.id,
    file ? "RECORD_FILE_ACCESS" : "RECORD_METADATA_ACCESS",
    r.id,
    permitted ? "OK" : "DENIED",
  );
  assert(permitted, 403, "RECORD_FORBIDDEN");
}
export async function list(u, title) {
  let where;
  if (["HOLDER", "ISSUER"].includes(u.role)) {
    const consents = await Consent.findAll({
      where: { granteeId: u.id, expiresAt: { [Op.gt]: new Date() } },
    });
    const ownScope =
      u.role === "HOLDER"
        ? { ownerId: u.id }
        : u.organizationId
          ? { organizationId: u.organizationId }
          : { id: null };
    where = {
      [Op.or]: [ownScope, { id: { [Op.in]: consents.map((c) => c.recordId) } }],
    };
  } else if (u.role === "MANAGER" && u.organizationId)
    where = { organizationId: u.organizationId };
  else where = { id: null };
  if (title) {
    const escaped = title.replace(/[\\%_]/g, "\\$&");
    where = { [Op.and]: [where, { title: { [Op.iLike]: `%${escaped}%` } }] };
  }
  const rows = await records.findAll({
    where,
    limit: 100,
    order: [["createdAt", "DESC"]],
  });
  const visible = [];
  for (const row of rows) {
    try {
      assertRecordNetwork(row);
    } catch {
      continue;
    }
    if (
      metadataAccess(u, row) ||
      (u.wallet &&
        (await registry(row.metadata?.chainContract).hasAccess(
          codeHash(row.id),
          u.wallet,
        )))
    ) {
      visible.push(recordView(row));
      await audit(u.id, "RECORD_LIST_ACCESS", row.id);
    }
  }
  return visible;
}
export async function create(u, input, file, key) {
  assert(
    u.role === "ISSUER" && u.organizationId,
    403,
    "ISSUER_ORGANIZATION_REQUIRED",
  );
  assertSafeWallet(u.wallet);
  assert(
    key && /^[a-zA-Z0-9_-]{16,128}$/.test(key),
    422,
    "IDEMPOTENCY_KEY_REQUIRED",
  );
  assert(file?.buffer?.length, 422, "FILE_REQUIRED");
  const pdf = file.buffer.subarray(0, 5).toString() === "%PDF-",
    png = file.buffer
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
    jpeg = file.buffer[0] === 255 && file.buffer[1] === 216;
  assert(pdf || png || jpeg, 422, "FILE_TYPE_INVALID");
  const requestHash = digest(
    Buffer.concat([Buffer.from(JSON.stringify(input)), file.buffer]),
  );
  const [r, created] = await db.transaction(async (transaction) => {
    const owner = await User.findByPk(input.ownerId, { transaction });
    assert(
      owner?.role === "HOLDER" &&
        owner.active &&
        owner.ekycStatus === "APPROVED" &&
        owner.wallet,
      422,
      "PATIENT_NOT_VERIFIED",
    );
    assertSafeWallet(owner.wallet);
    const profile =
      (await Profile.findOne({
        where: { userId: owner.id, kind: "PATIENT" },
        transaction,
      })) ||
      (await Profile.findOne({
        where: { userId: owner.id, kind: "DOCTOR" },
        transaction,
      }));
    const insuranceId = profile?.data?.insuranceId;
    if (input.insuranceId)
      assert(
        insuranceId === input.insuranceId,
        422,
        "PATIENT_INSURANCE_MISMATCH",
      );
    if ((input.recordType || "MEDICAL") === "MEDICAL")
      assert(
        /^(?:\d{10}|\d{12}|[A-Z]{2}\d{13})$/.test(insuranceId || ""),
        422,
        "MEDICAL_BINDING_REQUIRED",
      );
    if (input.recordType === "LICENSE")
      assert(
        await Profile.findOne({
          where: { userId: owner.id, kind: "DOCTOR" },
          transaction,
        }),
        422,
        "LICENSE_HOLDER_MUST_BE_DOCTOR",
      );
    const recordId = randomUUID();
    return records.findOrCreate({
      where: { issuerId: u.id, idempotencyKey: key },
      defaults: {
        id: recordId,
        ownerId: input.ownerId,
        title: input.title,
        icd10: input.icd10 || null,
        organizationId: u.organizationId,
        status: "UPLOADING",
        requestHash,
        mime: pdf ? "application/pdf" : png ? "image/png" : "image/jpeg",
        metadata: {
          recordType: input.recordType || "MEDICAL",
          intendedChainId: env.chainId,
          ...((input.recordType || "MEDICAL") === "MEDICAL"
            ? privateBinding(
                insuranceId,
                input.icd10,
                recordId,
                env.keys,
                env.keyId,
              )
            : {}),
        },
      },
      transaction,
    });
  });
  assert(r.requestHash === requestHash, 409, "IDEMPOTENCY_CONFLICT");
  if (!created && r.status !== "UPLOAD_FAILED") return recordView(r);
  if (!created) {
    const [claimed] = await records.update(
      { status: "UPLOADING" },
      { where: { id: r.id, status: "UPLOAD_FAILED" } },
    );
    assert(claimed, 409, "UPLOAD_IN_PROGRESS");
  }
  try {
    const encrypted = encrypt(
      file.buffer,
      env.keys[env.keyId],
      r.id,
      env.keyId,
    );
    const cid = await ipfs.pin(encrypted);
    const anchorHash = calculateCommitment(
      { ...r.toJSON(), cid, recordHash: digest(encrypted) },
      env.keys,
    );
    await r.update({
      cid,
      metadata: {
        ...r.metadata,
        anchorHash,
        storageProvider: process.env.STORAGE_PROVIDER || "local",
      },
      recordHash: digest(encrypted),
      keyId: env.keyId,
      status: "PENDING_SYNC",
    });
    await audit(u.id, "RECORD_PREPARED", r.id);
    return recordView(r);
  } catch (e) {
    await r.update({ status: "UPLOAD_FAILED" });
    throw e;
  }
}
export async function download(u, id) {
  const r = await records.findByPk(id);
  await access(u, r, true);
  assert(
    r.cid && ["ISSUED", "PENDING_SYNC"].includes(r.status),
    409,
    "RECORD_UNAVAILABLE",
  );
  if (r.status === "ISSUED") {
    await chainHealth();
    assertRecordNetwork(r);
    const check = await registry(r.metadata?.chainContract).verifyMedicalRecord(
      codeHash(id),
    );
    assert(
      check.exists &&
        !check.invalidated &&
        check.recordHash === chainHash(r) &&
        calculateCommitment(r, env.keys) === chainHash(r),
      409,
      "CHAIN_INTEGRITY_FAILURE",
    );
  }
  if (r.status === "ISSUED" && r.metadata?.chainVersion >= 4)
    assert(
      (await registry(r.metadata.chainContract).recordCid(codeHash(id))) ===
        r.cid,
      409,
      "CHAIN_INTEGRITY_FAILURE",
    );
  const bytes = decrypt(
    await ipfs.get(r.cid, r.metadata?.storageProvider),
    env.keys,
    r.id,
    r.recordHash,
  );
  await audit(u.id, "RECORD_DOWNLOADED", r.id);
  return { bytes, mime: r.mime };
}
export async function addEntry(u, id, kind, data) {
  const r = await records.findByPk(id);
  assert(r, 404, "RECORD_NOT_FOUND");
  assert(
    u.role === "ISSUER" &&
      u.organizationId === r.organizationId &&
      r.status === "PENDING_SYNC",
    403,
    "CLINICAL_EDIT_FORBIDDEN",
  );
  assert(
    r.metadata?.recordType !== "LICENSE",
    422,
    "LICENSE_NOT_CLINICAL_RECORD",
  );
  const entry = await entries.create({ recordId: id, kind, data });
  await audit(u.id, kind + "_CREATED", id);
  return entry;
}
