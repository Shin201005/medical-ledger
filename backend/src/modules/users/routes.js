import { z } from "zod";
import { Router } from "express";
import { controller as c } from "./controller.js";
import { createUserSchema, patchUserSchema } from "./validation.js";
import { roles, validate } from "../../middlewares/security.js";
import { wrap } from "../../utils/errors.js";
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
export default r;
