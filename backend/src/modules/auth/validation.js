import { z } from "zod";
export const loginSchema = z
  .object({
    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((s) => s.toLowerCase()),
    password: z.string().min(1).max(128),
  })
  .strict();

export const passwordSchema = z
  .string()
  .min(12, "PASSWORD_POLICY")
  .max(72, "PASSWORD_POLICY")
  .refine((value) => Buffer.byteLength(value, "utf8") <= 72, "PASSWORD_POLICY");
export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1).max(72),
  })
  .strict()
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "PASSWORD_CONFIRM_MISMATCH",
    path: ["confirmPassword"],
  });
