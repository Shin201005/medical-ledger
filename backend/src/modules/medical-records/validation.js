import { z } from "zod";
export const recordSchema = z
  .object({
    ownerId: z.string().uuid(),
    recordType: z.enum(["MEDICAL", "LICENSE"]).optional(),
    insuranceId: z
      .string()
      .regex(/^(\d{10}|\d{12}|[A-Z]{2}\d{13})$/)
      .optional(),
    title: z.string().trim().min(1).max(200),
    icd10: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]\d{2}(\.\d{1,4})?$/)
      .optional(),
  })
  .strict()
  .superRefine((v, ctx) => {
    if ((v.recordType || "MEDICAL") === "MEDICAL" && !v.icd10)
      ctx.addIssue({
        code: "custom",
        message: "ICD10_REQUIRED",
        path: ["icd10"],
      });
  });
export const entrySchema = z
  .object({
    data: z
      .object({
        items: z
          .array(
            z.object({
              name: z.string().min(1).max(200),
              value: z.string().min(1).max(500),
            }),
          )
          .min(1)
          .max(100),
        note: z.string().max(2000).optional(),
      })
      .strict(),
  })
  .strict();
