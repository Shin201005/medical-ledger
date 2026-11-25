import * as s from "./service.js";
import { operations } from "./repository.js";
import { address, abi } from "../../services/blockchain.js";
import { env } from "../../config/env.js";
import { ok } from "../../utils/errors.js";
export const controller = {
  config(req, res) {
    ok(res, {
      address: address(),
      chainId: env.chainId,
      network: env.chainId === 11155111 ? "Sepolia" : "Local test",
      explorer:
        env.chainId === 11155111 ? "https://sepolia.etherscan.io" : null,
      version: 4,
      abi,
    });
  },
  async list(req, res) {
    ok(
      res,
      (
        await operations.findAll({
          where: { actorId: req.user.id },
          limit: 100,
          order: [["createdAt", "DESC"]],
        })
      ).map(s.operationView),
    );
  },
  async prepare(req, res) {
    ok(res, await s.prepare(req.user, req.input), 201);
  },
  async confirm(req, res) {
    ok(res, await s.confirm(req.user, req.params.id, req.input.txHash));
  },
  async fail(req, res) {
    ok(res, await s.fail(req.user, req.params.id));
  },
};
