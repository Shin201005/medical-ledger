import { AppError, assert } from "../../utils/errors.js";
export const columns = [
  "code",
  "name",
  "quantity",
  "unit",
  "price",
  "description",
];
// Phân tích trường có dấu ngoặc kép theo kiểu RFC4180, gồm dấu phẩy, xuống dòng và dấu ngoặc kép thoát.
export function parseCsv(text) {
  const rows = [];
  let row = [],
    field = "",
    quoted = false,
    closed = false;
  text = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += c;
      continue;
    }
    if (c === '"') {
      assert(!field && !closed, 422, "PRODUCT_IMPORT_INVALID");
      quoted = true;
    } else if (c === "," || c === "\n" || c === "\r") {
      row.push(field);
      field = "";
      closed = false;
      if (c !== ",") {
        if (c === "\r" && text[i + 1] === "\n") i++;
        rows.push(row);
        row = [];
      }
    } else {
      assert(!closed, 422, "PRODUCT_IMPORT_INVALID");
      field += c;
    }
  }
  assert(!quoted, 422, "PRODUCT_IMPORT_INVALID");
  if (field || row.length || closed) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v !== ""));
}
// Thêm tiền tố cho ô giống công thức để file CSV xuất ra không thực thi công thức bảng tính.
function csvCell(value) {
  let s = String(value ?? "");
  if (/^[\s]*[=+\-@\t\r]/.test(s)) s = "'" + s;
  return '"' + s.replaceAll('"', '""') + '"';
}
export function exportCsv(rows) {
  return (
    "\uFEFF" +
    ["organizationId", ...columns].map(csvCell).join(",") +
    "\r\n" +
    rows
      .map((r) =>
        ["organizationId", ...columns].map((k) => csvCell(r[k])).join(","),
      )
      .join("\r\n")
  );
}
export function importRows(buffer, filename) {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  let rows;
  try {
    if (filename.toLowerCase().endsWith(".json")) {
      rows = JSON.parse(text.replace(/^\uFEFF/, ""));
      assert(Array.isArray(rows), 422, "PRODUCT_IMPORT_INVALID");
    } else {
      assert(
        filename.toLowerCase().endsWith(".csv"),
        422,
        "PRODUCT_IMPORT_FORMAT",
      );
      const [header, ...body] = parseCsv(text);
      assert(header, 422, "PRODUCT_IMPORT_INVALID");
      assert(
        new Set(header).size === header.length &&
          columns.every((k) => header.includes(k)) &&
          header.every((k) => [...columns, "organizationId"].includes(k)),
        422,
        "PRODUCT_IMPORT_INVALID",
      );
      rows = body.map((values) => {
        assert(values.length === header.length, 422, "PRODUCT_IMPORT_INVALID");
        return Object.fromEntries(header.map((k, i) => [k, values[i]]));
      });
    }
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(422, "PRODUCT_IMPORT_INVALID");
  }
  assert(rows.length > 0 && rows.length <= 100, 422, "PRODUCT_IMPORT_LIMIT");
  return rows.map((r) => {
    assert(
      r && typeof r === "object" && !Array.isArray(r),
      422,
      "PRODUCT_IMPORT_INVALID",
    );
    // Không cho phép nhập ID, mốc thời gian và các trường đặc quyền.
    assert(
      Object.keys(r).every((k) => [...columns, "organizationId"].includes(k)),
      422,
      "PRODUCT_IMPORT_INVALID",
    );
    const quantity =
      typeof r.quantity === "string" && /^\d+$/.test(r.quantity)
        ? Number(r.quantity)
        : r.quantity;
    return { ...r, quantity };
  });
}
