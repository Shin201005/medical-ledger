import multer from "multer";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { Router } from "express";
import { roles } from "../../middlewares/security.js";
import { wrap, assert, ok, AppError } from "../../utils/errors.js";
import { upload } from "../medical-records/routes.js";
import { env } from "../../config/env.js";
const r = Router();
r.post(
  "/enhance-xray",
  roles("ISSUER"),
  upload.single("file"),
  wrap(async (req, res) => {
    assert(req.file, 422, "FILE_REQUIRED");
    const form = new FormData();
    form.append("file", new Blob([req.file.buffer]), "xray.png");
    const result = await fetch(`${env.ai}/api/medical-image/enhance-xray`, {
      method: "POST",
      headers: { "x-service-token": env.aiToken },
      body: form,
      signal: AbortSignal.timeout(30000),
    });
    assert(
      result.ok,
      result.status === 422 ? 422 : result.status === 413 ? 413 : 503,
      result.status === 422
        ? "AI_IMAGE_INVALID"
        : result.status === 413
          ? "FILE_TOO_LARGE"
          : "AI_UNAVAILABLE",
    );
    res.type("png").send(Buffer.from(await result.arrayBuffer()));
  }),
);
export default r;

// Teaching module is available to authenticated roles, independently of clinical access.
const labRoles = roles("ADMIN", "ISSUER", "HOLDER", "MANAGER");
const labUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 2, fields: 1 },
});
const labLimit = rateLimit({
  windowMs: 60000,
  limit: 30,
  keyGenerator: (req) => req.user.id,
  handler: (req, res, next) => next(new AppError(429, "RATE_LIMIT")),
});
const mechanismSchema = z.enum([
  "grayscale",
  "brightness",
  "contrast",
  "negative",
  "histogram",
  "clahe",
  "gaussian",
  "median",
  "bilateral",
  "sharpen",
  "restore",
  "threshold",
  "morphology",
  "edges",
  "face",
]);
async function labResponse(response) {
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    const known = [
      "IMAGE_LAB_MECHANISM_INVALID",
      "IMAGE_LAB_REFERENCE_NOT_ALLOWED",
      "IMAGE_LAB_IMAGE_TOO_SMALL",
      "IMAGE_LAB_FACE_UNAVAILABLE",
      "IMAGE_LAB_FACE_MODEL_UNAVAILABLE",
      "IMAGE_LAB_OUTPUT_TOO_LARGE",
    ];
    const code = known.includes(payload.detail)
      ? payload.detail
      : response.status === 413
        ? "FILE_TOO_LARGE"
        : response.status === 422
          ? "AI_IMAGE_INVALID"
          : "IMAGE_LAB_UNAVAILABLE";
    throw new AppError(
      [413, 422, 503].includes(response.status) ? response.status : 503,
      code,
    );
  }
  return response.json();
}
r.get(
  "/lab/mechanisms",
  labRoles,
  wrap(async (req, res) => {
    let response;
    try {
      response = await fetch(`${env.ai}/api/image-lab/mechanisms`, {
        headers: { "x-service-token": env.aiToken },
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new AppError(503, "IMAGE_LAB_UNAVAILABLE");
    }
    ok(res, await labResponse(response));
  }),
);
r.post(
  "/lab",
  labRoles,
  labLimit,
  labUpload.fields([
    { name: "file", maxCount: 1 },
    { name: "reference", maxCount: 1 },
  ]),
  wrap(async (req, res) => {
    try {
      const mechanism = mechanismSchema.parse(req.body.mechanism);
      assert(req.files?.file?.[0], 422, "FILE_REQUIRED");
      assert(
        mechanism === "face" || !req.files?.reference,
        422,
        "IMAGE_LAB_REFERENCE_NOT_ALLOWED",
      );
      const form = new FormData();
      form.append("mechanism", mechanism);
      for (const [name, files] of Object.entries(req.files || {})) {
        const file = files[0];
        assert(
          ["image/png", "image/jpeg"].includes(file.mimetype),
          422,
          "FILE_TYPE_INVALID",
        );
        form.append(
          name,
          new Blob([file.buffer], { type: file.mimetype }),
          name + ".png",
        );
      }
      let response;
      try {
        response = await fetch(`${env.ai}/api/image-lab/process`, {
          method: "POST",
          headers: { "x-service-token": env.aiToken },
          body: form,
          signal: AbortSignal.timeout(90000),
        });
      } catch {
        throw new AppError(503, "IMAGE_LAB_UNAVAILABLE");
      }
      ok(res, await labResponse(response));
    } finally {
      for (const files of Object.values(req.files || {}))
        for (const file of files) file.buffer.fill(0);
    }
  }),
);
