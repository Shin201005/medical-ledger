import { list } from "./service.js";
import { ok } from "../../utils/errors.js";
import { idSchema } from "../consent/validation.js";
export async function listPrescriptions(req, res) {
  ok(res, await list(req.user, idSchema.parse(req.params.recordId)));
}
