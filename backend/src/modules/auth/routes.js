import { detail, updateSelf } from "../users/service.js";
import { selfProfileSchema } from "../users/validation.js";
import {
  challengeSchema,
  linkSchema,
  walletChallenge,
  linkWallet,
} from "./wallet.js";
import { ok } from "../../utils/errors.js";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { controller as c } from "./controller.js";
import { loginSchema, changePasswordSchema } from "./validation.js";
import { authenticate, csrf, validate } from "../../middlewares/security.js";
import { AppError, wrap } from "../../utils/errors.js";
export default function createAuthRouter() {
  const r = Router();
  const limiter = rateLimit({
    windowMs: 15 * 60000,
    limit: 5,
    skipSuccessfulRequests: true,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => next(new AppError(429, "LOGIN_RATE_LIMIT")),
  });
  r.get("/csrf", wrap(c.csrf));
  r.post("/login", csrf, limiter, validate(loginSchema), wrap(c.login));
  r.post(
    "/refresh",
    rateLimit({
      windowMs: 15 * 60000,
      limit: 30,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (req, res, next) => next(new AppError(429, "RATE_LIMIT")),
    }),
    csrf,
    wrap(c.refresh),
  );
  r.get("/me", authenticate, c.me);
  r.get(
    "/profile",
    authenticate,
    wrap(async (req, res) => ok(res, await detail(req.user, req.user.id))),
  );
  r.patch(
    "/profile",
    authenticate,
    csrf,
    rateLimit({
      keyGenerator: (req) => req.user.id,
      windowMs: 15 * 60000,
      limit: 5,
      skipSuccessfulRequests: true,
      handler: (req, res, next) =>
        next(new AppError(429, "PASSWORD_RATE_LIMIT")),
    }),
    validate(selfProfileSchema),
    wrap(async (req, res) => ok(res, await updateSelf(req.user, req.input))),
  );
  r.post(
    "/change-password",
    authenticate,
    csrf,
    rateLimit({
      windowMs: 15 * 60000,
      limit: 5,
      skipSuccessfulRequests: true,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (req, res, next) =>
        next(new AppError(429, "PASSWORD_RATE_LIMIT")),
    }),
    validate(changePasswordSchema),
    wrap(c.password),
  );
  const walletLimit = rateLimit({
    windowMs: 15 * 60000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: { code: "RATE_LIMIT" } },
  });
  r.post(
    "/wallet/challenge",
    authenticate,
    csrf,
    walletLimit,
    validate(challengeSchema),
    wrap(async (req, res) =>
      ok(res, await walletChallenge(req.user, req.session, req.input.wallet)),
    ),
  );
  r.post(
    "/wallet/confirm",
    authenticate,
    csrf,
    walletLimit,
    validate(linkSchema),
    wrap(async (req, res) =>
      ok(res, await linkWallet(req.user, req.session, req.input)),
    ),
  );
  r.post("/logout", authenticate, csrf, wrap(c.logout));
  return r;
}
