import { z } from "zod";
// Không cho sửa trường định danh eKYC (insuranceId/birthDate) qua endpoint này; phải đi qua PATCH /users/:id.
const protectedIdentityKeys = new Set(["insuranceId", "birthDate"]);
export const profileSchema = z
  .object({
    userId: z.string().uuid(),
    data: z
      .record(z.string(), z.string().max(2000))
      .refine((v) => Object.keys(v).length <= 20)
      .refine((v) => !Object.keys(v).some((k) => protectedIdentityKeys.has(k))),
  })
  .strict();
