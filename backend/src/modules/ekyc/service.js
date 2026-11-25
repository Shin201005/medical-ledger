import { settleIdentity } from "./settle.js";
import { Op } from "sequelize";
import { randomUUID } from "node:crypto";
import { db } from "../../config/db.js";
import { jobs, users } from "./repository.js";
import { env } from "../../config/env.js";
import { redis, ekycQueue } from "../../services/queue.js";
import { encrypt } from "../../services/crypto.js";
import { AppError, assert } from "../../utils/errors.js";
import { audit } from "../../services/audit.js";
export async function submit(user, files) {
  assert(
    files?.card?.[0] && files?.selfie?.[0],
    422,
    "CARD_AND_SELFIE_REQUIRED",
  );
  const id = randomUUID();
  await db.transaction(async (transaction) => {
    const u = await users.findByPk(user.id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    assert(u.ekycFailures < 5, 429, "EKYC_ATTEMPTS_LOCKED");
    assert(u.ekycStatus !== "APPROVED", 409, "ALREADY_VERIFIED");
    assert(
      !(await jobs.findOne({
        where: {
          userId: u.id,
          status: { [Op.in]: ["QUEUED", "REVIEW_REQUIRED"] },
        },
        transaction,
      })),
      409,
      "EKYC_ALREADY_QUEUED",
    );
    await u.increment("ekycFailures", { transaction });
    await jobs.create(
      { id, userId: user.id, status: "QUEUED" },
      { transaction },
    );
  });
  const bytes = Buffer.from(
    JSON.stringify({
      card: files.card[0].buffer.toString("base64"),
      selfie: files.selfie[0].buffer.toString("base64"),
    }),
  );
  try {
    await redis.set(
      `ekyc:${id}`,
      encrypt(bytes, env.keys[env.keyId], id, env.keyId).toString("base64"),
      "EX",
      300,
    );
    await Promise.race([
      ekycQueue.add("verify", { id }, { jobId: id }),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error("QUEUE_TIMEOUT")), 3000),
      ),
    ]);
    await audit(user.id, "EKYC_SUBMITTED");
    return { id, status: "QUEUED" };
  } catch (e) {
    await redis.del(`ekyc:${id}`).catch(() => {});
    await settleIdentity(
      id,
      { status: "SERVICE_ERROR", result: { reason: "QUEUE_UNAVAILABLE" } },
      true,
    );
    throw new AppError(503, "QUEUE_UNAVAILABLE");
  } finally {
    bytes.fill(0);
    for (const values of Object.values(files))
      for (const f of values) f.buffer.fill(0);
  }
}
export async function list(u) {
  return jobs.findAll({
    where: u.role === "ADMIN" ? {} : { userId: u.id },
    limit: 100,
    order: [["createdAt", "DESC"]],
  });
}
export async function review(actor, id, input) {
  return db.transaction(async (transaction) => {
    const job = await jobs.findByPk(id, {
      transaction,
      lock: transaction.LOCK.UPDATE,
    });
    assert(job && job.status === "REVIEW_REQUIRED", 409, "REVIEW_NOT_READY");
    const u = await users.findByPk(job.userId, { transaction });
    await u.update(
      {
        ekycStatus: input.decision,
        ...(input.decision === "APPROVED" ? { ekycFailures: 0 } : {}),
      },
      { transaction },
    );
    await job.update(
      {
        status: input.decision,
        result: {
          ...job.result,
          reviewerId: actor.id,
          reviewReason: input.reason,
        },
      },
      { transaction },
    );
    await audit(actor.id, "EKYC_" + input.decision, null, "OK", transaction);
    return job;
  });
}
