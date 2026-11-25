import { z } from "zod";
export const reviewSchema = z
  .object({
    decision: z.enum(["APPROVED", "REJECTED"]),
    reason: z.string().min(10).max(1000),
  })
  .strict();
