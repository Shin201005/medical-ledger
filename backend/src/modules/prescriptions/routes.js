import { Router } from "express";
import { listPrescriptions } from "./controller.js";
import { roles } from "../../middlewares/security.js";
import { wrap } from "../../utils/errors.js";
const r = Router();
r.get("/:recordId", roles("ISSUER", "HOLDER"), wrap(listPrescriptions));
export default r;
