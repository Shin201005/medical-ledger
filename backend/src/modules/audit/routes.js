import { createCheckpoint, verifyCheckpoint } from "./checkpoint.js";
import { auditIntegrity } from "../../services/audit.js";
import { ok } from "../../utils/errors.js";
import { Router } from "express";
import { roles } from "../../middlewares/security.js";
import { wrap } from "../../utils/errors.js";
import { listAudit } from "./controller.js";
const r = Router();
r.get(
  "/checkpoint",
  roles("ADMIN"),
  wrap(async (req, res) => ok(res, await createCheckpoint())),
);
r.post(
  "/checkpoint/verify",
  roles("ADMIN"),
  wrap(async (req, res) => ok(res, await verifyCheckpoint(req.body))),
);
r.get(
  "/integrity",
  roles("ADMIN"),
  wrap(async (req, res) => ok(res, await auditIntegrity())),
);
r.get("/", roles("ADMIN", "MANAGER"), wrap(listAudit));
export default r;
