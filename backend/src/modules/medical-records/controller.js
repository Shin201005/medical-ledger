import { z } from "zod";
import { records, entries } from "./repository.js";
import * as service from "./service.js";
import { ok } from "../../utils/errors.js";
const titleQuery = z.string().trim().max(200).optional();

export const controller = {
  async list(req, res) {
    ok(res, await service.list(req.user, titleQuery.parse(req.query.q)));
  },
  async create(req, res) {
    ok(
      res,
      await service.create(
        req.user,
        req.input,
        req.file,
        req.get("idempotency-key"),
      ),
      201,
    );
  },
  async get(req, res) {
    const r = await records.findByPk(req.params.id);
    await service.access(req.user, r);
    ok(res, {
      ...service.recordView(r),
      entries:
        req.user.role === "MANAGER"
          ? []
          : await entries.findAll({ where: { recordId: r.id } }),
    });
  },
  async file(req, res) {
    const f = await service.download(req.user, req.params.id);
    res
      .set({
        "Content-Type": f.mime,
        "Content-Disposition": 'attachment; filename="medical-record"',
        "Cache-Control": "no-store",
      })
      .send(f.bytes);
  },
  async entry(req, res) {
    ok(
      res,
      await service.addEntry(
        req.user,
        req.params.id,
        req.params.kind.toUpperCase(),
        req.input.data,
      ),
      201,
    );
  },
};
