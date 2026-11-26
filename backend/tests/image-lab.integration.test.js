import { spawn } from "node:child_process";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import request from "supertest";
import bcrypt from "bcryptjs";
const enabled = process.env.RUN_IMAGE_LAB_INTEGRATION === "true";
let app,
  env,
  db,
  User,
  Organization,
  Record,
  MedicalProduct,
  EkycJob,
  redis,
  ekycQueue,
  cass,
  ai;
let aiRequests = 0;
const people = {},
  clients = {},
  tokens = {};
function call(who, method, path) {
  return clients[who][method]("/api/v1" + path)
    .set("Origin", env.origin)
    .set("X-CSRF-Token", tokens[who]);
}
before(async () => {
  if (!enabled) return;
  ai = http.createServer(async (req, res) => {
    if (req.headers["x-service-token"] !== process.env.AI_SERVICE_TOKEN) {
      res.statusCode = 401;
      res.end();
      return;
    }
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/api/image-lab/mechanisms") {
      res.end(
        JSON.stringify([{ id: "grayscale", number: 1, title: "Ảnh xám" }]),
      );
      return;
    }
    if (req.url === "/api/image-lab/process") {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = Buffer.concat(chunks).toString("latin1");
      assert.ok(body.includes('name="mechanism"'));
      assert.ok(body.includes('name="file"'));
      aiRequests++;
      if (body.includes("clahe")) {
        res.statusCode = 503;
        res.end(JSON.stringify({ detail: "IMAGE_LAB_FACE_MODEL_UNAVAILABLE" }));
        return;
      }
      res.end(
        JSON.stringify({
          mechanism: { id: "grayscale" },
          steps: [{ number: 1, image: "data:image/png;base64,AA==" }],
        }),
      );
      return;
    }
    res.statusCode = 404;
    res.end("{}");
  });
  await new Promise((resolve) => ai.listen(0, "127.0.0.1", resolve));
  process.env.AI_URL = `http://127.0.0.1:${ai.address().port}`;
  ({ db, User, Organization, Record, MedicalProduct, EkycJob } =
    await import("../src/config/db.js"));
  ({ env } = await import("../src/config/env.js"));
  ({ redis, ekycQueue } = await import("../src/services/queue.js"));
  ({ cass } = await import("../src/services/audit.js"));
  app = (await import("../src/app.js")).createApp();
  const org = await Organization.create({
    name: "Lab test",
    code: "L" + crypto.randomUUID(),
  });
  const hash = await bcrypt.hash("Image-lab-test-password!", 4);
  for (const role of ["ADMIN", "ISSUER", "HOLDER", "MANAGER"]) {
    people[role] = await User.create({
      email: crypto.randomUUID() + "@test.invalid",
      name: "Lab " + role,
      role,
      passwordHash: hash,
      active: true,
      organizationId: ["ISSUER", "MANAGER"].includes(role) ? org.id : null,
    });
    const agent = request.agent(app);
    const pre = await agent.get("/api/v1/auth/csrf");
    const response = await agent
      .post("/api/v1/auth/login")
      .set("Origin", env.origin)
      .set("X-CSRF-Token", pre.body.data.csrfToken)
      .send({
        email: people[role].email,
        password: "Image-lab-test-password!",
      });
    assert.equal(response.status, 200);
    clients[role] = agent;
    tokens[role] = response.body.data.csrfToken;
  }
});
after(async () => {
  if (!enabled) return;
  await ekycQueue?.close();
  await redis?.quit();
  await cass?.shutdown();
  await db?.close();
  if (ai) await new Promise((resolve) => ai.close(resolve));
});
const check = (name, fn) => test(name, { skip: !enabled }, fn);
check(
  "all authenticated roles access training, anonymous and missing CSRF are blocked",
  async () => {
    assert.equal(
      (await request(app).get("/api/v1/images/lab/mechanisms")).status,
      401,
    );
    for (const role of ["ADMIN", "ISSUER", "HOLDER", "MANAGER"]) {
      assert.equal(
        (await call(role, "get", "/images/lab/mechanisms")).status,
        200,
      );
      const r = await call(role, "post", "/images/lab")
        .field("mechanism", "grayscale")
        .attach("file", Buffer.from("test proxy only"), {
          filename: "label.png",
          contentType: "image/png",
        });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.data.steps.length, 1);
    }
    assert.equal(
      (
        await clients.HOLDER.post("/api/v1/images/lab")
          .field("mechanism", "grayscale")
          .attach("file", Buffer.from("x"), "x.png")
      ).status,
      403,
    );
  },
);
check(
  "invalid mechanism, mime and unrelated reference are rejected before AI inference",
  async () => {
    const before = aiRequests;
    assert.equal(
      (
        await call("HOLDER", "post", "/images/lab")
          .field("mechanism", "no-such")
          .attach("file", Buffer.from("x"), "x.png")
      ).status,
      422,
    );
    assert.equal(
      (
        await call("HOLDER", "post", "/images/lab")
          .field("mechanism", "median")
          .attach("file", Buffer.from("x"), "x.pdf")
      ).status,
      422,
    );
    assert.equal(
      (await call("HOLDER", "post", "/images/lab").field("mechanism", "median"))
        .status,
      422,
    );
    assert.equal(
      (
        await call("HOLDER", "post", "/images/lab")
          .field("mechanism", "median")
          .attach("file", Buffer.from("x"), "x.png")
          .attach("reference", Buffer.from("x"), "r.png")
      ).status,
      422,
    );
    assert.equal(aiRequests, before);
  },
);
check(
  "face supports an optional second image and maps AI errors usefully",
  async () => {
    let r = await call("HOLDER", "post", "/images/lab")
      .field("mechanism", "face")
      .attach("file", Buffer.from("x"), "x.png")
      .attach("reference", Buffer.from("y"), "y.png");
    assert.equal(r.status, 200);
    r = await call("HOLDER", "post", "/images/lab")
      .field("mechanism", "clahe")
      .attach("file", Buffer.from("x"), "x.png");
    assert.equal(r.status, 503);
    assert.equal(r.body.error.code, "IMAGE_LAB_FACE_MODEL_UNAVAILABLE");
  },
);
check(
  "training never creates clinical records, products, eKYC jobs or changes status",
  async () => {
    assert.equal(await Record.count(), 0);
    assert.equal(await MedicalProduct.count(), 0);
    assert.equal(await EkycJob.count(), 0);
    const holder = await User.findByPk(people.HOLDER.id);
    assert.equal(holder.ekycStatus, "UNVERIFIED");
  },
);

