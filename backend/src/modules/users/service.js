import { assertSafeWallet } from "../../services/network.js";
import { registry } from "../../services/blockchain.js";
import bcrypt from "bcryptjs";
import { Op } from "sequelize";
import { users, profiles, organizations } from "./repository.js";
import { db, Session, EkycJob } from "../../config/db.js";
import { publicUser } from "../auth/service.js";
import { audit } from "../../services/audit.js";
import { assert } from "../../utils/errors.js";
export async function create(actor, input) {
  if (input.wallet) assertSafeWallet(input.wallet);
  if (input.id)
    assert(!(await users.findByPk(input.id)), 409, "USER_ID_EXISTS");
  assert(
    !(await users.findOne({ where: { email: input.email } })),
    409,
    "EMAIL_EXISTS",
  );
  if (input.wallet)
    assert(
      !(await users.findOne({ where: { wallet: input.wallet } })),
      409,
      "WALLET_EXISTS",
    );
  if (input.organizationId)
    assert(
      await organizations.findByPk(input.organizationId),
      422,
      "ORGANIZATION_NOT_FOUND",
    );
  return db.transaction(async (transaction) => {
    const u = await users.create(
      {
        ...input,
        passwordHash: await bcrypt.hash(input.password, 12),
        ekycStatus: "UNVERIFIED",
      },
      { transaction },
    );
    if (input.profile)
      await profiles.create(
        {
          userId: u.id,
          kind: input.profile,
          data: {
            ...(input.insuranceId ? { insuranceId: input.insuranceId } : {}),
            ...(input.birthDate ? { birthDate: input.birthDate } : {}),
          },
        },
        { transaction },
      );
    await audit(actor.id, "USER_CREATED", null, "OK", transaction);
    return publicUser(u);
  });
}
export async function list(actor) {
  // Chặn truy vấn fail-open khi ISSUER chưa được gán organizationId và lọc tài khoản đang hoạt động.
  let where =
    actor.role === "ADMIN"
      ? {}
      : actor.role === "ISSUER"
        ? actor.organizationId
          ? {
              [Op.or]: [
                { role: "HOLDER", active: true, ekycStatus: "APPROVED" },
                { organizationId: actor.organizationId, active: true },
              ],
            }
          : { role: "HOLDER", active: true, ekycStatus: "APPROVED" }
        : { role: "HOLDER", active: true };
  if (actor.role === "HOLDER") {
    const doctors = await profiles.findAll({
      where: { kind: "DOCTOR" },
      attributes: ["userId"],
    });
    where = {
      id: { [Op.in]: doctors.map((d) => d.userId) },
      role: { [Op.in]: ["HOLDER", "ISSUER"] },
      active: true,
    };
  }
  const result = await users.findAll({
    where,
    limit: 200,
    attributes: [
      "id",
      "name",
      "email",
      "role",
      "wallet",
      "organizationId",
      "active",
      "ekycStatus",
    ],
  });
  return actor.role === "HOLDER"
    ? result.map((u) => ({
        id: u.id,
        name: u.name,
        role: u.role,
        wallet: u.wallet,
      }))
    : result;
}

