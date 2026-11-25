import { Router } from "express";
import { listConsent } from "./controller.js";
import { roles } from "../../middlewares/security.js";
import { wrap } from "../../utils/errors.js";
const r = Router();
r.get("/:id", roles("HOLDER"), wrap(listConsent));
export default r;
