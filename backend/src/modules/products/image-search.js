import { Op } from "sequelize";
import { MedicalProduct } from "../../config/db.js";
import { env } from "../../config/env.js";
import { assert, AppError } from "../../utils/errors.js";
import { listWhere } from "./service.js";
import { rankProducts, strengths } from "./image-match.js";
function catalogSizes(text) {
  return [
    ...String(text || "").normalize("NFC").toLowerCase().matchAll(
      /(?<![\p{L}\p{N}])(?:size|cỡ)\s*[:=-]?\s*(xxxs|xxs|xs|s|m|l|xl|xxl|xxxl|\d{1,3}(?:[.,]\d)?)(?![\p{L}\p{N}]|[.,]\d)/gu,
    ),
  ].map((match) => match[1].replace(",", "."));
}

export async function searchText(actor, variants, organizationId, { inStock = false, size } = {}) {
  const where = listWhere(actor, { q: "", organizationId });
  // Lọc tồn kho trong phạm vi được phép trước khi xếp hạng và giới hạn kết quả.
  if (inStock) where.quantity = { [Op.gt]: 0 };
  const rows = await MedicalProduct.findAll({
    where,
    limit: 2001,
    order: [["name", "ASC"]],
  });
  assert(rows.length <= 2000, 422, "PRODUCT_SEARCH_CATALOG_LIMIT");
  const products = rows.map((row) => row.toJSON());
  const candidates = size
    ? products.filter((product) => {
        const namedSizes = catalogSizes(product.name);
        const sizes = namedSizes.length ? namedSizes : catalogSizes(product.description);
        return sizes.includes(size);
      })
    : products;
  const { matches, conflictCount } = rankProducts(candidates, variants);
  const warnings = [
    "Kết quả là gợi ý theo chữ đọc từ nhãn, không xác nhận cùng thuốc. Kiểm tra tên, hàm lượng và bao bì trước khi chọn.",
  ];
  const units = new Map();
  for (const v of variants)
    for (const dose of strengths(v.text)) {
      if (!units.has(dose.unit)) units.set(dose.unit, new Set());
      units.get(dose.unit).add(dose.number);
    }
  if ([...units.values()].some((values) => values.size > 1))
    warnings.push(
      "OCR đọc được nhiều giá trị cùng đơn vị. Hãy đối chiếu ảnh gốc và sửa chữ trước khi chọn; các lần xử lý có thể đọc khác nhau.",
    );
  if (conflictCount)
    warnings.push(
      "Đã bỏ qua một số kết quả có hàm lượng/dung tích mâu thuẫn với chữ OCR.",
    );
  if (!variants.some((v) => String(v.text || "").trim()))
    warnings.push(
      "Chưa đọc được chữ đủ rõ. Hãy chụp gần nhãn hoặc nhập lại chữ để tìm.",
    );
  return { matches, catalogSize: rows.length, warnings };
}
export async function searchImage(actor, file, organizationId) {
  // Kiểm tra phạm vi trước khi chạy suy luận tốn tài nguyên hoặc gửi ảnh sang AI.
  listWhere(actor, { q: "", organizationId });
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
    "label.png",
  );
  let response;
  try {
    response = await fetch(`${env.ai}/api/products/search-label`, {
      method: "POST",
      headers: { "x-service-token": env.aiToken },
      body: form,
      signal: AbortSignal.timeout(180000),
    });
  } catch {
    throw new AppError(503, "PRODUCT_OCR_UNAVAILABLE");
  }
  assert(
    response.ok,
    response.status === 422 ? 422 : 503,
    response.status === 422
      ? "PRODUCT_IMAGE_INVALID"
      : "PRODUCT_OCR_UNAVAILABLE",
  );
  const analysis = await response.json();
  assert(
    Array.isArray(analysis.variants) && analysis.variants.length <= 4,
    503,
    "PRODUCT_OCR_UNAVAILABLE",
  );
  const result = await searchText(actor, analysis.variants, organizationId);
  return { ...result, analysis };
}
