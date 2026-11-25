import { entries, records } from "../medical-records/repository.js";
import { assert } from "../../utils/errors.js";
import { access } from "../medical-records/service.js";
export async function list(user, id) {
  const record = await records.findByPk(id);
  await access(user, record);
  assert(user.role !== "MANAGER", 403, "CLINICAL_DATA_FORBIDDEN");
  return entries.findAll({ where: { recordId: id, kind: "PRESCRIPTION" } });
}
