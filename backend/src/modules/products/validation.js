import { z } from "zod";
export const productSchema = z
  .object({
    organizationId: z.string().uuid(),
    code: z
      .string()
      .trim()
      .min(1)
      .max(64)
      .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*$/)
      .transform((s) => s.toUpperCase()),
    name: z.string().trim().min(1).max(200),
    quantity: z.number().int().min(0).max(2147483647),
    unit: z.string().trim().min(1).max(40),
    price: z
      .union([z.number(), z.string()])
      .transform(String)
      .refine(
        (s) => /^(0|[1-9]\d{0,12})(\.\d{1,2})?$/.test(s),
        "PRODUCT_PRICE_INVALID",
      ),
    description: z.string().trim().max(5000).default(""),
  })
  .strict();
export const idsSchema = z
  .object({
    ids: z
      .array(z.string().uuid())
      .min(1)
      .max(100)
      .refine((ids) => new Set(ids).size === ids.length),
  })
  .strict();
export const uuid = z.string().uuid();
export const querySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce
    .number()
    .refine((n) => [10, 15].includes(n))
    .default(10),
  q: z.string().trim().max(100).default(""),
  organizationId: z.string().uuid().optional(),
});
