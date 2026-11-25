import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { verifyMessage } from "ethers";
import { Op } from "sequelize";
import { z } from "zod";
import {
  User,
  WalletChallenge,
  Record,
  Operation,
  Consent,
  Session,
  db,
} from "../../config/db.js";
import { env } from "../../config/env.js";
import { registry, address, chainHealth } from "../../services/blockchain.js";
import { assertSafeWallet } from "../../services/network.js";
import { audit } from "../../services/audit.js";
import { assert } from "../../utils/errors.js";
export const challengeSchema = z
  .object({
    wallet: z
      .string()
      .regex(/^0x[0-9a-fA-F]{40}$/)
      .transform((v) => v.toLowerCase()),
  })
  .strict();
export const linkSchema = z
  .object({
    id: z.string().uuid(),
    signature: z.string().regex(/^0x[0-9a-fA-F]{130}$/),
    currentPassword: z.string().min(1).max(128),
  })
  .strict();
async function permitted(user, wallet, transaction) {
  assertSafeWallet(wallet);
  assert(
    !(await User.findOne({
      where: { wallet, id: { [Op.ne]: user.id } },
      transaction,
    })),
    409,
    "WALLET_EXISTS",
  );
  if (user.role === "ADMIN")
    assert(
      (await registry().sysAdmin()).toLowerCase() === wallet,
      422,
      "ADMIN_WALLET_MISMATCH",
    );
  assert(
    !(await Record.count({
      where: {
        [Op.or]: [{ ownerId: user.id }, { issuerId: user.id }],
        [Op.and]: [
          {
            [Op.or]: [
              { "metadata.chainId": env.chainId },
              { "metadata.intendedChainId": env.chainId },
            ],
          },
        ],
      },
      transaction,
    })),
    409,
    "WALLET_IN_USE",
  );
  assert(
    !(await Operation.count({
      where: {
        actorId: user.id,
        chainId: env.chainId,
        status: { [Op.in]: ["PREPARED", "SIGNING_FAILED"] },
      },
      transaction,
    })),
    409,
    "WALLET_IN_USE",
  );
  const grants = await Consent.findAll({
    where: { granteeId: user.id, expiresAt: { [Op.gt]: new Date() } },
    transaction,
  });
  if (grants.length)
    assert(
      !(await Record.count({
        where: {
          id: { [Op.in]: grants.map((g) => g.recordId) },
          "metadata.chainId": env.chainId,
        },
        transaction,
      })),
      409,
      "WALLET_IN_USE",
    );
  if (user.wallet && user.wallet !== wallet) {
    if (user.role === "ISSUER")
      assert(
        !(await registry().isHospitalIssuer(user.wallet)),
        409,
        "REVOKE_CHAIN_WHITELIST_FIRST",
      );
    if (user.role === "MANAGER")
      assert(
        !(await registry().isHealthInspector(user.wallet)),
        409,
        "REVOKE_CHAIN_WHITELIST_FIRST",
      );
  }
}
export async function walletChallenge(user, session, wallet) {
  await chainHealth();
  await permitted(user, wallet);
  const id = crypto.randomUUID(),
    expiresAt = new Date(Date.now() + 5 * 60000);
  const message = [
    "Medical Ledger: link testnet wallet",
    `Origin: ${env.origin}`,
    `User: ${user.id}`,
    `Session: ${session.id}`,
    `Wallet: ${wallet}`,
    `Chain ID: ${env.chainId}`,
    `Contract: ${address()}`,
    `Nonce: ${id}`,
    `Expires: ${expiresAt.toISOString()}`,
  ].join("\n");
  await WalletChallenge.destroy({
    where: { expiresAt: { [Op.lt]: new Date() } },
  });
  await WalletChallenge.create({
    id,
    userId: user.id,
    sessionId: session.id,
    wallet,
    message,
    expiresAt,
  });
  return { id, message, chainId: env.chainId, wallet, expiresAt };
}
export async function linkWallet(actor, session, input) {
  await chainHealth();
  return db.transaction(async (transaction) => {
    const c = await WalletChallenge.findByPk(input.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    assert(
      c &&
        !c.usedAt &&
        c.expiresAt > new Date() &&
        c.userId === actor.id &&
        c.sessionId === session.id,
      422,
      "WALLET_CHALLENGE_INVALID",
    );
    // Bind challenge to current configured network/contract, including same-chain deployment changes.
    assert(
      c.message.includes(`Chain ID: ${env.chainId}\nContract: ${address()}\n`),
      422,
      "WALLET_CHALLENGE_INVALID",
    );
    let recovered;
    try {
      recovered = verifyMessage(c.message, input.signature).toLowerCase();
    } catch {
      assert(false, 422, "WALLET_SIGNATURE_INVALID");
    }
    assert(recovered === c.wallet, 422, "WALLET_SIGNATURE_INVALID");
    const user = await User.findByPk(actor.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    assert(user?.active, 403, "ACCOUNT_DISABLED");
    assert(
      await bcrypt.compare(input.currentPassword, user.passwordHash),
      422,
      "CURRENT_PASSWORD_INCORRECT",
    );
    await permitted(user, c.wallet, transaction);
    await user.update({ wallet: c.wallet }, { transaction });
    // Consume this nonce and revoke sessions. Other challenges are bound to revoked sessions.
    await c.update({ usedAt: new Date() }, { transaction });
    await Session.destroy({ where: { userId: user.id }, transaction });
    await audit(user.id, "WALLET_LINKED", null, "OK", transaction);
    return { linked: true, loginRequired: true, wallet: user.wallet };
  });
}
