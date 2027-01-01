import * as s from "./service.js";
import { ok } from "../../utils/errors.js";
export const controller = {
  async list(req, res) {
    ok(res, await s.list(req.user));
  },
  async detail(req, res) {
    ok(res, await s.detail(req.user, req.params.id));
  },
  async create(req, res) {
    ok(res, await s.create(req.user, req.input), 201);
  },
  async patch(req, res) {
    ok(res, await s.patch(req.user, req.params.id, req.input));
  },
  async resetPassword(req, res) {
    ok(
      res,
      await s.resetPasswordByAdmin(req.user, req.params.id, req.input),
    );
  },
};
