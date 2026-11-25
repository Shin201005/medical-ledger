import { profiles, users } from "./repository.js";
import { assert } from "../../utils/errors.js";
import { audit } from "../../services/audit.js";
const kind = "PATIENT";
export async function list(actor) {
  const rows = await profiles.findAll({
    where: actor.role === "ADMIN" ? { kind } : { kind, userId: actor.id },
    limit: 200,
  });
  return rows;
}
export async function save(actor, input) {
  assert(await users.findByPk(input.userId), 404, "USER_NOT_FOUND");
  const [p] = await profiles.findOrCreate({
    where: { userId: input.userId, kind },
    defaults: { data: input.data },
  });
  await p.update({ data: { ...p.data, ...input.data } });
  await audit(actor.id, "PROFILE_UPDATED");
  return p;
}
