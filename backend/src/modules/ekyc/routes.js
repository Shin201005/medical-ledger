import { Router } from "express";
import { controller as c } from "./controller.js";
import { reviewSchema } from "./validation.js";
import { upload } from "../medical-records/routes.js";
import { roles, validate } from "../../middlewares/security.js";
import { wrap } from "../../utils/errors.js";
const r = Router();
r.get("/", roles("ADMIN", "HOLDER"), wrap(c.list));
r.post(
  "/",
  roles("HOLDER"),
  upload.fields([
    { name: "card", maxCount: 1 },
    { name: "selfie", maxCount: 1 },
  ]),
  wrap(c.submit),
);
r.post("/:id/review", roles("ADMIN"), validate(reviewSchema), wrap(c.review));
export default r;
