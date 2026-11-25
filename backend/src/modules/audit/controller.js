import { list } from "./service.js";
import { ok } from "../../utils/errors.js";
export async function listAudit(req, res) {
  ok(res, await list(req.user));
}
