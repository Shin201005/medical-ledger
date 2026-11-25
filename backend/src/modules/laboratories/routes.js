import { Router } from "express";
import { roles } from "../../middlewares/security.js";
import { wrap } from "../../utils/errors.js";
import { upload } from "../medical-records/routes.js";
import { cleanCsv } from "./controller.js";
const r = Router();
r.post("/clean-csv", roles("ISSUER"), upload.single("file"), wrap(cleanCsv));
export default r;
