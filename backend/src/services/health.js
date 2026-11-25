import { db, Audit } from "../config/db.js";
import { redis } from "./queue.js";
import { ipfs } from "./ipfs.js";
import { cass } from "./audit.js";
import { chainHealth } from "./blockchain.js";
import { env } from "../config/env.js";
export async function health() {
  const checks = {
    postgres: () => db.authenticate(),
    redis: () => redis.ping(),
    cassandra: () => cass.execute("SELECT now() FROM system.local"),
    ipfs: () => ipfs.health(),
    blockchain: chainHealth,
    ai: async () => {
      const r = await fetch(`${env.ai}/health`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!r.ok || (await r.json()).inferenceReady !== true)
        throw new Error("AI_MODELS_NOT_READY");
    },
  };
  const entries = await Promise.all(
    Object.entries(checks).map(async ([k, fn]) => {
      try {
        await fn();
        return [k, "UP"];
      } catch {
        return [k, "DOWN"];
      }
    }),
  );
  return {
    services: Object.fromEntries(entries),
    auditPending: await Audit.count({ where: { deliveredAt: null } }),
  };
}
