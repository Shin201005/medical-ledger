import { z } from "zod";
export const operationSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("ISSUE"), recordId: z.string().uuid() }),
  z.object({
    kind: z.literal("GRANT"),
    recordId: z.string().uuid(),
    granteeId: z.string().uuid(),
    duration: z.number().int().min(60).max(2592000),
  }),
  z.object({
    kind: z.literal("REVOKE"),
    recordId: z.string().uuid(),
    granteeId: z.string().uuid(),
  }),
  z.object({
    kind: z.literal("INVALIDATE"),
    recordId: z.string().uuid(),
    reason: z.string().min(10).max(2000),
  }),
  z.object({ kind: z.literal("SCOPE"), userId: z.string().uuid() }),
  z.object({
    kind: z.literal("WHITELIST"),
    userId: z.string().uuid(),
    enabled: z.boolean(),
  }),
]);
export const confirmSchema = z
  .object({ txHash: z.string().regex(/^0x[a-fA-F0-9]{64}$/) })
  .strict();
