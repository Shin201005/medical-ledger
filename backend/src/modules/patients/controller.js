import * as s from "./service.js";
import { ok } from "../../utils/errors.js";
export const controller = {
  async list(req, res) {
    ok(res, await s.list(req.user));
  },
  async save(req, res) {
    ok(res, await s.save(req.user, req.input));
  },
};
