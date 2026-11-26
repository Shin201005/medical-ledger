import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import { UniqueConstraintError } from "sequelize";
import { errors, AppError } from "../src/utils/errors.js";
import { changePasswordSchema } from "../src/modules/auth/validation.js";

test("conflicts return 409 with safe Vietnamese messages and no submitted secrets", async () => {
  for (const [field, path, code] of [
    ["email", "/users", "EMAIL_EXISTS"],
    ["wallet", "/users", "WALLET_EXISTS"],
    ["id", "/users", "USER_ID_EXISTS"],
    ["code", "/hospitals", "ORGANIZATION_CODE_EXISTS"],
  ]) {
    const app = express();
    app.post(path, (req, res, next) =>
      next(
        new UniqueConstraintError({
          fields: { [field]: "PRIVATE_VALUE" },
          message: "PRIVATE_SQL",
        }),
      ),
    );
    app.use(errors);
    const response = await request(app).post(path);
    assert.equal(response.status, 409);
    assert.equal(response.body.error.code, code);
    assert.match(
      response.body.error.message,
      /tồn tại|sử dụng|địa chỉ ví|Địa chỉ ví/,
    );
    assert.equal(JSON.stringify(response.body).includes("PRIVATE"), false);
  }
});

test("validation fields and password policy are safe and explicit", async () => {
  const input = {
    currentPassword: "current",
    newPassword: "a-new-password-123",
    confirmPassword: "different",
  };
  const result = changePasswordSchema.safeParse(input);
  assert.equal(result.success, false);
  const app = express();
  app.post("/password", (req, res, next) => next(result.error));
  app.use(errors);
  const response = await request(app).post("/password");
  assert.equal(response.status, 422);
  assert.equal(response.body.error.fields[0].field, "confirmPassword");
  assert.match(response.body.error.fields[0].message, /không khớp/);
  assert.equal(
    changePasswordSchema.safeParse({
      ...input,
      newPassword: "é".repeat(37),
      confirmPassword: "é".repeat(37),
    }).success,
    false,
  );
});

test("unknown provider exceptions never expose SQL or stack; transaction codes survive", async () => {
  const app = express();
  app.get("/unknown", (req, res, next) =>
    next(new Error("SELECT password_hash PRIVATE")),
  );
  app.get("/chain", (req, res, next) =>
    next(
      Object.assign(new Error("PRIVATE"), {
        status: 409,
        code: "TRANSACTION_PENDING",
      }),
    ),
  );
  app.get("/login", (req, res, next) =>
    next(new AppError(401, "WRONG_PASSWORD")),
  );
  app.use(errors);
  assert.equal(
    (await request(app).get("/unknown")).body.error.code,
    "SERVICE_UNAVAILABLE",
  );
  assert.equal(
    JSON.stringify((await request(app).get("/unknown")).body).includes(
      "PRIVATE",
    ),
    false,
  );
  assert.equal(
    (await request(app).get("/chain")).body.error.code,
    "TRANSACTION_PENDING",
  );
  assert.match(
    (await request(app).get("/login")).body.error.message,
    /Mật khẩu không đúng/,
  );
});
