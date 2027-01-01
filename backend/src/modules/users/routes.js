import { z } from "zod";
import { Router } from "express";
import rateLimit from "express-rate-limit";
import { controller as c } from "./controller.js";
import {
  createUserSchema,
  patchUserSchema,
  adminResetPasswordSchema,
} from "./validation.js";
import { roles, validate } from "../../middlewares/security.js";
import { AppError, wrap } from "../../utils/errors.js";
const resetPasswordLimit = rateLimit({
  windowMs: 15 * 60000,
  limit: 10,
  keyGenerator: (req) => req.user?.id || req.ip,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res, next) => next(new AppError(429, "PASSWORD_RATE_LIMIT")),
});
const r = Router();
r.param("id", (req, res, next, id) => {
  try {
    z.string().uuid().parse(id);
    next();
  } catch (error) {
    next(error);
  }
});
r.get("/", roles("ADMIN", "ISSUER", "HOLDER"), wrap(c.list));
r.get("/:id", roles("ADMIN"), wrap(c.detail));
r.post("/", roles("ADMIN"), validate(createUserSchema), wrap(c.create));
r.patch("/:id", roles("ADMIN"), validate(patchUserSchema), wrap(c.patch));
r.post(
  "/:id/reset-password",
  roles("ADMIN"),
  resetPasswordLimit,
  validate(adminResetPasswordSchema),
  wrap(c.resetPassword),
);
export default r;
