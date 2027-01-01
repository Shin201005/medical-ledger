import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { safeEqual } from "../src/middlewares/security.js";
import { recordSchema } from "../src/modules/medical-records/validation.js";
import {
  createUserSchema,
  selfProfileSchema,
  adminResetPasswordSchema,
} from "../src/modules/users/validation.js";
import { resetPasswordByAdmin } from "../src/modules/users/service.js";
import { operationSchema } from "../src/modules/blockchain/validation.js";
import { profileSchema as patientProfileSchema } from "../src/modules/patients/validation.js";
import { profileSchema as doctorProfileSchema } from "../src/modules/doctors/validation.js";
import { list as listAudit } from "../src/modules/audit/service.js";
import { list as listPrescriptions } from "../src/modules/prescriptions/service.js";
test("CSRF compares bytes safely, rejects missing and multi-byte mismatches", () => {
  assert.equal(safeEqual("abc", "abc"), true);
  assert.equal(safeEqual(undefined, ""), false);
  assert.equal(safeEqual("é", "a"), false);
});
test("validation rejects mass assignment, bad ICD10, short passwords and excessive consent", () => {
  const body = {
    ownerId: crypto.randomUUID(),
    title: "Synthetic",
    icd10: "j00",
  };
  assert.equal(recordSchema.parse(body).icd10, "J00");
  assert.equal(
    recordSchema.safeParse({ ...body, status: "ISSUED" }).success,
    false,
  );
  assert.equal(
    recordSchema.safeParse({ ...body, icd10: "not-a-code" }).success,
    false,
  );
  assert.equal(
    createUserSchema.safeParse({
      email: "demo@test.invalid",
      name: "Demo",
      password: "short",
      role: "ADMIN",
    }).success,
    false,
  );
  assert.equal(
    operationSchema.safeParse({
      kind: "GRANT",
      recordId: crypto.randomUUID(),
      granteeId: crypto.randomUUID(),
      duration: 2592001,
    }).success,
    false,
  );
});

test("RBAC/ABAC hardening blocks profile eKYC bypass, fail-open audit and manager prescription access", async () => {
  const userId = crypto.randomUUID();
  for (const schema of [patientProfileSchema, doctorProfileSchema]) {
    assert.equal(
      schema.safeParse({ userId, data: { specialty: "Nội khoa" } }).success,
      true,
    );
    assert.equal(
      schema.safeParse({ userId, data: { insuranceId: "0000000001" } }).success,
      false,
    );
    assert.equal(
      schema.safeParse({ userId, data: { birthDate: "2000-01-01" } }).success,
      false,
    );
  }
  await assert.rejects(
    () => listAudit({ id: userId, role: "HOLDER", organizationId: null }),
    { status: 403, code: "ROLE_FORBIDDEN" },
  );
  assert.deepEqual(
    await listAudit({ id: userId, role: "MANAGER", organizationId: null }),
    [],
  );
  await assert.rejects(
    () =>
      listPrescriptions(
        { id: userId, role: "MANAGER", organizationId: crypto.randomUUID() },
        crypto.randomUUID(),
      ),
    { status: 403, code: "CLINICAL_DATA_FORBIDDEN" },
  );
});

test("self profile allows insuranceId/birthDate while blocking privileged fields, and admin reset validates strictly", async () => {
  const userId = crypto.randomUUID();
  // Tự cập nhật hồ sơ cho phép mã BHYT/CCCD và ngày sinh nhưng vẫn chặn trường đặc quyền.
  assert.equal(
    selfProfileSchema.safeParse({
      insuranceId: "DN4010123456789",
      birthDate: "2001-05-20",
      currentPassword: "Current-password-123!",
    }).success,
    true,
  );
  assert.equal(
    selfProfileSchema.safeParse({
      insuranceId: "sai-dinh-dang",
      currentPassword: "Current-password-123!",
    }).success,
    false,
  );
  assert.equal(
    selfProfileSchema.safeParse({
      role: "ADMIN",
      currentPassword: "Current-password-123!",
    }).success,
    false,
  );

  // Schema cấp lại mật khẩu của ADMIN kiểm tra độ dài, khớp xác nhận và cấm dư trường.
  assert.equal(
    adminResetPasswordSchema.safeParse({
      currentPassword: "Admin-password-123!",
      newPassword: "New-Password-12345!",
      confirmPassword: "New-Password-12345!",
    }).success,
    true,
  );
  assert.equal(
    adminResetPasswordSchema.safeParse({
      currentPassword: "Admin-password-123!",
      newPassword: "New-Password-12345!",
      confirmPassword: "Khac-Password-12345!",
    }).success,
    false,
  );
  assert.equal(
    adminResetPasswordSchema.safeParse({
      currentPassword: "Admin-password-123!",
      newPassword: "short",
      confirmPassword: "short",
    }).success,
    false,
  );
  assert.equal(
    adminResetPasswordSchema.safeParse({
      currentPassword: "Admin-password-123!",
      newPassword: "New-Password-12345!",
      confirmPassword: "New-Password-12345!",
      role: "ADMIN",
    }).success,
    false,
  );

  // Không phải ADMIN hoặc tự cấp lại cho chính mình đều bị từ chối trước khi đụng DB.
  await assert.rejects(
    () =>
      resetPasswordByAdmin(
        { id: userId, role: "ISSUER" },
        crypto.randomUUID(),
        { currentPassword: "x", newPassword: "New-Password-12345!" },
      ),
    { status: 403, code: "ADMIN_ONLY" },
  );
  await assert.rejects(
    () =>
      resetPasswordByAdmin(
        { id: userId, role: "ADMIN" },
        userId.toUpperCase(),
        { currentPassword: "x", newPassword: "New-Password-12345!" },
      ),
    { status: 422, code: "CANNOT_DISABLE_SELF" },
  );
});
