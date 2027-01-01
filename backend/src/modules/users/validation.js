import { z } from "zod";
import { passwordSchema } from "../auth/validation.js";
const wallet = z
  .string()
  .regex(/^0x[0-9a-fA-F]{40}$/)
  .transform((s) => s.toLowerCase());
export const createUserSchema = z
  .object({
    id: z.string().uuid().optional(),
    email: z
      .string()
      .trim()
      .email()
      .transform((s) => s.toLowerCase()),
    name: z.string().trim().min(1).max(150),
    password: passwordSchema,
    role: z.enum(["ADMIN", "ISSUER", "HOLDER", "MANAGER"]),
    wallet: wallet.optional(),
    organizationId: z.string().uuid().optional(),
    profile: z.enum(["PATIENT", "DOCTOR"]).optional(),
    birthDate: z.iso.date().optional(),
    insuranceId: z
      .string()
      .regex(/^(\d{10}|\d{12}|[A-Z]{2}\d{13})$/)
      .optional(),
  })
  .strict()
  .superRefine((v, c) => {
    if ((v.insuranceId || v.birthDate) && !v.profile)
      c.addIssue({
        code: "custom",
        path: ["profile"],
        message: "PROFILE_REQUIRED",
      });
    if (["ISSUER", "MANAGER"].includes(v.role) && !v.organizationId)
      c.addIssue({
        code: "custom",
        path: ["organizationId"],
        message: "ORGANIZATION_REQUIRED",
      });
  });
export const patchUserSchema = z
  .object({
    name: z.string().trim().min(1).max(150).optional(),
    email: z
      .string()
      .trim()
      .email()
      .transform((s) => s.toLowerCase())
      .optional(),
    insuranceId: z
      .string()
      .regex(/^(\d{10}|\d{12}|[A-Z]{2}\d{13})$/)
      .optional(),
    birthDate: z.iso.date().optional(),
    active: z.boolean().optional(),
    role: z.enum(["ADMIN", "ISSUER", "HOLDER", "MANAGER"]).optional(),
    organizationId: z.string().uuid().nullable().optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0);
export const organizationSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    code: z.string().regex(/^[A-Z0-9_-]{2,40}$/),
  })
  .strict();

export const adminResetPasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1).max(128),
  })
  .strict()
  .refine((v) => v.newPassword === v.confirmPassword, {
    path: ["confirmPassword"],
    message: "PASSWORD_CONFIRM_MISMATCH",
  });

export const selfProfileSchema = z
  .object({
    name: z.string().trim().min(1).max(150).optional(),
    email: z
      .string()
      .trim()
      .email()
      .transform((s) => s.toLowerCase())
      .optional(),
    insuranceId: z
      .string()
      .regex(/^(\d{10}|\d{12}|[A-Z]{2}\d{13})$/)
      .optional(),
    birthDate: z.iso.date().optional(),
    currentPassword: z.string().min(1).max(128),
  })
  .strict()
  .refine(
    (v) =>
      v.name !== undefined ||
      v.email !== undefined ||
      v.insuranceId !== undefined ||
      v.birthDate !== undefined,
  );
