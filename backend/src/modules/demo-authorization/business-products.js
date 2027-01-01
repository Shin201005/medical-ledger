// Lab opt-in: thêm/sửa/xóa THẬT bảng medical_products. API /products thông thường giữ nguyên.
import { Router } from "express";
import { z } from "zod";
import { MedicalProduct, Organization, db } from "../../config/db.js";
import { audit } from "../../services/audit.js";
import { AppError, assert, ok, wrap } from "../../utils/errors.js";
import { productSchema, uuid } from "../products/validation.js";

// PATCH vẫn chỉ nhận các trường nội dung sản phẩm (không nhận role, organizationId, enforced).
const change = productSchema
  .pick({ name: true, quantity: true, code: true, unit: true, price: true })
  .partial({ code: true, unit: true, price: true })
  .extend({ description: z.string().trim().max(5000).optional() })
  .strict();
const query = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1) }).strict();
const view = (row) => {
  const p = row.toJSON();
  const base = Object.fromEntries(
    ["id", "organizationId", "code", "name", "quantity", "unit", "updatedAt"].map((key) => [key, p[key]]),
  );
  if (p.price !== undefined) base.price = p.price;
  if (p.description !== undefined) base.description = p.description;
  return base;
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
  const checkAuthz = (actor, targetOrgId) => {
    if (!config.enforced) return;
    assert(["ADMIN", "ISSUER"].includes(actor.role), 403, "DEMO_ROLE_FORBIDDEN");
    assert(actor.role === "ADMIN" || (actor.organizationId && targetOrgId === actor.organizationId), 403, "DEMO_SCOPE_FORBIDDEN");
  };
  const write = async (fn) => {
    try {
      return await deps.db.transaction(fn);
    } catch (e) {
      if (e?.name === "SequelizeUniqueConstraintError")
        throw new AppError(409, "PRODUCT_CODE_EXISTS");
      throw e;
    }
  };
  // Danh sách phục vụ chọn đích demo: mọi actor đã đăng nhập được xem metadata sản phẩm
  // trong Lab đang bật, không thay đổi quyền GET /api/v1/products thông thường.
  router.get("/", wrap(async (req, res) => {
    const { page } = query.parse(req.query);
    const { rows, count } = await deps.Product.findAndCountAll({
      attributes: ["id", "organizationId", "code", "name", "quantity", "unit", "price", "description", "updatedAt"],
      order: [["createdAt", "DESC"], ["id", "ASC"]], limit: 50, offset: (page - 1) * 50,
    });
    const organizations = await deps.Organization.findAll({ attributes: ["id", "name"], order: [["name", "ASC"]] });
    const names = new Map(organizations.map((o) => [o.id, o.name]));
    ok(res, {
      ...context(req.user),
      organizations: organizations.map((o) => ({ id: o.id, name: o.name })),
      items: rows.map((r) => ({ ...view(r), organizationName: names.get(r.organizationId) || r.organizationId })),
      total: count, page, pageSize: 50,
    });
  }));
  router.get("/:id", wrap(async (req, res) => {
    const row = await deps.Product.findByPk(uuid.parse(req.params.id));
    assert(row, 404, "PRODUCT_NOT_FOUND");
    ok(res, { ...context(req.user), product: view(row) });
  }));
  // Thêm sản phẩm thật vào bảng medical_products để demo RBAC/ABAC khi tạo mới.
  router.post("/", wrap(async (req, res) => {
    const input = productSchema.parse(req.body);
    const product = await write(async (transaction) => {
      checkAuthz(req.user, input.organizationId);
      if (deps.Organization.findByPk) {
        assert(await deps.Organization.findByPk(input.organizationId, { transaction }), 422, "ORGANIZATION_NOT_FOUND");
      }
      const row = await deps.Product.create(input, { transaction });
      await deps.audit(req.user.id, "DEMO_BUSINESS_PRODUCT_CREATED", null, "OK", transaction);
      return view(row);
    });
    res.status(201).json({ data: { ...context(req.user), product } });
  }));
  router.patch("/:id", wrap(async (req, res) => {
    const id = uuid.parse(req.params.id);
    const input = change.parse(req.body); // Không nhận role, organizationId, enforced.
    const result = await write(async (transaction) => {
      const row = await deps.Product.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      assert(row, 404, "PRODUCT_NOT_FOUND");
      checkAuthz(req.user, row.organizationId);
      const before = view(row);
      // Sequelize UPDATE trực tiếp bản ghi nghiệp vụ: không copy sang bảng/RAM riêng.
      await row.update(input, { transaction });
      await deps.audit(req.user.id, "DEMO_BUSINESS_PRODUCT_UPDATED", null, "OK", transaction);
      return { before, product: view(row) };
    });
    ok(res, { ...context(req.user), ...result });
  }));
  // Xóa mềm sản phẩm thật trong bảng medical_products (paranoid: true) để demo RBAC/ABAC khi xóa.
  router.delete("/:id", wrap(async (req, res) => {
    const id = uuid.parse(req.params.id);
    const deleted = await write(async (transaction) => {
      const row = await deps.Product.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      assert(row, 404, "PRODUCT_NOT_FOUND");
      checkAuthz(req.user, row.organizationId);
      const before = view(row);
      await row.destroy({ transaction });
      await deps.audit(req.user.id, "DEMO_BUSINESS_PRODUCT_DELETED", null, "OK", transaction);
      return before;
    });
    ok(res, { ...context(req.user), deleted });
  }));
  return router;
}
