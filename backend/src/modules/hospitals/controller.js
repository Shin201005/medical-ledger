import * as s from "./service.js";
import { ok } from "../../utils/errors.js";
export const controller = {
  async list(req, res) {
    ok(res, await s.list());
  },
  async create(req, res) {
    ok(res, await s.create(req.user, req.input), 201);
  },
};
