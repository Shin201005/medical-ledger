import { createBusinessProductsDemo } from "./modules/demo-authorization/business-products.js";
import { createAuthorizationDemo, demoConfig } from "./modules/demo-authorization/routes.js";
import { requestContext } from "./services/request-context.js";
import { audit as securityAudit } from "./services/audit.js";
import { AppError } from "./utils/errors.js";
import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import crypto from "node:crypto";
import fs from "node:fs";
import swagger from "swagger-ui-express";
import { authenticate, csrf, roles } from "./middlewares/security.js";
import { wrap, ok, errors } from "./utils/errors.js";
import { health } from "./services/health.js";
import images from "./modules/laboratories/image-routes.js";
import auth from "./modules/auth/routes.js";
import users from "./modules/users/routes.js";
import hospitals from "./modules/hospitals/routes.js";
import records from "./modules/medical-records/routes.js";
import blockchain from "./modules/blockchain/routes.js";
import verification from "./modules/verification/routes.js";
import consent from "./modules/consent/routes.js";
import audit from "./modules/audit/routes.js";
import ekyc from "./modules/ekyc/routes.js";
import doctors from "./modules/doctors/routes.js";
import patients from "./modules/patients/routes.js";
import laboratories from "./modules/laboratories/routes.js";
import prescriptions from "./modules/prescriptions/routes.js";
import products from "./modules/products/routes.js";
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use((req, res, next) => {
    req.id = crypto.randomUUID();
    res.set("X-Request-Id", req.id);
    res.set("Cache-Control", "no-store");
    requestContext.run(
      { requestId: req.id, ip: req.ip, method: req.method, path: req.path },
      next,
    );
  });
  app.use(
    rateLimit({
      windowMs: 60000,
      limit: 200,
      standardHeaders: true,
      legacyHeaders: false,
      handler: (req, res, next) => next(new AppError(429, "RATE_LIMIT")),
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());
  app.get("/health/live", (req, res) => ok(res, { status: "UP" }));
  app.use("/api/v1/auth", auth());
  app.use("/api/v1/verify", verification);
  const spec = JSON.parse(
    fs.readFileSync(new URL("../../docs/openapi.json", import.meta.url)),
  );
  app.use("/api-docs", swagger.serve, swagger.setup(spec));
  app.get("/api/v1/openapi.json", (req, res) => res.json(spec));
  app.use("/api/v1", authenticate, csrf);
  const authzDemoConfig = demoConfig();
  app.use("/api/v1/demo/authorization/business-products", createBusinessProductsDemo(authzDemoConfig));
  app.use("/api/v1/demo/authorization", createAuthorizationDemo(authzDemoConfig));
  app.get(
    "/api/v1/system/health",
    roles("ADMIN"),
    wrap(async (req, res) => {
      const result = await health();
      ok(
        res,
        result,
        Object.values(result.services).every((v) => v === "UP") ? 200 : 503,
      );
    }),
  );
  for (const [path, router] of Object.entries({
    images,
    users,
    hospitals,
    records,
    blockchain,
    verify: verification,
    consent,
    audit,
    ekyc,
    doctors,
    patients,
    laboratories,
    prescriptions,
    products,
  }))
    app.use("/api/v1/" + path, router);
  app.use((req, res) =>
    res.status(404).json({ error: { code: "NOT_FOUND" }, requestId: req.id }),
  );
  app.use((error, req, res, next) => {
    if (
      [401, 403, 429].includes(error.status) &&
      (req.path !== "/api/v1/auth/login" || error.status === 429)
    )
      securityAudit(
        req.user?.id || null,
        "SECURITY_" + (error.code || "DENIED"),
        null,
        "DENIED",
      ).catch(() => {});
    next(error);
  });
  app.use(errors);
  return app;
}
