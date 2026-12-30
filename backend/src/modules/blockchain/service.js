import {
  chainHash,
  calculateCommitment,
} from "../../services/record-commitment.js";

import { Op } from "sequelize";
import { db, Record, User, Consent } from "../../config/db.js";
import { operations } from "./repository.js";
import {
  address,
  iface,
  codeHash,
  registry,
  validateReceipt,
  chainHealth,
} from "../../services/blockchain.js";
import { assert } from "../../utils/errors.js";
import { env } from "../../config/env.js";
import {
  assertRecordNetwork,
  assertSafeWallet,
} from "../../services/network.js";
import { audit } from "../../services/audit.js";
export const operationView = (o) => ({
  id: o.id,
  kind: o.kind,
  recordId: o.recordId,
  to: o.to,
  data: o.data,
  chainId: o.chainId,
  status: o.status,
  txHash: o.txHash,
});
export async function prepare(u, p) {
  assert(u.wallet, 422, "WALLET_REQUIRED");
  assertSafeWallet(u.wallet);
  await chainHealth();
  let method, args;
  let record;
  if (p.kind === "WHITELIST" || p.kind === "SCOPE") {
    assert(u.role === "ADMIN", 403, "ADMIN_ONLY");
    assert(
      (await registry().sysAdmin()).toLowerCase() === u.wallet.toLowerCase(),
      403,
      "ADMIN_WALLET_MISMATCH",
    );
    const target = await User.findByPk(p.userId);
    assert(
      target?.wallet &&
        ["ISSUER", "MANAGER"].includes(target.role) &&
        target.organizationId &&
        (p.kind === "WHITELIST" && p.enabled === false ? true : target.active),
      422,
      "INVALID_WHITELIST_TARGET",
    );
    method =
      p.kind === "SCOPE"
        ? "setWalletScope"
        : target.role === "ISSUER"
          ? "setHospitalRole"
          : "setInspectorRole";
    args = [
      target.wallet,
      p.kind === "SCOPE" ? codeHash(target.organizationId) : p.enabled,
    ];
  } else {
    record = await Record.findByPk(p.recordId);
    assert(record, 404, "RECORD_NOT_FOUND");
    assertRecordNetwork(record);
    if (p.kind === "ISSUE") {
      assert(
        u.role === "ISSUER" &&
          u.organizationId &&
          u.organizationId === record.organizationId &&
          u.id === record.issuerId,
        403,
        "ISSUER_ONLY",
      );
      assert(record.status === "PENDING_SYNC", 409, "RECORD_NOT_READY");
      const owner = await User.findByPk(record.ownerId);
      assert(
        owner?.active && owner?.wallet && owner.ekycStatus === "APPROVED",
        422,
        "PATIENT_NOT_VERIFIED",
      );
      assert(
        await registry().isHospitalIssuer(u.wallet),
        403,
        "ISSUER_NOT_WHITELISTED",
      );
      method = "issueMedicalRecord";
      assertSafeWallet(owner.wallet);
      assert(record.cid, 409, "RECORD_NOT_READY");
      assert(
        calculateCommitment(record, env.keys) === chainHash(record),
        409,
        "CHAIN_INTEGRITY_FAILURE",
      );
      args = [codeHash(record.id), chainHash(record), owner.wallet, record.cid];
    } else if (["GRANT", "REVOKE"].includes(p.kind)) {
      assert(u.role === "HOLDER" && u.id === record.ownerId, 403, "OWNER_ONLY");
      assert(record.status === "ISSUED", 409, "RECORD_NOT_ISSUED");
      const target = await User.findByPk(p.granteeId);
      assert(
        target?.wallet && (p.kind === "REVOKE" || target.active),
        422,
        "GRANTEE_WALLET_REQUIRED",
      );
      assertSafeWallet(target.wallet);
      const { Profile } = await import("../../config/db.js");
      if (p.kind === "GRANT")
        assert(
          ["HOLDER", "ISSUER"].includes(target.role) &&
            (await Profile.findOne({
              where: { userId: target.id, kind: "DOCTOR" },
            })),
          422,
          "DOCTOR_REQUIRED",
        );
      method = p.kind === "GRANT" ? "grantDoctorAccess" : "revokeDoctorAccess";
      args = [codeHash(record.id), target.wallet];
      if (p.kind === "GRANT") args.push(p.duration);
    } else {
      assert(
        u.role === "MANAGER" &&
          u.organizationId &&
          u.organizationId === record.organizationId,
        403,
        "MANAGER_SCOPE_FORBIDDEN",
      );
      assert(record.status === "ISSUED", 409, "RECORD_NOT_ISSUED");
      assert(
        await registry().isHealthInspector(u.wallet),
        403,
        "MANAGER_NOT_WHITELISTED",
      );
      method = "invalidateRecord";
      args = [codeHash(record.id)];
    }
  }
  const to = record?.metadata?.chainContract || address();
  const data = iface.encodeFunctionData(method, args);
  const op = await db.transaction(async (transaction) => {
    // Tuần tự hóa bước chuẩn bị giao dịch của cùng tài khoản để tránh tạo nhiều chữ ký chờ trùng lặp.
    await User.findByPk(u.id, { transaction, lock: transaction.LOCK.UPDATE });
    const pending = await operations.findOne({
      where: {
        actorId: u.id,
        kind: p.kind,
        to,
        data,
        chainId: env.chainId,
        status: { [Op.in]: ["PREPARED", "SIGNING_FAILED"] },
      },
      transaction,
    });
    if (pending) return pending;
    return operations.create(
      {
        actorId: u.id,
        recordId: record?.id,
        kind: p.kind,
        to,
        data,
        chainId: env.chainId,
        status: "PREPARED",
        payload: p,
      },
      { transaction },
    );
  });
  await audit(u.id, "CHAIN_" + p.kind + "_PREPARED", record?.id);
  return operationView(op);
}
export async function confirm(u, id, txHash) {
  const op = await operations.findByPk(id);
  assert(op && op.actorId === u.id, 403, "OPERATION_FORBIDDEN");
  assert(op.chainId === env.chainId, 409, "RECORD_NETWORK_MISMATCH");
  if (op.status === "CONFIRMED") {
    assert(op.txHash === txHash, 409, "OPERATION_ALREADY_CONFIRMED");
    return operationView(op);
  }
  try {
    await validateReceipt(op, txHash, u.wallet);
  } catch (error) {
    if (error.code === "TRANSACTION_REVERTED") {
      await op.update({ status: "CHAIN_FAILED" });
      await audit(u.id, "CHAIN_REVERTED", op.recordId, "FAILED");
    }
    throw error;
  }
  // Kiểm tra lại quyền off-chain hiện tại; không tin tưởng vai trò tại thời điểm chuẩn bị.
  const p = op.payload;
  const r = op.recordId ? await Record.findByPk(op.recordId) : null;
  if (op.kind === "ISSUE")
    assert(
      u.role === "ISSUER" &&
        r &&
        r.issuerId === u.id &&
        u.organizationId &&
        r.organizationId === u.organizationId,
      403,
      "ISSUER_ONLY",
    );
  if (["GRANT", "REVOKE"].includes(op.kind))
    assert(u.role === "HOLDER" && r && r.ownerId === u.id, 403, "OWNER_ONLY");
  if (op.kind === "INVALIDATE")
    assert(
      u.role === "MANAGER" &&
        r &&
        u.organizationId &&
        r.organizationId === u.organizationId,
      403,
      "MANAGER_SCOPE_FORBIDDEN",
    );
  if (["WHITELIST", "SCOPE"].includes(op.kind))
    assert(u.role === "ADMIN", 403, "ADMIN_ONLY");
  let expiresAt;
  if (["GRANT", "REVOKE"].includes(op.kind)) {
    // Giải mã địa chỉ ví bác sĩ trực tiếp từ calldata đã xác nhận thay vì đọc ví hiện tại trong DB.
    const [, doctorWallet] = iface.parseTransaction({ data: op.data }).args;
    const expiry = await registry(op.to).accessConsents(
      codeHash(r.id),
      doctorWallet,
    );
    expiresAt = new Date(Number(expiry) * 1000);
  }
  return db.transaction(async (transaction) => {
    const locked = await operations.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    if (locked.status === "CONFIRMED") {
      assert(locked.txHash === txHash, 409, "OPERATION_ALREADY_CONFIRMED");
      return operationView(locked);
    }
    if (op.kind === "ISSUE")
      await r.update(
        {
          status: "ISSUED",
          txHash,
          metadata: {
            ...r.metadata,
            chainContract: op.to,
            chainId: op.chainId,
            chainVersion: 4,
          },
        },
        { transaction },
      );
    if (op.kind === "INVALIDATE")
      await r.update({ status: "INVALIDATED" }, { transaction });
    if (["GRANT", "REVOKE"].includes(op.kind))
      await Consent.upsert(
        {
          id: (
            await Consent.findOne({
              where: { recordId: r.id, granteeId: p.granteeId },
              transaction,
            })
          )?.id,
          recordId: r.id,
          granteeId: p.granteeId,
          expiresAt,
          txHash,
        },
        { transaction },
      );
    await locked.update({ status: "CONFIRMED", txHash }, { transaction });
    await audit(
      u.id,
      "CHAIN_" + op.kind + "_CONFIRMED",
      r?.id,
      "OK",
      transaction,
    );
    return operationView(locked);
  });
}
export async function fail(u, id) {
  const op = await operations.findByPk(id);
  assert(
    op?.actorId === u.id && op.status !== "CONFIRMED",
    403,
    "OPERATION_FORBIDDEN",
  );
  await op.update({ status: "SIGNING_FAILED" });
  await audit(u.id, "CHAIN_SIGNING_FAILED", op.recordId, "FAILED");
  return operationView(op);
}
