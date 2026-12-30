import { Router } from "express";
import { controller as c } from "./controller.js";
import { profileSchema } from "./validation.js";
import { roles, validate } from "../../middlewares/security.js";
import { wrap } from "../../utils/errors.js";
const r = Router();
r.get("/", roles("ADMIN", "HOLDER", "ISSUER"), wrap(c.list));
r.post("/", roles("ADMIN"), validate(profileSchema), wrap(c.save));
export default r;
