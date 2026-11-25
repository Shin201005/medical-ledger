import { z } from "zod";
export const verifySchema = z.object({
  id: z.string().uuid(),
  hash: z
    .string()
    .regex(/^0x[0-9a-f]{64}$/i)
    .optional(),
});
