import { Router } from "express";
import multer from "multer";
import { controller as c } from "./controller.js";
import { recordSchema, entrySchema } from "./validation.js";
import { roles, validate } from "../../middlewares/security.js";
import { wrap } from "../../utils/errors.js";
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 2, fields: 10 },
});
const r = Router();
r.get("/", wrap(c.list));
r.post(
  "/",
  roles("ISSUER"),
  upload.single("file"),
  validate(recordSchema),
  wrap(c.create),
);
r.get("/:id/file", wrap(c.file));
r.get("/:id", wrap(c.get));
r.post(
  "/:id/:kind(prescription|lab)",
  roles("ISSUER"),
  validate(entrySchema),
  wrap(c.entry),
);
export default r;
