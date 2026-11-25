import Redis from "ioredis";
import { Queue } from "bullmq";
import { env } from "../config/env.js";
export const redis = new Redis(env.redis, {
  maxRetriesPerRequest: 1,
  lazyConnect: true,
});
redis.on("error", () => console.error("REDIS_UNAVAILABLE"));
export const ekycQueue = new Queue("medical-ekyc-v1", {
  connection: redis,
  defaultJobOptions: {
    attempts: 1,
    removeOnComplete: true,
    removeOnFail: true,
  },
});
