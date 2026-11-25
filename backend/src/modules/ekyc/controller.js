import * as s from "./service.js";
import { ok } from "../../utils/errors.js";
export const controller = {
  async submit(req, res) {
    ok(res, await s.submit(req.user, req.files), 202);
  },
  async list(req, res) {
    ok(res, await s.list(req.user));
  },
  async review(req, res) {
    ok(res, await s.review(req.user, req.params.id, req.input));
  },
};