export async function detail(actor, id) {
  id = id.toLowerCase();
  assert(actor.role === "ADMIN" || actor.id === id, 403, "ROLE_FORBIDDEN");
  const u = await users.findByPk(id);
  assert(u, 404, "USER_NOT_FOUND");
  const rows = await profiles.findAll({ where: { userId: id } });
  const p =
    rows.find((p) => p.kind === "PATIENT") ||
    rows.find((p) => p.kind === "DOCTOR");
  return {
    ...publicUser(u),
    active: u.active,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    profile: p
      ? {
          kind: p.kind,
          insuranceId: p.data?.insuranceId || "",
          birthDate: p.data?.birthDate || "",
          license: p.data?.license || "",
          specialty: p.data?.specialty || "",
        }
      : null,
  };
}
export async function updateSelf(actor, input) {
  const u = await users.findByPk(actor.id);
  assert(u, 404, "USER_NOT_FOUND");
  assert(
    await bcrypt.compare(input.currentPassword, u.passwordHash),
    422,
    "CURRENT_PASSWORD_INCORRECT",
  );
  const { currentPassword, ...fields } = input;
  return patch(actor, actor.id, fields, { passwordHash: u.passwordHash });
}
export async function patch(actor, id, input, proof = {}) {
  id = id.toLowerCase();
  assert(
    actor.role === "ADMIN" || (actor.id === id && proof.passwordHash),
    403,
    "ROLE_FORBIDDEN",
  );
  if (actor.id === id)
    assert(
      !["active", "role", "organizationId", "insuranceId", "birthDate"].some(
        (k) => input[k] !== undefined,
      ),
      422,
      "CANNOT_DISABLE_SELF",
    );
  await db.transaction(async (transaction) => {
    const u = await users.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    assert(u, 404, "USER_NOT_FOUND");
    if (proof.passwordHash)
      assert(
        u.passwordHash === proof.passwordHash,
        422,
        "CURRENT_PASSWORD_INCORRECT",
      );
    const role = input.role || u.role,
      org =
        input.organizationId === undefined
          ? u.organizationId
          : input.organizationId;
    assert(
      !["ISSUER", "MANAGER"].includes(role) || org,
      422,
      "ORGANIZATION_REQUIRED",
    );
    if (org)
      assert(
        await organizations.findByPk(org, { transaction }),
        422,
        "ORGANIZATION_NOT_FOUND",
      );
    if (input.email && input.email !== u.email)
      assert(
        !(await users.findOne({ where: { email: input.email }, transaction })),
        409,
        "EMAIL_EXISTS",
      );
    if (
      u.wallet &&
      (input.active === false ||
        (input.role && input.role !== u.role) ||
        (input.organizationId !== undefined &&
          input.organizationId !== u.organizationId))
    ) {
      if (u.role === "ISSUER")
        assert(
          !(await registry().isHospitalIssuer(u.wallet)),
          409,
          "REVOKE_CHAIN_WHITELIST_FIRST",
        );
      if (u.role === "MANAGER")
        assert(
          !(await registry().isHealthInspector(u.wallet)),
          409,
          "REVOKE_CHAIN_WHITELIST_FIRST",
        );
    }
    const rows = await profiles.findAll({ where: { userId: id }, transaction });
    const p =
      rows.find((p) => p.kind === "PATIENT") ||
      rows.find((p) => p.kind === "DOCTOR");
    const identityFields = ["insuranceId", "birthDate"].filter(
      (k) => input[k] !== undefined,
    );
    if (identityFields.length) assert(p, 422, "PROFILE_REQUIRED");
    const identityChanged =
      (input.name !== undefined && input.name !== u.name) ||
      identityFields.some((k) => input[k] !== p.data?.[k]);
    if (identityChanged) {
      assert(
        !(await EkycJob.findOne({
          where: {
            userId: id,
            status: { [Op.in]: ["QUEUED", "REVIEW_REQUIRED"] },
          },
          transaction,
        })),
        409,
        "IDENTITY_EDIT_PENDING",
      );
    }
    const { insuranceId, birthDate, ...userFields } = input;
    if (identityChanged) userFields.ekycStatus = "UNVERIFIED";
    await u.update(userFields, { transaction });
    if (identityFields.length)
      await p.update(
        {
          data: {
            ...p.data,
            ...Object.fromEntries(identityFields.map((k) => [k, input[k]])),
          },
        },
        { transaction },
      );
    // Thông tin định danh sau khi sửa được phép thử lại nhưng vẫn giữ nguyên bộ đếm số lần thất bại.
    await Session.destroy({ where: { userId: id }, transaction });
    await audit(
      actor.id,
      identityChanged ? "USER_IDENTITY_UPDATED" : "USER_UPDATED",
      null,
      "OK",
      transaction,
    );
  });
  return detail(actor, id);
}
