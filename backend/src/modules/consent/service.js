import { consents, records } from "./repository.js";
import { assert } from "../../utils/errors.js";
import { assertRecordNetwork } from "../../services/network.js";
export async function list(user, id) {
  const r = await records.findByPk(id);
  assert(r?.ownerId === user.id, 403, "OWNER_ONLY");
  assertRecordNetwork(r);
  return consents.findAll({
    where: { recordId: id },
    limit: 200,
    order: [["updatedAt", "DESC"]],
  });
}
