import { Router } from "express";
import { roles } from "../../middlewares/security.js";
import { wrap } from "../../utils/errors.js";
import { listAudit } from "./controller.js";
const r = Router();
r.get("/", roles("ADMIN", "MANAGER"), wrap(listAudit));
export default r;
