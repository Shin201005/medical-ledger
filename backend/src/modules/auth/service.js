import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { env } from "../../config/env.js";
import { db, User, Session } from "../../config/db.js";
import { findUser, sessions } from "./repository.js";
import { assert } from "../../utils/errors.js";
import { audit } from "../../services/audit.js";
const dummyHash = await bcrypt.hash(crypto.randomBytes(32).toString("hex"), 12);
export const hash = (v) => crypto.createHash("sha256").update(v).digest("hex");
export const publicUser = (u) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  wallet: u.wallet,
  organizationId: u.organizationId,
  ekycStatus: u.ekycStatus,
});
export function tokens(user, session, refresh) {
  return {
    access: jwt.sign({ sid: session.id }, env.jwt, {
      subject: user.id,
      expiresIn: "15m",
      issuer: "medical-ledger",
      algorithm: "HS256",
    }),
    refresh,
    csrf: session.csrf,
    user: publicUser(user),
  };
}
export async function login(input) {
  const u = await findUser(input.email);
  const valid = await bcrypt.compare(
    input.password,
    u?.passwordHash || dummyHash,
  );
  if (!valid || !u?.active) {
    await audit(u?.id || null, "LOGIN_FAILED", null, "DENIED");
    assert(u, 401, "ACCOUNT_NOT_FOUND");
    assert(valid, 401, "WRONG_PASSWORD");
    assert(u.active, 403, "ACCOUNT_DISABLED");
  }
  return db.transaction(async (transaction) => {
    const current = await User.findByPk(u.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    assert(current?.active, 403, "ACCOUNT_DISABLED");
    assert(current.passwordHash === u.passwordHash, 401, "WRONG_PASSWORD");
    const refresh = crypto.randomBytes(48).toString("hex");
    const session = await sessions.create(
      {
        userId: current.id,
        refreshHash: hash(refresh),
        csrf: crypto.randomBytes(32).toString("hex"),
        expiresAt: new Date(Date.now() + 7 * 86400000),
      },
      { transaction },
    );
    await audit(current.id, "LOGIN", null, "OK", transaction);
    return tokens(current, session, refresh);
  });
}
export async function refreshSession(raw, csrf) {
  assert(typeof raw === "string", 401, "REFRESH_REQUIRED");
  return db.transaction(async (transaction) => {
    const s = await sessions.findOne({
      where: { refreshHash: hash(raw) },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    assert(s && s.expiresAt > new Date(), 401, "REFRESH_INVALID");
    assert(s.csrf === csrf, 403, "CSRF_SESSION_MISMATCH");
    const u = await findUserById(s.userId);
    assert(u?.active, 401, "ACCOUNT_DISABLED");
    const next = crypto.randomBytes(48).toString("hex");
    await s.update(
      { refreshHash: hash(next), csrf: crypto.randomBytes(32).toString("hex") },
      { transaction },
    );
    return tokens(u, s, next);
  });
}
async function findUserById(id) {
  const { User } = await import("../../config/db.js");
  return User.findByPk(id);
}

// Khóa tài khoản và thu hồi toàn bộ phiên trong cùng transaction, kể cả phiên hiện tại.
export async function changePassword(userId, input) {
  return db.transaction(async (transaction) => {
    const user = await User.findByPk(userId, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    assert(user?.active, 403, "ACCOUNT_DISABLED");
    assert(
      await bcrypt.compare(input.currentPassword, user.passwordHash),
      422,
      "CURRENT_PASSWORD_INCORRECT",
    );
    assert(
      !(await bcrypt.compare(input.newPassword, user.passwordHash)),
      422,
      "PASSWORD_UNCHANGED",
    );
    await user.update(
      { passwordHash: await bcrypt.hash(input.newPassword, 12) },
      { transaction },
    );
    await Session.destroy({ where: { userId }, transaction });
    await audit(userId, "PASSWORD_CHANGED", null, "OK", transaction);
    return { changed: true, loginRequired: true };
  });
}