test(
  "real Node API forwards image to FastAPI and receives actual OpenCV intermediate PNGs",
  { skip: !enabled || !process.env.IMAGE_LAB_PYTHON },
  async () => {
    const probe = http.createServer();
    await new Promise((resolve) => probe.listen(0, "127.0.0.1", resolve));
    const port = probe.address().port;
    await new Promise((resolve) => probe.close(resolve));
    const child = spawn(
      process.env.IMAGE_LAB_PYTHON,
      [
        "-m",
        "uvicorn",
        "main:app",
        "--app-dir",
        "ai_medical_service",
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
        "--no-access-log",
      ],
      { env: process.env, stdio: ["ignore", "ignore", "pipe"] },
    );
    let errors = "";
    child.stderr.on("data", (chunk) => {
      errors = (errors + chunk).slice(-3000);
    });
    const previous = env.ai;
    try {
      let ready = false;
      for (let i = 0; i < 100; i++) {
        if (child.exitCode !== null)
          throw new Error("FastAPI failed: " + errors);
        try {
          const response = await fetch(`http://127.0.0.1:${port}/health`);
          if (response.ok) {
            ready = true;
            break;
          }
        } catch {}
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      assert.ok(ready, "FastAPI startup timed out");
      env.ai = `http://127.0.0.1:${port}`;
      const image = readFileSync(
        new URL(
          "../../docs/image-lab/samples/nhan-thuoc-mau.png",
          import.meta.url,
        ),
      );
      const result = await call("HOLDER", "post", "/images/lab")
        .field("mechanism", "morphology")
        .attach("file", image, {
          filename: "label.png",
          contentType: "image/png",
        });
      assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.equal(result.body.data.steps.length, 8);
      const png = Buffer.from(
        result.body.data.steps[0].image.split(",")[1],
        "base64",
      );
      assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
      assert.equal(await Record.count(), 0);
      assert.equal(await EkycJob.count(), 0);
    } finally {
      env.ai = previous;
      const exited = once(child, "exit");
      child.kill("SIGTERM");
      await exited;
    }
  },
);
