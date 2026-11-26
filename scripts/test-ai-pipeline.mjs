import assert from "node:assert/strict";
import { Worker } from "bullmq";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { redis, ekycQueue } from "../backend/src/services/queue.js";
import { EkycJob, User, db } from "../backend/src/config/db.js";
import { submit } from "../backend/src/modules/ekyc/service.js";
const user = await User.create({
  email: crypto.randomUUID() + "@synthetic.invalid",
  name: "Synthetic queue test",
  passwordHash: "NOT_A_LOGIN_ACCOUNT",
  role: "HOLDER",
  active: false,
});
let worker;
async function runCase(mode) {
  const job = await submit(user, {
    card: [{ buffer: Buffer.from("invalid-image") }],
    selfie: [{ buffer: Buffer.from("invalid-image") }],
  });
  worker = spawn(process.execPath, ["backend/src/jobs/worker.js"], {
    stdio: ["ignore", "ignore", "ignore"],
    env: {
      ...process.env,
      ...(mode === "outage" ? { AI_URL: "http://127.0.0.1:1" } : {}),
      ...(mode === "badToken"
        ? { AI_SERVICE_TOKEN: "deliberately-wrong-test-token" }
        : {}),
    },
  });
  let row;
  for (let n = 0; n < 80; n++) {
    row = await EkycJob.findByPk(job.id);
    if (row.status !== "QUEUED") break;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.equal(row.status, mode === "invalid" ? "REJECTED" : "SERVICE_ERROR");
  assert.equal(await redis.get("ekyc:" + job.id), null);
  await user.reload();
  assert.equal(user.ekycFailures, 1);
  const ended = new Promise((resolve) => worker.once("exit", resolve));
  worker.kill("SIGTERM");
  await ended;
  worker = null;
}
try {
  await runCase("invalid");
  await runCase("outage");
  await runCase("badToken");
  console.log(
    "PASS Redis -> worker -> FastAPI: invalid image consumes one attempt; service outage and AI auth failure refund attempt; both delete temporary images.",
  );
} finally {
  worker?.kill("SIGTERM");
  await ekycQueue.close();
  await redis.quit();
  await db.close();
}
