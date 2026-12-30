import crypto from "node:crypto";
import { Op } from "sequelize";
import {
  MedicalProduct as Product,
  Organization,
  db,
} from "../../config/db.js";
import { assert, AppError } from "../../utils/errors.js";
import { audit } from "../../services/audit.js";
import { productSchema } from "./validation.js";
import { importRows } from "./transfer.js";
export function scope(actor) {
  assert(["ADMIN", "ISSUER"].includes(actor.role), 403, "ROLE_FORBIDDEN");
  if (actor.role === "ISSUER")
    assert(actor.organizationId, 403, "PRODUCT_ORGANIZATION_REQUIRED");
  return actor.role === "ADMIN" ? {} : { organizationId: actor.organizationId };
}
export function listWhere(actor, query) {
  const where = scope(actor);
  if (query.organizationId) {
    assert(
      actor.role === "ADMIN" || query.organizationId === actor.organizationId,
      403,
      "PRODUCT_SCOPE_FORBIDDEN",
    );
    where.organizationId = query.organizationId;
  }
  if (query.q) {
    const escaped = query.q.replace(/[\\%_]/g, "\\$&");
    where[Op.or] = ["code", "name", "description"].map((key) => ({
      [key]: { [Op.iLike]: `%${escaped}%` },
    }));
  }
  return where;
}
export async function list(actor, query) {
  const { count, rows } = await Product.findAndCountAll({
    where: listWhere(actor, query),
    order: [
      ["createdAt", "DESC"],
      ["id", "ASC"],
    ],
    limit: query.pageSize,
    offset: (query.page - 1) * query.pageSize,
  });
  return {
    items: rows,
    total: count,
    page: query.page,
    pageSize: query.pageSize,
  };
}
export async function get(actor, id, transaction) {
  const row = await Product.findOne({
    where: { ...scope(actor), id },
    transaction,
  });
  assert(row, 404, "PRODUCT_NOT_FOUND");
  return row;
}
async function checked(actor, data, transaction) {
  const input = productSchema.parse(data);
  scope(actor);
  assert(
    actor.role === "ADMIN" || input.organizationId === actor.organizationId,
    403,
    "PRODUCT_SCOPE_FORBIDDEN",
  );
  assert(
    await Organization.findByPk(input.organizationId, { transaction }),
    422,
    "ORGANIZATION_NOT_FOUND",
  );
  return input;
}
async function write(fn) {
  try {
    return await db.transaction(fn);
  } catch (e) {
    if (e.name === "SequelizeUniqueConstraintError")
      throw new AppError(409, "PRODUCT_CODE_EXISTS");
    throw e;
  }
}
export async function create(actor, data) {
  return write(async (transaction) => {
    const input = await checked(actor, data, transaction);
    const row = await Product.create(input, { transaction });
    await audit(actor.id, "PRODUCT_CREATED", null, "OK", transaction);
    return row;
  });
}
export async function update(actor, id, data) {
  return write(async (transaction) => {
    const row = await get(actor, id, transaction),
      input = await checked(actor, data, transaction);
    await row.update(input, { transaction });
    await audit(actor.id, "PRODUCT_UPDATED", null, "OK", transaction);
    return row;
  });
}
export async function bulk(actor, ids, action) {
  return write(async (transaction) => {
    // Mọi ID được chọn phải thuộc phạm vi được xem; không xóa hoặc sao chép một phần vượt phạm vi.
    const rows = await Product.findAll({
      where: { ...scope(actor), id: { [Op.in]: ids } },
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    assert(rows.length === ids.length, 404, "PRODUCT_NOT_FOUND");
    let result;
    if (action === "delete") {
      await Product.destroy({
        where: { ...scope(actor), id: { [Op.in]: ids } },
        transaction,
      });
      result = { count: rows.length };
    } else {
      result = [];
      for (const row of rows) {
        const { organizationId, name, quantity, unit, price, description } =
          row;
        result.push(
          await Product.create(
            {
              organizationId,
              name: (name + " (bản sao)").slice(0, 200),
              quantity,
              unit,
              price,
              description,
              code: "COPY-" + crypto.randomUUID().replaceAll("-", ""),
            },
            { transaction },
          ),
        );
      }
    }
    await audit(
      actor.id,
      action === "delete" ? "PRODUCT_DELETED" : "PRODUCT_COPIED",
      null,
      "OK",
      transaction,
    );
    return result;
  });
}
export async function importFile(actor, file, organizationId) {
  assert(file, 422, "FILE_REQUIRED");
  let rows;
  try {
    rows = importRows(file.buffer, file.originalname);
  } catch (e) {
    if (e instanceof TypeError)
      throw new AppError(422, "PRODUCT_IMPORT_INVALID");
    throw e;
  }
  return write(async (transaction) => {
    const checkedRows = [];
    for (const row of rows)
      checkedRows.push(
        await checked(
          actor,
          {
            ...row,
            organizationId:
              row.organizationId || organizationId || actor.organizationId,
          },
          transaction,
        ),
      );
    const keys = checkedRows.map((r) => r.organizationId + ":" + r.code);
    assert(new Set(keys).size === keys.length, 409, "PRODUCT_CODE_EXISTS");
    await Product.bulkCreate(checkedRows, { transaction, validate: true });
    await audit(actor.id, "PRODUCT_IMPORTED", null, "OK", transaction);
    return { count: checkedRows.length };
  });
}
export async function exportRows(actor, query) {
  const rows = await Product.findAll({
    where: listWhere(actor, query),
    order: [["code", "ASC"]],
    limit: 10001,
  });
  assert(rows.length <= 10000, 422, "PRODUCT_EXPORT_LIMIT");
  await audit(actor.id, "PRODUCT_EXPORTED");
  return rows.map((r) => ({
    organizationId: r.organizationId,
    code: r.code,
    name: r.name,
    quantity: r.quantity,
    unit: r.unit,
    price: r.price,
    description: r.description,
  }));
}
