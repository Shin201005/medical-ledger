import { Op } from "sequelize";
import { db, MedicalProduct, ProductPackageImage } from "../../config/db.js";
import { env } from "../../config/env.js";
import { assert, AppError } from "../../utils/errors.js";
import { audit } from "../../services/audit.js";
import { get, listWhere } from "./service.js";
import { descriptorSchema, rankPackages } from "./package-match.js";
async function describe(file) {
  assert(file, 422, "FILE_REQUIRED");
  assert(
    ["image/png", "image/jpeg"].includes(file.mimetype),
    422,
    "PRODUCT_IMAGE_REQUIRED",
  );
  const form = new FormData();
  form.append(
    "file",
    new Blob([file.buffer], { type: file.mimetype }),
    "package.png",
  );
  let response;
  try {
    response = await fetch(`${env.ai}/api/products/package-descriptor`, {
      method: "POST",
      headers: { "x-service-token": env.aiToken },
      body: form,
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new AppError(503, "PACKAGE_SERVICE_UNAVAILABLE");
  }
  assert(
    response.ok,
    response.status === 422 ? 422 : 503,
    response.status === 422
      ? "PRODUCT_IMAGE_INVALID"
      : "PACKAGE_SERVICE_UNAVAILABLE",
  );
  const result = await response.json();
  const parsed = descriptorSchema.safeParse(result.descriptor);
  assert(
    parsed.success &&
      typeof result.preview === "string" &&
      /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(result.preview) &&
      result.preview.length <= 300000,
    503,
    "PACKAGE_SERVICE_UNAVAILABLE",
  );
  return { ...result, descriptor: parsed.data };
}
export async function read(actor, id) {
  await get(actor, id);
  const row = await ProductPackageImage.findByPk(id, {
    attributes: ["productId", "preview", "updatedAt"],
  });
  return row?.toJSON() || null;
}
export async function save(actor, id, file) {
  await get(actor, id);
  const result = await describe(file);
  await db.transaction(async (transaction) => {
    // Kiểm tra lại và khóa bản ghi sản phẩm sau suy luận để tuần tự hóa thao tác sửa/xóa.
    const product = await MedicalProduct.findOne({
      where: { ...listWhere(actor, {}), id },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    assert(product, 404, "PRODUCT_NOT_FOUND");
    await ProductPackageImage.upsert(
      { productId: id, preview: result.preview, descriptor: result.descriptor },
      { transaction },
    );
    await audit(actor.id, "PRODUCT_PACKAGE_SAVED", null, "OK", transaction);
  });
  return { productId: id, preview: result.preview, steps: result.steps };
}
export async function remove(actor, id) {
  await db.transaction(async (transaction) => {
    await get(actor, id, transaction);
    await ProductPackageImage.destroy({
      where: { productId: id },
      transaction,
    });
    await audit(actor.id, "PRODUCT_PACKAGE_REMOVED", null, "OK", transaction);
  });
  return { removed: true };
}
export async function search(actor, file, organizationId) {
  assert(file, 422, "FILE_REQUIRED");
  assert(
    ["image/png", "image/jpeg"].includes(file.mimetype),
    422,
    "PRODUCT_IMAGE_REQUIRED",
  );
  const where = listWhere(actor, { organizationId });
  const rows = await ProductPackageImage.findAll({
    attributes: ["productId", "descriptor"],
    include: [{ model: MedicalProduct, as: "product", where, required: true }],
    limit: 501,
  });
  assert(rows.length <= 500, 422, "PACKAGE_CATALOG_LIMIT");
  if (!rows.length)
    return {
      matches: [],
      catalogSize: 0,
      warnings: [
        "Chưa có ảnh mẫu bao bì trong phạm vi này. Mở chi tiết sản phẩm để thêm ảnh mẫu.",
      ],
    };
  const analysis = await describe(file);
  const matches = rankPackages(
    analysis.descriptor,
    rows.map((r) => r.toJSON()),
  );
  const previews = await ProductPackageImage.findAll({
    where: { productId: { [Op.in]: matches.map((m) => m.product.id) } },
    attributes: ["productId", "preview"],
  });
  const lookup = new Map(previews.map((r) => [r.productId, r.preview]));
  return {
    matches: matches
      .filter((m) => lookup.has(m.product.id))
      .map((m) => ({ ...m, preview: lookup.get(m.product.id) })),
    catalogSize: rows.length,
    analysis: { steps: analysis.steps },
    warnings: [
      "Chỉ xếp hạng độ giống ảnh, không xác nhận cùng thuốc. Kiểm tra tên, hàm lượng và thông tin trên bao bì.",
      "Chụp sát bao bì, cùng mặt với ảnh mẫu; nền, ánh sáng và góc chụp ảnh hưởng kết quả.",
    ],
  };
}
