import { entries, records } from "../medical-records/repository.js";
import { assert } from "../../utils/errors.js";
import { access } from "../medical-records/service.js";
export async function list(user, id) {
  // Chặn MANAGER trước khi gọi access() để không ghi log truy cập OK cho dữ liệu lâm sàng.
  assert(user.role !== "MANAGER", 403, "CLINICAL_DATA_FORBIDDEN");
  const record = await records.findByPk(id);
  await access(user, record, true);
  return entries.findAll({ where: { recordId: id, kind: "PRESCRIPTION" } });
}
