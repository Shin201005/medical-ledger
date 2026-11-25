import { verifySchema } from "./validation.js";
import { verify } from "./service.js";
import { ok } from "../../utils/errors.js";
export async function check(req, res) {
  const p = verifySchema.parse({ id: req.params.id, hash: req.query.hash });
  ok(res, await verify(p.id, p.hash));
}
