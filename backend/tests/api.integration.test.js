import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import request from "supertest";
const enabled = process.env.RUN_INTEGRATION === "true";
let db,
  User,
  Organization,
  Profile,
  Record,
  Audit,
  Operation,
  Consent,
  EkycJob,
  app,
  provider,
  registry,
  codeHash,
  iface,
  env,
  redis,
  ekycQueue,
  cass;
const people = {},
  clients = {},
  tokens = {};
let recordId, org, otherOrg;
const pdf = Buffer.from("%PDF-1.4\nDEMO ONLY\n%%EOF");
const idem = crypto.randomUUID();
async function session(name) {
  const agent = request.agent(app);
  const pre = await agent.get("/api/v1/auth/csrf");
  const login = await agent
    .post("/api/v1/auth/login")
    .set("Origin", env.origin)
    .set("X-CSRF-Token", pre.body.data.csrfToken)
    .send({ email: people[name].email, password: "Test-only-password-123!" });
  assert.equal(login.status, 200, JSON.stringify(login.body));
  clients[name] = agent;
  tokens[name] = login.body.data.csrfToken;
  return agent;
}
function post(name, path) {
  return clients[name]
    .post("/api/v1" + path)
    .set("Origin", env.origin)
    .set("X-CSRF-Token", tokens[name]);
}
async function sign(name, payload) {
  const p = await post(name, "/blockchain/operations").send(payload);
  assert.equal(p.status, 201, JSON.stringify(p.body));
  const op = p.body.data;
  const signer = await provider.getSigner(people[name].wallet);
  const tx = await signer.sendTransaction({ to: op.to, data: op.data });
  await tx.wait();
  const confirmed = await post(
    name,
    `/blockchain/operations/${op.id}/confirm`,
  ).send({ txHash: tx.hash });
  assert.equal(confirmed.status, 200, JSON.stringify(confirmed.body));
  return { op, tx };
}

before(async () => {
  if (!enabled) return;
  ({
    db,
    User,
    Organization,
    Profile,
    Record,
    Audit,
    Operation,
    Consent,
    EkycJob,
  } = await import("../src/config/db.js"));
  ({ env } = await import("../src/config/env.js"));
  ({ redis, ekycQueue } = await import("../src/services/queue.js"));
  ({ cass } = await import("../src/services/audit.js"));
  ({ provider, registry, codeHash, iface } =
    await import("../src/services/blockchain.js"));
  app = (await import("../src/app.js")).createApp();
  org = await Organization.create({
    name: "Synthetic Hospital Test",
    code: "T" + crypto.randomBytes(8).toString("hex"),
  });
  otherOrg = await Organization.create({
    name: "Other scope",
    code: "T" + crypto.randomBytes(8).toString("hex"),
  });
  const signers = await provider.listAccounts();
  const hash = await bcrypt.hash("Test-only-password-123!", 4);
  for (const [index, name, role] of [
    [0, "admin", "ADMIN"],
    [1, "issuer", "ISSUER"],
    [2, "holder", "HOLDER"],
    [3, "manager", "MANAGER"],
    [4, "doctor", "HOLDER"],
    [5, "stranger", "HOLDER"],
    [6, "outsider", "MANAGER"],
    [7, "crossIssuer", "ISSUER"],
  ]) {
    people[name] = await User.create({
      name: "Synthetic " + name,
      email: crypto.randomUUID() + "@test.invalid",
      passwordHash: hash,
      role,
      wallet: (await signers[index].getAddress()).toLowerCase(),
      organizationId: ["ISSUER", "MANAGER"].includes(role)
        ? ["outsider", "crossIssuer"].includes(name)
          ? otherOrg.id
          : org.id
        : null,
      ekycStatus: ["holder", "doctor"].includes(name)
        ? "APPROVED"
        : "UNVERIFIED",
    });
    await session(name);
  }
  await Profile.create({
    userId: people.holder.id,
    kind: "PATIENT",
    data: { insuranceId: "DN4010123456789", birthDate: "2002-08-15" },
  });
  await Profile.create({
    userId: people.crossIssuer.id,
    kind: "DOCTOR",
    data: { license: "FAKE-CROSS" },
  });
  await Profile.create({
    userId: people.doctor.id,
    kind: "DOCTOR",
    data: { license: "FAKE", insuranceId: "DN4010123456790" },
  });
});
after(async () => {
  if (!enabled) return;
  await ekycQueue.close();
  await redis.quit();
  await cass.shutdown();
  provider.destroy();
  await db.close();
});

