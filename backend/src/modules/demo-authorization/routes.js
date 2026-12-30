import { Router } from "express";
import { z } from "zod";
import { assert, ok } from "../../utils/errors.js";

// Chế độ cố ý bỏ kiểm tra quyền chỉ giới hạn trong dữ liệu giả theo từng user ở RAM.
// Tuyệt đối không import model nghiệp vụ hay gọi dịch vụ blockchain/lưu trữ tại đây.
export function demoConfig(source = process.env) {
  for (const key of ["DEMO_AUTHZ_ENABLED", "DEMO_AUTHZ_ENFORCED"]) {
    if (source[key] !== undefined && !["true", "false"].includes(source[key]))
      throw new Error(`${key} must be true or false`);
  }
  const enabled = source.DEMO_AUTHZ_ENABLED === "true";
  if (enabled && source.NODE_ENV === "production")
    throw new Error("Authorization demo is disabled in production");
  return { enabled, enforced: source.DEMO_AUTHZ_ENFORCED !== "false" };
}
const change = z.object({ name: z.string().trim().min(1).max(100), quantity: z.number().int().min(0).max(1000) }).strict();
const settings = z.object({ banner: z.string().trim().min(1).max(100) }).strict();
export function createAuthorizationDemo(config = demoConfig()) {
  const router = Router();
  const sandboxes = new Map();
  router.use((req, res, next) => {
    if (!config.enabled) return res.status(404).json({ error: { code: "NOT_FOUND" } });
    if (!req.user?.id) return res.status(401).json({ error: { code: "AUTH_REQUIRED" } });
    res.set("Cache-Control", "no-store");
    next();
  });
  const fresh = (actor) => ({
    products: [
      { id: "product-a", organizationId: actor.organizationId || "synthetic-clinic-a", name: "Paracetamol DEMO A", quantity: 10 },
      { id: "product-b", organizationId: "synthetic-foreign-clinic", name: "Gauze DEMO B", quantity: 20 },
    ],
    settings: { banner: "Synthetic admin setting" },
  });
  function state(actor) {
    if (!sandboxes.has(actor.id)) {
      // Giới hạn bộ nhớ; dữ liệu mẫu là tạm thời và có thể được đặt lại hoặc xóa bớt.
      if (sandboxes.size >= 100) sandboxes.delete(sandboxes.keys().next().value);
      sandboxes.set(actor.id, fresh(actor));
    }
    return sandboxes.get(actor.id);
  }
  function endpoint(fn) { return (req, res, next) => { try { fn(req, res); } catch (e) { next(e); } }; }
  const context = () => ({ enforced: config.enforced, syntheticOnly: true, persistence: "per-user RAM; restart resets fixtures" });
  router.get("/", endpoint((req, res) => ok(res, { ...context(), actor: { id: req.user.id, role: req.user.role, organizationId: req.user.organizationId }, ...state(req.user) })));
  router.post("/reset", endpoint((req, res) => { sandboxes.set(req.user.id, fresh(req.user)); ok(res, { ...context(), ...state(req.user) }); }));
  router.patch("/products/:id", endpoint((req, res) => {
    const input = change.parse(req.body);
    const row = state(req.user).products.find((p) => p.id === req.params.id);
    assert(row, 404, "DEMO_PRODUCT_NOT_FOUND");
    if (config.enforced) {
      assert(["ADMIN", "ISSUER"].includes(req.user.role), 403, "DEMO_ROLE_FORBIDDEN");
      assert(req.user.role === "ADMIN" || (req.user.organizationId && row.organizationId === req.user.organizationId), 403, "DEMO_SCOPE_FORBIDDEN");
    }
    Object.assign(row, input);
    ok(res, { ...context(), product: row });
  }));
  router.patch("/admin-settings", endpoint((req, res) => {
    const input = settings.parse(req.body);
    if (config.enforced) assert(req.user.role === "ADMIN", 403, "DEMO_ROLE_FORBIDDEN");
    Object.assign(state(req.user).settings, input);
    ok(res, { ...context(), settings: state(req.user).settings });
  }));
  return router;
}
