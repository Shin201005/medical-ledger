import { requestContext } from "../services/request-context.js";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { Session, User } from "../config/db.js";
import { assert, wrap } from "../utils/errors.js";
export const safeEqual = (a, b) => {
  if (typeof a !== "string" || typeof b !== "string") return false;
  const left = Buffer.from(a),
    right = Buffer.from(b);
  return left.length === right.length && crypto.timingSafeEqual(left, right);
};
export const authenticate = wrap(async (req, res, next) => {
  let token;
  try {
    token = jwt.verify(req.cookies.accessToken, env.jwt, {
      algorithms: ["HS256"],
      issuer: "medical-ledger",
    });
  } catch {
    assert(false, 401, "AUTH_REQUIRED");
  }
  const session = await Session.findByPk(token.sid);
  assert(
    session && session.expiresAt > new Date() && session.userId === token.sub,
    401,
    "SESSION_EXPIRED",
  );
  const user = await User.findByPk(token.sub);
  assert(user?.active, 401, "ACCOUNT_DISABLED");
  const context = requestContext.getStore();
  if (context) context.role = user.role;
  req.user = user;
  req.session = session;
  next();
});
export const roles =
  (...allowed) =>
  (req, res, next) => {
    try {
      assert(allowed.includes(req.user.role), 403, "ROLE_FORBIDDEN");
      next();
    } catch (e) {
      next(e);
    }
  };
export const csrf = (req, res, next) => {
  try {
    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      assert(req.get("origin") === env.origin, 403, "ORIGIN_FORBIDDEN");
      assert(
        safeEqual(req.get("x-csrf-token"), req.cookies.csrfToken),
        403,
        "CSRF_INVALID",
      );
      if (req.session)
        assert(
          safeEqual(req.session.csrf, req.get("x-csrf-token")),
          403,
          "CSRF_SESSION_MISMATCH",
        );
    }
    next();
  } catch (e) {
    next(e);
  }
};
export const validate = (schema) => (req, res, next) => {
  try {
    req.input = schema.parse(req.body);
    next();
  } catch (e) {
    next(e);
  }
};