test(
  "API integration against real PostgreSQL, IPFS, Redis and Ethereum",
  { skip: !enabled },
  async (t) => {
    await t.test(
      "authentication, HttpOnly cookies, CSRF and ADMIN RBAC",
      async () => {
        assert.equal((await request(app).get("/api/v1/records")).status, 401);
        assert.equal(
          (
            await clients.admin
              .post("/api/v1/hospitals")
              .send({ name: "Bad", code: "XX" })
          ).status,
          403,
        );
        assert.equal(
          (await post("holder", "/hospitals").send({ name: "Bad", code: "XX" }))
            .status,
          403,
        );
        assert.equal(
          (
            await post("admin", "/hospitals")
              .set("Origin", "https://attacker.invalid")
              .send({ name: "Bad", code: "XX" })
          ).status,
          403,
        );
        assert.equal(
          (
            await post("admin", "/hospitals").send({
              name: "Test scoped org",
              code:
                "TEST_" + crypto.randomBytes(5).toString("hex").toUpperCase(),
            })
          ).status,
          201,
        );
        const r = await request(app)
          .post("/api/v1/auth/login")
          .set("Origin", env.origin)
          .send({ email: people.admin.email, password: "wrong" });
        assert.equal(r.status, 403);
      },
    );
    await t.test(
      "audit content cannot be updated/deleted and signature detects tampering",
      async () => {
        const item = await Audit.findOne();
        assert.ok(item);
        await assert.rejects(
          item.update({ action: "FORGED" }),
          /AUDIT_APPEND_ONLY/,
        );
        await assert.rejects(
          Audit.destroy({ where: { id: item.id } }),
          /AUDIT_APPEND_ONLY/,
        );
        await assert.rejects(
          db.query("TRUNCATE audit_outbox"),
          /AUDIT_APPEND_ONLY/,
        );
        const { validAudit } =
          await import("../src/services/audit-signature.js");
        await item.reload();
        assert.equal(validAudit(item, process.env.AUDIT_SIGNING_KEY), true);
        assert.equal(
          validAudit(
            { ...item.toJSON(), outcome: "FORGED" },
            process.env.AUDIT_SIGNING_KEY,
          ),
          false,
        );
        assert.equal(
          (await clients.holder.get("/api/v1/audit/integrity")).status,
          403,
        );
      },
    );
    await t.test(
      "audit replay uses insert-if-absent and refuses a conflicting Cassandra row",
      async () => {
        const stored = new Map();
        const fake = {
          execute: async (query, values) => {
            if (query.startsWith("UPDATE")) {
              const row = stored.get(String(values[3]));
              if (row && !row.event_hash && !row.event_signature) {
                row.event_hash = values[0];
                row.event_signature = values[1];
                return { first: () => ({ "[applied]": true }) };
              }
              return { first: () => ({ "[applied]": false }) };
            }
            assert.ok(query.includes("IF NOT EXISTS"));
            const key = String(values[1]);
            const prior = stored.get(key);
            if (prior)
              return { first: () => ({ "[applied]": false, ...prior }) };
            stored.set(key, {
              day: values[0],
              event_id: values[1],
              outbox_id: values[2],
              actor_id: values[3],
              record_id: values[4],
              action: values[5],
              outcome: values[6],
              context: values[7],
              event_hash: values[8],
              event_signature: values[9],
            });
            return { first: () => ({ "[applied]": true }) };
          },
        };
        const { flushAudit } = await import("../src/services/audit.js");
        while (await Audit.count({ where: { deliveredAt: null } }))
          await flushAudit(fake);
        const item = await Audit.findOne();
        await item.update({ deliveredAt: null });
        await flushAudit(fake);
        await item.reload();
        assert.ok(item.deliveredAt);
        const copy = [...stored.values()].find(
          (row) => String(row.outbox_id) === item.id,
        );
        copy.action = "FORGED";
        await item.update({ deliveredAt: null });
        await assert.rejects(
          flushAudit(fake),
          (error) => error.code === "AUDIT_INTEGRITY_FAILURE",
        );
        copy.action = item.action;
        await flushAudit(fake);
        copy.event_hash = null;
        copy.event_signature = null;
        await item.reload();
        await item.update({ deliveredAt: null });
        await assert.rejects(
          flushAudit(fake),
          (error) => error.code === "AUDIT_INTEGRITY_FAILURE",
        );
        copy.action = "LEGACY_CONFLICT";
        await assert.rejects(
          flushAudit(fake, { adoptTrustedLegacy: true }),
          (error) => error.code === "AUDIT_INTEGRITY_FAILURE",
        );
        copy.action = item.action;
        await flushAudit(fake, { adoptTrustedLegacy: true });
        await item.reload();
        assert.ok(item.deliveredAt);
      },
    );
    await t.test(
      "signed checkpoint is ADMIN-only and rejects modified manifests",
      async () => {
        assert.equal(
          (await clients.holder.get("/api/v1/audit/checkpoint")).status,
          403,
        );
        const exported = await clients.admin.get("/api/v1/audit/checkpoint");
        assert.equal(exported.status, 200);
        assert.equal(
          (
            await post("admin", "/audit/checkpoint/verify").send(
              exported.body.data,
            )
          ).body.data.valid,
          true,
        );
        const modified = {
          ...exported.body.data,
          createdAt: new Date(0).toISOString(),
        };
        assert.equal(
          (await post("admin", "/audit/checkpoint/verify").send(modified))
            .status,
          409,
        );
      },
    );
    await t.test(
      "SQL injection payload rejected without touching account rows",
      async () => {
        const count = await User.count();
        const agent = request.agent(app);
        const pre = await agent.get("/api/v1/auth/csrf");
        const result = await agent
          .post("/api/v1/auth/login")
          .set("Origin", env.origin)
          .set("X-CSRF-Token", pre.body.data.csrfToken)
          .send({ email: "' OR 1=1 --", password: "not-a-real-password" });
        assert.equal(result.status, 422);
        assert.equal(await User.count(), count);
        assert.equal(result.body.data?.user, undefined);
      },
    );
    await t.test(
      "ADMIN whitelists issuer and manager with confirmed chain receipts",
      async () => {
        await sign("admin", {
          kind: "WHITELIST",
          userId: people.issuer.id,
          enabled: true,
        });
        await sign("admin", {
          kind: "WHITELIST",
          userId: people.manager.id,
          enabled: true,
        });
        await sign("admin", { kind: "SCOPE", userId: people.issuer.id });
        await sign("admin", { kind: "SCOPE", userId: people.manager.id });
        assert.equal(
          await registry().isHospitalIssuer(people.issuer.wallet),
          true,
        );
      },
    );
    await t.test(
      "encrypted IPFS staging, duplicate and conflicting idempotency",
      async () => {
        const create = (title = "Synthetic record") =>
          post("issuer", "/records")
            .set("Idempotency-Key", idem)
            .field("ownerId", people.holder.id)
            .field("title", title)
            .field("icd10", "J00")
            .attach("file", pdf, "demo.pdf");
        let r = await create();
        assert.equal(r.status, 201, JSON.stringify(r.body));
        recordId = r.body.data.id;
        assert.equal(r.body.data.status, "PENDING_SYNC");
        assert.equal(r.body.data.cid, undefined);
        r = await create();
        assert.equal(r.body.data.id, recordId);
        assert.equal(
          await Record.count({
            where: { issuerId: people.issuer.id, idempotencyKey: idem },
          }),
          1,
        );
        assert.equal((await create("Conflicting title")).status, 409);
        const row = await Record.findByPk(recordId);
        const { ipfs } = await import("../src/services/ipfs.js");
        const ciphertext = await ipfs.get(row.cid);
        assert.equal(ciphertext.includes(pdf), false);
        const downloaded = await clients.holder.get(
          `/api/v1/records/${recordId}/file`,
        );
        assert.equal(downloaded.status, 200);
        assert.deepEqual(downloaded.body, pdf);
      },
    );
    await t.test(
      "RBAC and IDOR across files, record metadata and manager scope",
      async () => {
        assert.equal(
          (await clients.stranger.get(`/api/v1/records/${recordId}`)).status,
          403,
        );
        assert.equal(
          (await clients.doctor.get(`/api/v1/records/${recordId}/file`)).status,
          403,
        );
        assert.equal(
          (await clients.admin.get(`/api/v1/records/${recordId}/file`)).status,
          403,
        );
        assert.equal(
          (await clients.manager.get(`/api/v1/records/${recordId}/file`))
            .status,
          403,
        );
        assert.equal(
          (await clients.outsider.get(`/api/v1/records/${recordId}`)).status,
          403,
        );
        assert.equal(
          (
            await post("stranger", "/blockchain/operations").send({
              kind: "GRANT",
              recordId,
              granteeId: people.doctor.id,
              duration: 3600,
            })
          ).status,
          403,
        );
      },
    );
    await t.test(
      "prescription and lab validation before issuance",
      async () => {
        for (const kind of ["prescription", "lab"]) {
          const r = await post("issuer", `/records/${recordId}/${kind}`).send({
            data: { items: [{ name: "Synthetic only", value: "1" }] },
          });
          assert.equal(r.status, 201);
        }
        assert.equal(
          (
            await post("holder", `/records/${recordId}/prescription`).send({
              data: { items: [] },
            })
          ).status,
          403,
        );
      },
    );
    await t.test(
      "HOLDER doctor owns license without clinical ICD10",
      async () => {
        const result = await post("issuer", "/records")
          .set("Idempotency-Key", crypto.randomUUID())
          .field("ownerId", people.doctor.id)
          .field("recordType", "LICENSE")
          .field("title", "Synthetic professional license")
          .attach("file", pdf, "license.pdf");
        assert.equal(result.status, 201, JSON.stringify(result.body));
        assert.equal(result.body.data.recordType, "LICENSE");
        assert.equal(result.body.data.ownerId, people.doctor.id);
        assert.equal(
          (
            await post(
              "issuer",
              `/records/${result.body.data.id}/prescription`,
            ).send({
              data: { items: [{ name: "Invalid clinical entry", value: "1" }] },
            })
          ).status,
          422,
        );
      },
    );
    await t.test(
      "failed signing preserves PENDING_SYNC; fake receipt cannot confirm",
      async () => {
        const r = await post("issuer", "/blockchain/operations").send({
          kind: "ISSUE",
          recordId,
        });
        assert.equal(r.status, 201);
        const failed = await post(
          "issuer",
          `/blockchain/operations/${r.body.data.id}/fail`,
        ).send({});
        assert.equal(failed.body.data.status, "SIGNING_FAILED");
        assert.equal((await Record.findByPk(recordId)).status, "PENDING_SYNC");
        const invalid = await post(
          "issuer",
          `/blockchain/operations/${r.body.data.id}/confirm`,
        ).send({ txHash: "0x" + "1".repeat(64) });
        assert.equal(invalid.status, 409);
        assert.equal((await Record.findByPk(recordId)).status, "PENDING_SYNC");
      },
    );
    await t.test(
      "real issuance, duplicate on-chain prevention, replay-safe confirmation",
      async () => {
        const { op, tx } = await sign("issuer", { kind: "ISSUE", recordId });
        assert.equal((await Record.findByPk(recordId)).status, "ISSUED");
        assert.equal(
          (
            await post(
              "issuer",
              `/blockchain/operations/${op.id}/confirm`,
            ).send({ txHash: tx.hash })
          ).status,
          200,
        );
        assert.equal(
          (
            await post("issuer", "/blockchain/operations").send({
              kind: "ISSUE",
              recordId,
            })
          ).status,
          409,
        );
        assert.equal(
          (
            await post("issuer", `/records/${recordId}/lab`).send({
              data: { items: [{ name: "Changed", value: "2" }] },
            })
          ).status,
          403,
        );
      },
    );
    await t.test(
      "public verifier has no PHI, CID, wallet; missing hash stays unverified",
      async () => {
        const r = await request(app).get(`/api/v1/verify/${recordId}`);
        assert.equal(r.status, 200);
        assert.equal(r.body.data.valid, true);
        assert.equal(r.body.data.integrity, null);
        assert.deepEqual(
          Object.keys(r.body.data).sort(),
          [
            "id",
            "exists",
            "valid",
            "invalidated",
            "integrity",
            "createdAt",
            "maskedInsuranceId",
            "hashScheme",
          ].sort(),
        );
        const row = await Record.findByPk(recordId);
        const withHash = await request(app).get(
          `/api/v1/verify/${recordId}?hash=${row.metadata.anchorHash || row.recordHash}`,
        );
        assert.equal(withHash.body.data.integrity, true);
        assert.equal(r.body.data.maskedInsuranceId, "***********6789");
        assert.equal(JSON.stringify(r.body).includes("DN4010123456789"), false);
        const { medicalCommitment } =
          await import("../src/services/record-commitment.js");
        assert.equal(
          row.metadata.anchorHash,
          medicalCommitment("DN4010123456789", "J00", row.cid),
        );
        assert.notEqual(row.metadata.anchorHash, row.recordHash);
      },
    );
    await t.test(
      "legacy SHA-256 records retain issuance, verification and download",
      async () => {
        const created = await post("issuer", "/records")
          .set("Idempotency-Key", crypto.randomUUID())
          .field("ownerId", people.holder.id)
          .field("title", "Legacy compatibility")
          .field("icd10", "J00")
          .attach("file", pdf, "legacy.pdf");
        assert.equal(created.status, 201);
        const legacy = await Record.findByPk(created.body.data.id);
        await legacy.update({
          metadata: {
            recordType: "MEDICAL",
            intendedChainId: env.chainId,
            storageProvider: "local",
          },
        });
        await sign("issuer", { kind: "ISSUE", recordId: legacy.id });
        const verify = await request(app).get(
          `/api/v1/verify/${legacy.id}?hash=${legacy.recordHash}`,
        );
        assert.equal(verify.body.data.integrity, true);
        assert.equal(verify.body.data.hashScheme, "sha256-ciphertext-legacy");
        assert.deepEqual(
          (await clients.holder.get(`/api/v1/records/${legacy.id}/file`)).body,
          pdf,
        );
      },
    );
    await t.test(
      "holder grant and revoke synchronize chain and backend access",
      async () => {
        await sign("holder", {
          kind: "GRANT",
          recordId,
          granteeId: people.doctor.id,
          duration: 3600,
        });
        assert.equal(
          (await clients.doctor.get(`/api/v1/records/${recordId}/file`)).status,
          200,
        );
        await sign("holder", {
          kind: "REVOKE",
          recordId,
          granteeId: people.doctor.id,
        });
        assert.equal(
          (await clients.doctor.get(`/api/v1/records/${recordId}/file`)).status,
          403,
        );
      },
    );
    await t.test(
      "manager cannot read clinical entries through detail or prescriptions",
      async () => {
        const detail = await clients.manager.get(`/api/v1/records/${recordId}`);
        assert.equal(detail.status, 200);
        assert.deepEqual(detail.body.data.entries, []);
        const prescriptions = await clients.manager.get(
          `/api/v1/prescriptions/${recordId}`,
        );
        assert.equal(prescriptions.status, 403);
        assert.equal(prescriptions.body.error.code, "CLINICAL_DATA_FORBIDDEN");
        const issuerDetail = await clients.issuer.get(
          `/api/v1/records/${recordId}`,
        );
        assert.equal(issuerDetail.body.data.entries.length, 2);
      },
    );
    await t.test(
      "cross-organization issuer discovers consent and inactive doctor can be revoked",
      async () => {
        await sign("holder", {
          kind: "GRANT",
          recordId,
          granteeId: people.crossIssuer.id,
          duration: 3600,
        });
        const shared = await clients.crossIssuer.get("/api/v1/records");
        assert.equal(shared.status, 200);
        assert.ok(shared.body.data.some((row) => row.id === recordId));
        assert.equal(
          (await clients.crossIssuer.get(`/api/v1/records/${recordId}/file`))
            .status,
          200,
        );
        await people.crossIssuer.update({ active: false });
        await sign("holder", {
          kind: "REVOKE",
          recordId,
          granteeId: people.crossIssuer.id,
        });
        assert.equal(
          await registry().hasAccess(
            codeHash(recordId),
            people.crossIssuer.wallet,
          ),
          false,
        );
        await people.crossIssuer.update({ active: true });
        assert.equal(
          (await clients.crossIssuer.get(`/api/v1/records/${recordId}/file`))
            .status,
          403,
        );
      },
    );
    await t.test("scoped manager invalidation and public status", async () => {
      assert.equal(
        (
          await post("outsider", "/blockchain/operations").send({
            kind: "INVALIDATE",
            recordId,
            reason: "Synthetic violation",
          })
        ).status,
        403,
      );
      await sign("manager", {
        kind: "INVALIDATE",
        recordId,
        reason: "Synthetic violation only",
      });
      assert.equal((await Record.findByPk(recordId)).status, "INVALIDATED");
      assert.equal(
        (await request(app).get(`/api/v1/verify/${recordId}`)).body.data.valid,
        false,
      );
      assert.equal(
        (await clients.holder.get(`/api/v1/records/${recordId}/file`)).status,
        409,
      );
    });
    await t.test(
      "audit outbox retains access log while Cassandra unavailable",
      async () => {
        const driver = (await import("cassandra-driver")).default;
        const unavailable = new driver.Client({
          contactPoints: ["127.0.0.2"],
          localDataCenter: "datacenter1",
          protocolOptions: { port: 9042 },
          socketOptions: { connectTimeout: 500 },
        });
        try {
          const { flushAudit } = await import("../src/services/audit.js");
          await assert.rejects(() => flushAudit(unavailable));
        } finally {
          await unavailable.shutdown();
        }
        assert.ok(
          (await Audit.count({
            where: { action: "RECORD_DOWNLOADED", recordId, deliveredAt: null },
          })) > 0,
        );
      },
    );
    await t.test(
      "eKYC queue encrypts images, enforces five attempts and no image persistence in PostgreSQL",
      async () => {
        const agent = clients.stranger;
        const result = await post("stranger", "/ekyc")
          .attach("card", Buffer.from("fake-card"), "card.png")
          .attach("selfie", Buffer.from("fake-selfie"), "selfie.png");
        assert.equal(result.status, 202, JSON.stringify(result.body));
        const cached = await redis.get("ekyc:" + result.body.data.id);
        assert.ok(cached);
        assert.equal(cached.includes("fake-card"), false);
        assert.ok((await redis.ttl("ekyc:" + result.body.data.id)) > 0);
        assert.equal(
          (
            await post("stranger", "/ekyc")
              .attach("card", pdf, "card.png")
              .attach("selfie", pdf, "selfie.png")
          ).status,
          409,
        );
        await User.update(
          { ekycFailures: 5 },
          { where: { id: people.stranger.id } },
        );
        assert.equal(
          (
            await post("stranger", "/ekyc")
              .attach("card", pdf, "card.png")
              .attach("selfie", pdf, "selfie.png")
          ).status,
          429,
        );
        await redis.del("ekyc:" + result.body.data.id);
        await ekycQueue.remove(result.body.data.id);
      },
    );
    await t.test(
      "eKYC settlement is atomic and timeout refund runs only once",
      async () => {
        const queued = await EkycJob.findOne({
          where: { userId: people.stranger.id, status: "QUEUED" },
        });
        const before = (await User.findByPk(people.stranger.id)).ekycFailures;
        const { settleIdentity } =
          await import("../src/modules/ekyc/settle.js");
        const results = await Promise.all(
          [1, 2].map(() =>
            settleIdentity(
              queued.id,
              { status: "SERVICE_ERROR", result: { reason: "QUEUE_TIMEOUT" } },
              true,
            ),
          ),
        );
        assert.equal(results.filter(Boolean).length, 1);
        assert.equal(
          (await User.findByPk(people.stranger.id)).ekycFailures,
          before - 1,
        );
        assert.equal(
          await settleIdentity(queued.id, { status: "APPROVED" }),
          false,
        );
        assert.equal(
          (await User.findByPk(people.stranger.id)).ekycStatus,
          "UNVERIFIED",
        );
      },
    );
    await t.test(
      "IPFS outage remains UPLOAD_FAILED and same idempotency key recovers",
      async () => {
        const original = env.ipfs;
        const key = crypto.randomUUID();
        const upload = () =>
          post("issuer", "/records")
            .set("Idempotency-Key", key)
            .field("ownerId", people.holder.id)
            .field("title", "Outage recovery")
            .field("icd10", "J00")
            .attach("file", pdf, "demo.pdf");
        try {
          env.ipfs = "http://127.0.0.1:1";
          assert.equal((await upload()).status, 503);
          const failed = await Record.findOne({
            where: { issuerId: people.issuer.id, idempotencyKey: key },
          });
          assert.equal(failed.status, "UPLOAD_FAILED");
        } finally {
          env.ipfs = original;
        }
        const recovered = await upload();
        assert.equal(recovered.status, 201);
        assert.equal(recovered.body.data.status, "PENDING_SYNC");
        assert.equal(
          await Record.count({
            where: { issuerId: people.issuer.id, idempotencyKey: key },
          }),
          1,
        );
      },
    );
    await t.test(
      "Vietnamese login errors and user conflict messages",
      async () => {
        const isolated = (await import("../src/app.js")).createApp();
        const agent = request.agent(isolated);
        let csrfToken = (await agent.get("/api/v1/auth/csrf")).body.data
          .csrfToken;
        const login = (email, password) =>
          agent
            .post("/api/v1/auth/login")
            .set("Origin", env.origin)
            .set("X-CSRF-Token", csrfToken)
            .send({ email, password });
        let response = await login(
          crypto.randomUUID() + "@missing.invalid",
          "bad-password",
        );
        assert.equal(response.body.error.code, "ACCOUNT_NOT_FOUND");
        assert.match(response.body.error.message, /không tồn tại/);
        response = await login(people.admin.email, "bad-password");
        assert.equal(response.body.error.code, "WRONG_PASSWORD");
        response = await login(people.admin.email, "Test-only-password-123!");
        assert.equal(response.status, 200);
        csrfToken = response.body.data.csrfToken;
        const create = (body) =>
          agent
            .post("/api/v1/users")
            .set("Origin", env.origin)
            .set("X-CSRF-Token", csrfToken)
            .send(body);
        const body = {
          name: "Synthetic new user",
          email: crypto.randomUUID() + "@test.invalid",
          role: "HOLDER",
          password: "Test-only-password-123!",
        };
        for (const [change, code] of [
          [{ id: people.holder.id }, "USER_ID_EXISTS"],
          [{ email: people.holder.email }, "EMAIL_EXISTS"],
          [{ wallet: people.holder.wallet }, "WALLET_EXISTS"],
        ]) {
          const conflict = await create({ ...body, ...change });
          assert.equal(conflict.status, 409, JSON.stringify(conflict.body));
          assert.equal(conflict.body.error.code, code);
        }
        const created = await create(body);
        assert.equal(created.status, 201);
        assert.equal(created.body.data.passwordHash, undefined);
      },
    );
    await t.test(
      "password change checks current password, policy and revokes every session",
      async () => {
        const isolated = (await import("../src/app.js")).createApp();
        const first = request.agent(isolated),
          second = request.agent(isolated);
        const login = async (agent, password) => {
          const token = (await agent.get("/api/v1/auth/csrf")).body.data
            .csrfToken;
          return agent
            .post("/api/v1/auth/login")
            .set("Origin", env.origin)
            .set("X-CSRF-Token", token)
            .send({ email: people.doctor.email, password });
        };
        const a = await login(first, "Test-only-password-123!");
        assert.equal(
          (await login(second, "Test-only-password-123!")).status,
          200,
        );
        const change = (body) =>
          first
            .post("/api/v1/auth/change-password")
            .set("Origin", env.origin)
            .set("X-CSRF-Token", a.body.data.csrfToken)
            .send(body);
        const body = {
          currentPassword: "Test-only-password-123!",
          newPassword: "Changed-test-password-456!",
          confirmPassword: "Changed-test-password-456!",
        };
        assert.equal(
          (await change({ ...body, currentPassword: "wrong" })).body.error.code,
          "CURRENT_PASSWORD_INCORRECT",
        );
        assert.equal(
          (await change({ ...body, confirmPassword: "wrong-confirmation" }))
            .status,
          422,
        );
        assert.equal(
          (
            await change({
              ...body,
              newPassword: "Test-only-password-123!",
              confirmPassword: "Test-only-password-123!",
            })
          ).body.error.code,
          "PASSWORD_UNCHANGED",
        );
        assert.equal((await change(body)).status, 200);
        assert.equal((await first.get("/api/v1/auth/me")).status, 401);
        assert.equal((await second.get("/api/v1/auth/me")).status, 401);
        const sessions = (await import("../src/config/db.js")).Session;
        assert.equal(
          await sessions.count({ where: { userId: people.doctor.id } }),
          0,
        );
        assert.equal(
          (await login(first, "Test-only-password-123!")).body.error.code,
          "WRONG_PASSWORD",
        );
        assert.equal((await login(first, body.newPassword)).status, 200);
        const event = await Audit.findOne({
          where: { actorId: people.doctor.id, action: "PASSWORD_CHANGED" },
        });
        assert.ok(event.context.ip);
        assert.equal(
          JSON.stringify(event.context).includes(body.newPassword),
          false,
        );
      },
    );
    await t.test(
      "login brute force blocks the sixth invalid password",
      async () => {
        const isolatedApp = (await import("../src/app.js")).createApp();
        const a = request.agent(isolatedApp);
        const pre = await a.get("/api/v1/auth/csrf");
        for (let n = 0; n < 6; n++) {
          const response = await a
            .post("/api/v1/auth/login")
            .set("Origin", env.origin)
            .set("X-CSRF-Token", pre.body.data.csrfToken)
            .send({ email: people.stranger.email, password: "wrong-password" });
          assert.equal(response.status, n < 5 ? 401 : 429);
        }
      },
    );
    await t.test(
      "refresh rotates CSRF; logout revokes server-side session",
      async () => {
        const refreshed = await post("holder", "/auth/refresh").send({});
        assert.equal(refreshed.status, 200);
        assert.notEqual(refreshed.body.data.csrfToken, tokens.holder);
        tokens.holder = refreshed.body.data.csrfToken;
        assert.ok(
          refreshed.headers["set-cookie"].some(
            (c) => c.startsWith("accessToken=") && c.includes("HttpOnly"),
          ),
        );
        assert.equal(
          (await post("holder", "/auth/logout").send({})).status,
          200,
        );
        assert.equal((await clients.holder.get("/api/v1/auth/me")).status, 401);
      },
    );

    await t.test(
      "wallet binding requires password + signed session challenge and invalidates old sessions",
      async () => {
        const isolated = (await import("../src/app.js")).createApp();
        const { HDNodeWallet } = await import("ethers");
        const { WalletChallenge } = await import("../src/config/db.js");
        const fresh = HDNodeWallet.fromPhrase(
          "test test test test test test test test test test test junk",
          undefined,
          "m/44'/60'/0'/0/9",
        );
        const wrong = HDNodeWallet.fromPhrase(
          "test test test test test test test test test test test junk",
          undefined,
          "m/44'/60'/0'/0/10",
        );
        const account = await User.create({
          email: crypto.randomUUID() + "@wallet.invalid",
          name: "Synthetic wallet test",
          role: "HOLDER",
          passwordHash: await bcrypt.hash("Test-only-password-123!", 4),
          active: true,
        });
        const agent = request.agent(isolated);
        async function login() {
          const pre = await agent.get("/api/v1/auth/csrf");
          const response = await agent
            .post("/api/v1/auth/login")
            .set("Origin", env.origin)
            .set("X-CSRF-Token", pre.body.data.csrfToken)
            .send({
              email: account.email,
              password: "Test-only-password-123!",
            });
          assert.equal(response.status, 200);
          return response.body.data.csrfToken;
        }
        let token = await login();
        const send = (path, body) =>
          agent
            .post("/api/v1/auth/wallet/" + path)
            .set("Origin", env.origin)
            .set("X-CSRF-Token", token)
            .send(body);
        const challenge = await send("challenge", { wallet: fresh.address });
        assert.equal(challenge.status, 200, JSON.stringify(challenge.body));
        const c = challenge.body.data;
        assert.match(c.message, /Session:/);
        assert.match(c.message, /Contract:/);
        assert.match(c.message, /Chain ID: 31337/);
        const invalid = await send("confirm", {
          id: c.id,
          signature: await wrong.signMessage(c.message),
          currentPassword: "Test-only-password-123!",
        });
        assert.equal(invalid.body.error.code, "WALLET_SIGNATURE_INVALID");
        const signature = await fresh.signMessage(c.message);
        assert.equal(
          (
            await send("confirm", {
              id: c.id,
              signature,
              currentPassword: "wrong",
            })
          ).body.error.code,
          "CURRENT_PASSWORD_INCORRECT",
        );
        const linked = await send("confirm", {
          id: c.id,
          signature,
          currentPassword: "Test-only-password-123!",
        });
        assert.equal(linked.status, 200, JSON.stringify(linked.body));
        assert.equal(
          (await User.findByPk(account.id)).wallet,
          fresh.address.toLowerCase(),
        );
        assert.ok((await WalletChallenge.findByPk(c.id)).usedAt);
        assert.equal((await agent.get("/api/v1/auth/me")).status, 401);
        token = await login();
        assert.equal(
          (
            await send("confirm", {
              id: c.id,
              signature,
              currentPassword: "Test-only-password-123!",
            })
          ).body.error.code,
          "WALLET_CHALLENGE_INVALID",
        );
        await Record.create({
          ownerId: account.id,
          issuerId: people.issuer.id,
          organizationId: org.id,
          title: "Synthetic wallet in use",
          status: "PENDING_SYNC",
          metadata: { intendedChainId: env.chainId },
        });
        assert.equal(
          (await send("challenge", { wallet: wrong.address })).body.error.code,
          "WALLET_IN_USE",
        );
      },
    );

    await t.test(
      "network provenance migration preserves old records and rejects foreign-chain use",
      async () => {
        const legacy = await Record.create({
          ownerId: people.holder.id,
          issuerId: people.issuer.id,
          organizationId: org.id,
          title: "Synthetic legacy",
          status: "ISSUED",
          metadata: {
            chainContract: "0x1111111111111111111111111111111111111111",
          },
        });
        const foreign = await Record.create({
          ownerId: people.holder.id,
          issuerId: people.issuer.id,
          organizationId: org.id,
          title: "Synthetic foreign",
          status: "ISSUED",
          metadata: { chainId: 11155111, chainVersion: 4 },
        });
        const migration = (await import("../migrations/003-record-network.cjs"))
          .default;
        await migration.up({ context: db.getQueryInterface() });
        await legacy.reload();
        await foreign.reload();
        assert.equal(legacy.metadata.chainId, 31337);
        assert.equal(legacy.metadata.chainVersion, 3);
        assert.equal(foreign.metadata.chainId, 11155111);
        assert.equal(foreign.metadata.chainVersion, 4);
        const response = await clients.issuer.get(
          `/api/v1/records/${foreign.id}`,
        );
        assert.equal(response.status, 409);
        assert.equal(response.body.error.code, "RECORD_NETWORK_MISMATCH");
        const list = await clients.issuer.get("/api/v1/records");
        assert.ok(!list.body.data.some((row) => row.id === foreign.id));
        assert.equal(
          (await request(app).get(`/api/v1/verify/${foreign.id}`)).status,
          409,
        );
      },
    );

    await t.test(
      "fresh API instance retains existing chain status and encrypted CID",
      async () => {
        const freshApp = (await import("../src/app.js")).createApp();
        const response = await request(freshApp).get(
          `/api/v1/verify/${recordId}`,
        );
        assert.equal(response.status, 200);
        assert.equal(response.body.data.exists, true);
        assert.equal(response.body.data.invalidated, true);
        const row = await Record.findByPk(recordId);
        assert.equal(
          await registry(row.metadata.chainContract).recordCid(
            codeHash(recordId),
          ),
          row.cid,
        );
        assert.equal(row.metadata.chainVersion, 4);
        assert.equal(row.metadata.chainId, 31337);
      },
    );
  },
);
