import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import request from "supertest";
import bcrypt from "bcryptjs";
const enabled = process.env.RUN_ACCOUNT_INTEGRATION === "true";
let db,
  User,
  Organization,
  Profile,
  EkycJob,
  Audit,
  env,
  app,
  redis,
  ekycQueue,
  cass;
const people = {},
  clients = {},
  tokens = {};
let org;
const password = "Account-test-password-123!";
async function login(name) {
  const agent = request.agent(app);
  const pre = await agent.get("/api/v1/auth/csrf");
  const login = await agent
    .post("/api/v1/auth/login")
    .set("Origin", env.origin)
    .set("X-CSRF-Token", pre.body.data.csrfToken)
    .send({ email: people[name].email, password });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  clients[name] = agent;
  tokens[name] = login.body.data.csrfToken;
}
function call(who, method, path) {
  return clients[who][method]("/api/v1" + path)
    .set("Origin", env.origin)
    .set("X-CSRF-Token", tokens[who]);
}
before(async () => {
  if (!enabled) return;
  ({ db, User, Organization, Profile, EkycJob, Audit } =
    await import("../src/config/db.js"));
  ({ env } = await import("../src/config/env.js"));
  ({ redis, ekycQueue } = await import("../src/services/queue.js"));
  ({ cass } = await import("../src/services/audit.js"));
  app = (await import("../src/app.js")).createApp();
  org = await Organization.create({
    name: "Account test",
    code: "A" + crypto.randomUUID(),
  });
  const hash = await bcrypt.hash(password, 4);
  for (const [name, role] of [
    ["admin", "ADMIN"],
    ["holder", "HOLDER"],
    ["other", "HOLDER"],
    ["issuer", "ISSUER"],
  ]) {
    people[name] = await User.create({
      email: crypto.randomUUID() + "@test.invalid",
      name: "Test " + name,
      role,
      passwordHash: hash,
      active: true,
      organizationId: role === "ISSUER" ? org.id : null,
      ekycStatus: "APPROVED",
    });
    await login(name);
  }
  await Profile.create({
    userId: people.holder.id,
    kind: "PATIENT",
    data: { insuranceId: "DN4010123456789", birthDate: "2002-08-15" },
  });
});
after(async () => {
  if (!enabled) return;
  await ekycQueue?.close();
  await redis?.quit();
  await cass?.shutdown();
  await db?.close();
});
const check = (name, fn) => test(name, { skip: !enabled }, fn);
check(
  "own and admin details expose permitted fields without password/session secrets",
  async () => {
    let r = await call("admin", "get", "/users/" + people.holder.id);
    assert.equal(r.status, 200);
    assert.equal(r.body.data.profile.insuranceId, "DN4010123456789");
    assert.equal(r.body.data.passwordHash, undefined);
    r = await call("holder", "get", "/auth/profile");
    assert.equal(r.status, 200);
    assert.equal(r.body.data.id, people.holder.id);
    assert.equal(
      (await call("holder", "get", "/users/" + people.other.id)).status,
      403,
    );
    assert.equal((await call("admin", "get", "/users/not-a-uuid")).status, 422);
  },
);
check(
  "admin edits holder name/email/identity atomically and invalidates eKYC and sessions",
  async () => {
    const email = crypto.randomUUID() + "@test.invalid";
    const r = await call("admin", "patch", "/users/" + people.holder.id).send({
      name: "Nguyễn Minh Khoa",
      email,
      insuranceId: "DN4010123456789",
      birthDate: "2002-08-16",
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.data.ekycStatus, "UNVERIFIED");
    assert.equal(r.body.data.profile.birthDate, "2002-08-16");
    assert.equal((await call("holder", "get", "/auth/profile")).status, 401);
    people.holder.email = email;
    await login("holder");
    assert.ok(
      await Audit.count({ where: { action: "USER_IDENTITY_UPDATED" } }),
    );
  },
);
check(
  "duplicate email and privileged mass assignment are rejected",
  async () => {
    const before = await User.findByPk(people.holder.id);
    assert.equal(
      (
        await call("admin", "patch", "/users/" + people.holder.id).send({
          email: people.other.email,
          name: "Must rollback",
        })
      ).status,
      409,
    );
    assert.equal((await User.findByPk(people.holder.id)).name, before.name);
    for (const field of [
      { role: "ADMIN" },
      { wallet: "0x" + "1".repeat(40) },
      { insuranceId: "0000000001" },
      { ekycStatus: "APPROVED" },
      { passwordHash: "fake" },
    ])
      assert.equal(
        (
          await call("holder", "patch", "/auth/profile").send({
            ...field,
            currentPassword: password,
          })
        ).status,
        422,
      );
    assert.equal(
      (
        await call("holder", "patch", "/users/" + people.other.id).send({
          name: "Forbidden",
        })
      ).status,
      403,
    );
  },
);
check(
  "self edit requires correct password and revokes the old session",
  async () => {
    assert.equal(
      (
        await call("other", "patch", "/auth/profile").send({
          name: "Changed",
          currentPassword: "wrong",
        })
      ).status,
      422,
    );
    const email = crypto.randomUUID() + "@test.invalid";
    const r = await call("other", "patch", "/auth/profile").send({
      name: "Changed",
      email,
      currentPassword: password,
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.email, email);
    assert.equal((await call("other", "get", "/auth/profile")).status, 401);
    people.other.email = email;
    await login("other");
  },
);
check(
  "admin may edit own name/email but cannot disable or change own role",
  async () => {
    assert.equal(
      (
        await call("admin", "patch", "/users/" + people.admin.id).send({
          active: false,
        })
      ).status,
      422,
    );
    assert.equal(
      (
        await call("admin", "patch", "/users/" + people.admin.id).send({
          role: "HOLDER",
        })
      ).status,
      422,
    );
    assert.equal(
      (
        await call(
          "admin",
          "patch",
          "/users/" + people.admin.id.toUpperCase(),
        ).send({ active: false })
      ).status,
      422,
    );
    const r = await call("admin", "patch", "/users/" + people.admin.id).send({
      name: "Admin updated",
    });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    await login("admin");
  },
);
check(
  "pending eKYC blocks identity edits but permits email correction without changing attempts",
  async () => {
    await User.update({ ekycFailures: 3 }, { where: { id: people.holder.id } });
    const job = await EkycJob.create({
      userId: people.holder.id,
      status: "QUEUED",
    });
    let r = await call("admin", "patch", "/users/" + people.holder.id).send({
      insuranceId: "0000000001",
    });
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, "IDENTITY_EDIT_PENDING");
    const email = crypto.randomUUID() + "@test.invalid";
    r = await call("admin", "patch", "/users/" + people.holder.id).send({
      email,
    });
    assert.equal(r.status, 200);
    assert.equal((await User.findByPk(people.holder.id)).ekycFailures, 3);
    assert.equal((await EkycJob.findByPk(job.id)).status, "QUEUED");
    await job.update({ status: "REJECTED" });
    r = await call("admin", "patch", "/users/" + people.holder.id).send({
      insuranceId: "0000000001",
    });
    assert.equal(r.status, 200);
    assert.equal((await User.findByPk(people.holder.id)).ekycFailures, 3);
  },
);
