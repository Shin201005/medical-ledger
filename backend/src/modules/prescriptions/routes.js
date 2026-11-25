import { Router } from "express";
import { listPrescriptions } from "./controller.js";
import { wrap } from "../../utils/errors.js";
const r = Router();
r.get("/:recordId", wrap(listPrescriptions));
export default r;
