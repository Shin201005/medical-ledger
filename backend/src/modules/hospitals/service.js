import { organizations } from "./repository.js";
import { audit } from "../../services/audit.js";
export const list = () => organizations.findAll({ limit: 200 });
export async function create(user, input) {
  const org = await organizations.create(input);
  await audit(user.id, "ORGANIZATION_CREATED");
  return org;
}
