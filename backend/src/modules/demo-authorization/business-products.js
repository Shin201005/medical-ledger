// Lab opt-in: sửa THẬT bảng medical_products. API /products thông thường giữ nguyên.
import { Router } from "express";
import { z } from "zod";
import { Op } from "sequelize";
import { MedicalProduct, Organization, db } from "../../config/db.js";
import { audit } from "../../services/audit.js";
import { assert, ok, wrap } from "../../utils/errors.js";
import { productSchema, uuid } from "../products/validation.js";

const change = productSchema.pick({ name: true, quantity: true }).strict();
const query = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1) }).strict();
const view = (row) => {
  const p = row.toJSON();
  return Object.fromEntries(["id", "organizationId", "code", "name", "quantity", "unit", "updatedAt"].map((key) => [key, p[key]]));
};

// Dependency injection chỉ phục vụ test. Runtime mặc định dùng model Sequelize thật.
export function createBusinessProductsDemo(config, deps = { Product: MedicalProduct, Organization, db, audit }) {
  const router = Router();
  router.use((req, res, next) => {
    if (!config.enabled) return res.status(404).json({ error: { code: "NOT_FOUND" } });
    if (!req.user?.id) return res.status(401).json({ error: { code: "AUTH_REQUIRED" } });
    res.set("Cache-Control", "no-store");
    next();
  });
  const context = (actor) => ({
    enforced: config.enforced, realBusinessData: true, table: "medical_products",
    persistence: "PostgreSQL; reload/restart does not reset products",
    actor: { id: actor.id, role: actor.role, organizationId: actor.organizationId },
  });
  // Danh sách phục vụ chọn đích demo: mọi actor đã đăng nhập được xem metadata sản phẩm
  // trong Lab đang bật, không thay đổi quyền GET /api/v1/products thông thường.
  router.get("/", wrap(async (req, res) => {
    const { page } = query.parse(req.query);
    const { rows, count } = await deps.Product.findAndCountAll({
      attributes: ["id", "organizationId", "code", "name", "quantity", "unit", "updatedAt"],
      order: [["createdAt", "DESC"], ["id", "ASC"]], limit: 50, offset: (page - 1) * 50,
    });
    const ids = [...new Set(rows.map((p) => p.organizationId))];
    const organizations = ids.length ? await deps.Organization.findAll({ where: { id: { [Op.in]: ids } }, attributes: ["id", "name"] }) : [];
    const names = new Map(organizations.map((o) => [o.id, o.name]));
    ok(res, { ...context(req.user), items: rows.map((r) => ({ ...view(r), organizationName: names.get(r.organizationId) || r.organizationId })), total: count, page, pageSize: 50 });
  }));
  router.get("/:id", wrap(async (req, res) => {
    const row = await deps.Product.findByPk(uuid.parse(req.params.id));
    assert(row, 404, "PRODUCT_NOT_FOUND");
    ok(res, { ...context(req.user), product: view(row) });
  }));
  router.patch("/:id", wrap(async (req, res) => {
    const id = uuid.parse(req.params.id);
    const input = change.parse(req.body); // Không nhận role, organizationId, enforced.
    const result = await deps.db.transaction(async (transaction) => {
      const row = await deps.Product.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      assert(row, 404, "PRODUCT_NOT_FOUND");
      if (config.enforced) {
        assert(["ADMIN", "ISSUER"].includes(req.user.role), 403, "DEMO_ROLE_FORBIDDEN");
        assert(req.user.role === "ADMIN" || (req.user.organizationId && row.organizationId === req.user.organizationId), 403, "DEMO_SCOPE_FORBIDDEN");
      }
      const before = view(row);
      // Sequelize UPDATE trực tiếp bản ghi nghiệp vụ: không copy sang bảng/RAM riêng.
      await row.update(input, { transaction });
      await deps.audit(req.user.id, "DEMO_BUSINESS_PRODUCT_UPDATED", null, "OK", transaction);
      return { before, product: view(row) };
    });
    ok(res, { ...context(req.user), ...result });
  }));
  return router;
}
