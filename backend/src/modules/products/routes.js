import * as packages from "./package-images.js";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { searchImage, searchText } from "./image-search.js";
import { Router } from "express";
import multer from "multer";
import { roles } from "../../middlewares/security.js";
import { wrap, ok, assert, AppError } from "../../utils/errors.js";
import { env } from "../../config/env.js";
import { productSchema, idsSchema, querySchema, uuid } from "./validation.js";
import * as service from "./service.js";
import { exportCsv } from "./transfer.js";
const r = Router();
r.use(roles("ADMIN", "ISSUER"));
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 2 },
});
r.get(
  "/",
  wrap(async (req, res) =>
    ok(res, await service.list(req.user, querySchema.parse(req.query))),
  ),
);
r.get(
  "/export",
  wrap(async (req, res) => {
    const rows = await service.exportRows(
      req.user,
      querySchema.parse(req.query),
    );
    assert(
      ["csv", "json"].includes(req.query.format || "csv"),
      422,
      "PRODUCT_IMPORT_FORMAT",
    );
    res.set(
      "Content-Disposition",
      `attachment; filename="medical-products.${req.query.format === "json" ? "json" : "csv"}"`,
    );
    if (req.query.format === "json")
      res.type("application/json").send(JSON.stringify(rows, null, 2));
    else res.type("text/csv; charset=utf-8").send(exportCsv(rows));
  }),
);
r.post(
  "/import",
  upload.single("file"),
  wrap(async (req, res) =>
    ok(
      res,
      await service.importFile(req.user, req.file, req.body.organizationId),
      201,
    ),
  ),
);
r.post(
  "/ocr",
  upload.single("file"),
  wrap(async (req, res) => {
    service.scope(req.user);
    assert(req.file, 422, "FILE_REQUIRED");
    assert(
      ["image/png", "image/jpeg"].includes(req.file.mimetype),
      422,
      "PRODUCT_IMAGE_REQUIRED",
    );
    const form = new FormData();
    form.append(
      "file",
      new Blob([req.file.buffer], { type: req.file.mimetype }),
      "label-image",
    );
    let response;
    try {
      response = await fetch(`${env.ai}/api/products/ocr`, {
        method: "POST",
        headers: { "x-service-token": env.aiToken },
        body: form,
        signal: AbortSignal.timeout(60000),
      });
    } catch {
      assert(false, 503, "PRODUCT_OCR_UNAVAILABLE");
    }
    assert(
      response.ok,
      response.status === 422 ? 422 : 503,
      response.status === 422
        ? "PRODUCT_IMAGE_INVALID"
        : "PRODUCT_OCR_UNAVAILABLE",
    );
    const result = await response.json();
    ok(res, result);
  }),
);
r.post(
  "/bulk-delete",
  wrap(async (req, res) =>
    ok(
      res,
      await service.bulk(req.user, idsSchema.parse(req.body).ids, "delete"),
    ),
  ),
);
r.post(
  "/copy",
  wrap(async (req, res) =>
    ok(
      res,
      await service.bulk(req.user, idsSchema.parse(req.body).ids, "copy"),
      201,
    ),
  ),
);
const imageSearchLimit = rateLimit({
  windowMs: 60000,
  limit: 8,
  keyGenerator: (req) => req.user.id,
  handler: (req, res, next) => next(new AppError(429, "RATE_LIMIT")),
});
r.post(
  "/search-image",
  imageSearchLimit,
  upload.single("file"),
  wrap(async (req, res) => {
    try {
      const input = z
        .object({ organizationId: z.string().uuid().optional() })
        .strict()
        .parse(req.body);
      ok(res, await searchImage(req.user, req.file, input.organizationId));
    } finally {
      req.file?.buffer.fill(0);
    }
  }),
);
r.post(
  "/search-text",
  wrap(async (req, res) => {
    const input = z
      .object({
        text: z.string().trim().min(1).max(10000),
        organizationId: z.string().uuid().optional(),
        inStock: z.boolean().optional(),
        size: z.string().regex(/^(?:xxxs|xxs|xs|s|m|l|xl|xxl|xxxl|[0-9]{1,3}(?:\.[0-9])?)$/).optional(),
      })
      .strict()
      .parse(req.body);
    ok(
      res,
      await searchText(
        req.user,
        [{ name: "Chữ đã kiểm tra/chỉnh", text: input.text }],
        input.organizationId,
        { inStock: input.inStock, size: input.size },
      ),
    );
  }),
);
r.post(
  "/search-package",
  imageSearchLimit,
  upload.single("file"),
  wrap(async (req, res) => {
    try {
      const input = z
        .object({ organizationId: z.string().uuid().optional() })
        .strict()
        .parse(req.body);
      ok(res, await packages.search(req.user, req.file, input.organizationId));
    } finally {
      req.file?.buffer.fill(0);
    }
  }),
);
r.get(
  "/:id/package-image",
  wrap(async (req, res) =>
    ok(res, await packages.read(req.user, uuid.parse(req.params.id))),
  ),
);
r.put(
  "/:id/package-image",
  imageSearchLimit,
  upload.single("file"),
  wrap(async (req, res) => {
    try {
      ok(
        res,
        await packages.save(req.user, uuid.parse(req.params.id), req.file),
      );
    } finally {
      req.file?.buffer.fill(0);
    }
  }),
);
r.delete(
  "/:id/package-image",
  wrap(async (req, res) =>
    ok(res, await packages.remove(req.user, uuid.parse(req.params.id))),
  ),
);
r.get(
  "/:id",
  wrap(async (req, res) =>
    ok(res, await service.get(req.user, uuid.parse(req.params.id))),
  ),
);
r.post(
  "/",
  wrap(async (req, res) =>
    ok(res, await service.create(req.user, productSchema.parse(req.body)), 201),
  ),
);
r.patch(
  "/:id",
  wrap(async (req, res) =>
    ok(
      res,
      await service.update(
        req.user,
        uuid.parse(req.params.id),
        productSchema.parse(req.body),
      ),
    ),
  ),
);
r.delete(
  "/:id",
  wrap(async (req, res) =>
    ok(
      res,
      await service.bulk(req.user, [uuid.parse(req.params.id)], "delete"),
    ),
  ),
);
export default r;
