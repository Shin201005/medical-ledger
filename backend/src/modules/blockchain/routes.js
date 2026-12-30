import { Router } from "express";
import { z } from "zod";
import { controller as c } from "./controller.js";
import { operationSchema, confirmSchema } from "./validation.js";
import { validate } from "../../middlewares/security.js";
import { wrap } from "../../utils/errors.js";
const uuidParam = (req, res, next) => {
  try {
    req.params.id = z.string().uuid().parse(req.params.id);
    next();
  } catch (e) {
    next(e);
  }
};
const r = Router();
r.get("/config", c.config);
r.get("/operations", wrap(c.list));
r.post("/operations", validate(operationSchema), wrap(c.prepare));
r.post(
  "/operations/:id/confirm",
  uuidParam,
  validate(confirmSchema),
  wrap(c.confirm),
);
r.post("/operations/:id/fail", uuidParam, wrap(c.fail));
export default r;
