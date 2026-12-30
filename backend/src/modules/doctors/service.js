import { profiles, users } from "./repository.js";
import { assert } from "../../utils/errors.js";
import { audit } from "../../services/audit.js";
const kind = "DOCTOR";
export async function list(actor) {
  const rows = await profiles.findAll({
    where: actor.role === "ADMIN" ? { kind } : { kind, userId: actor.id },
    limit: 200,
  });
  return rows;
}
export async function save(actor, input) {
  const target = await users.findByPk(input.userId);
  assert(target, 404, "USER_NOT_FOUND");
  assert(["HOLDER", "ISSUER"].includes(target.role), 422, "DOCTOR_REQUIRED");
  const [p] = await profiles.findOrCreate({
    where: { userId: input.userId, kind },
    defaults: { data: input.data },
  });
  await p.update({ data: { ...p.data, ...input.data } });
  await audit(actor.id, "PROFILE_UPDATED");
  return p;
}
