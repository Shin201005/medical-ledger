import { list } from "./service.js";
import { idSchema } from "./validation.js";
import { ok } from "../../utils/errors.js";
export async function listConsent(req, res) {
  ok(res, await list(req.user, idSchema.parse(req.params.id)));
}
