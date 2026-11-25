import { clean } from "./service.js";
import { ok } from "../../utils/errors.js";
export async function cleanCsv(req, res) {
  ok(res, await clean(req.file));
}
