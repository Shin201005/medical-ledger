import { Router } from "express";
import rateLimit from "express-rate-limit";
import { AppError, wrap } from "../../utils/errors.js";
import { check } from "./controller.js";
const r = Router();
r.use(
  rateLimit({
    windowMs: 600000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res, next) => next(new AppError(429, "VERIFY_RATE_LIMIT")),
  }),
);
r.get("/:id", wrap(check));
export default r;
