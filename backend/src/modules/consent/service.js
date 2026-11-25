import { consents, records } from "./repository.js";
import { assert } from "../../utils/errors.js";
export async function list(user, id) {
  const r = await records.findByPk(id);
  assert(r?.ownerId === user.id, 403, "OWNER_ONLY");
  return consents.findAll({
    where: { recordId: id },
    order: [["updatedAt", "DESC"]],
  });
}
