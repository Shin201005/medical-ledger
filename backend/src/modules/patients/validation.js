import { z } from "zod";
export const profileSchema = z
  .object({
    userId: z.string().uuid(),
    data: z
      .record(z.string(), z.string().max(2000))
      .refine((v) => Object.keys(v).length <= 20),
  })
  .strict();
