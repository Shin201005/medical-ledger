import { Audit, Record } from "../../config/db.js";
import { Op } from "sequelize";
export async function list(u) {
  let where = {};
  if (u.role === "MANAGER") {
    const records = await Record.findAll({
      where: { organizationId: u.organizationId },
      attributes: ["id"],
    });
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
