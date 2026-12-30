import { settleIdentity } from "../modules/ekyc/settle.js";
import { decideIdentity } from "../modules/ekyc/decision.js";
import { Worker } from "bullmq";
import { Op } from "sequelize";
import { redis } from "../services/queue.js";
import { env } from "../config/env.js";
import { EkycJob, User, Profile } from "../config/db.js";
import { decrypt, digest } from "../services/crypto.js";
import { initAudit, flushAudit } from "../services/audit.js";
const workerRedis = redis.duplicate({ maxRetriesPerRequest: null });
const worker = new Worker(
  "medical-ekyc-v1",
  async (job) => {
    const id = job.data.id,
      row = await EkycJob.findByPk(id);
    if (!row || row.status !== "QUEUED") return;
    let payload, buffer;
    try {
      const encoded = await redis.get(`ekyc:${id}`);
      if (!encoded) throw new Error("IMAGES_EXPIRED");
      buffer = Buffer.from(encoded, "base64");
      payload = JSON.parse(
        decrypt(buffer, env.keys, id, digest(buffer)).toString(),
      );
      const form = new FormData();
      form.append(
        "card",
        new Blob([Buffer.from(payload.card, "base64")]),
        "card.jpg",
      );
      if (payload.selfie) {
        form.append(
          "selfie",
          new Blob([Buffer.from(payload.selfie, "base64")]),
          "selfie.jpg",
        );
      }
      const result = await fetch(`${env.ai}/api/medical-ekyc/verify`, {
        method: "POST",
        headers: { "x-service-token": env.aiToken },
        body: form,
        signal: AbortSignal.timeout(120000),
      });
      if ([413, 422].includes(result.status)) {
        await settleIdentity(id, {
          status: "REJECTED",
          result: { reason: "INVALID_INPUT_IMAGE" },
        });
        return;
      }
      if (!result.ok) throw new Error("AI_SERVICE_ERROR");
      const output = await result.json();
      const profile =
        (await Profile.findOne({
          where: { userId: row.userId, kind: "PATIENT" },
        })) ||
        (await Profile.findOne({
          where: { userId: row.userId, kind: "DOCTOR" },
        }));
      const user = await User.findByPk(row.userId);
      const decision = decideIdentity(
        output,
        profile?.data,
        user,
        process.env.EKYC_AUTO_APPROVE === "true",
      );
      await settleIdentity(id, decision);
    } catch (e) {
      await settleIdentity(
        id,
        {
          status: "SERVICE_ERROR",
          result: { reason: "PROCESSING_UNAVAILABLE_OR_EXPIRED" },
        },
        true,
      );
    } finally {
      await redis.del(`ekyc:${id}`);
      buffer?.fill(0);
      payload = null;
    }
  },
  { connection: workerRedis, concurrency: 1 },
);
worker.on("error", () => console.error("EKYC_WORKER_UNAVAILABLE"));
let flushing = false;
const timer = setInterval(async () => {
  if (flushing) return;
  flushing = true;
  try {
    // Khôi phục tác vụ bị kẹt trước khi đưa vào hàng đợi; ảnh trong Redis tự hết hạn.
    const stale = await EkycJob.findAll({
      where: {
        status: "QUEUED",
        createdAt: { [Op.lt]: new Date(Date.now() - 10 * 60000) },
      },
    });
    for (const r of stale) {
      await settleIdentity(
        r.id,
        {
          status: "SERVICE_ERROR",
          result: { reason: "QUEUE_TIMEOUT" },
        },
        true,
      );
      await redis.del(`ekyc:${r.id}`);
    }
    await initAudit();
    await flushAudit();
  } catch {
    console.error("AUDIT_DELIVERY_RETRY");
  } finally {
    flushing = false;
  }
}, 10000);
process.on("SIGTERM", async () => {
  clearInterval(timer);
  await worker.close();
  await workerRedis.quit();
  await redis.quit();
  process.exit(0);
});
