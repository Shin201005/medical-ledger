import { Audit, Record } from "../../config/db.js";
import { Op } from "sequelize";
import { assert } from "../../utils/errors.js";
export async function list(u) {
  // Đóng mặc định: chỉ ADMIN hoặc MANAGER đúng phạm vi cơ sở mới được truy vấn nhật ký.
  assert(["ADMIN", "MANAGER"].includes(u?.role), 403, "ROLE_FORBIDDEN");
  let where = {};
  if (u.role === "MANAGER") {
    if (!u.organizationId) return [];
    const records = await Record.findAll({
      where: { organizationId: u.organizationId },
      attributes: ["id"],
    });
    if (!records.length) return [];
    where = { recordId: { [Op.in]: records.map((r) => r.id) } };
  }
  return Audit.findAll({
    where,
    limit: 200,
    order: [["createdAt", "DESC"]],
    attributes: [
      "id",
      "actorId",
      "recordId",
      "action",
      "outcome",
      "createdAt",
      "deliveredAt",
      "context",
    ],
  });
}
