import fs from "node:fs";
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import http from "node:http";
import request from "supertest";
import bcrypt from "bcryptjs";
const enabled = process.env.RUN_PRODUCT_INTEGRATION === "true";
let db,
  Product,
  User,
  Organization,
  Audit,
  Session,
  app,
  env,
  redis,
  ekycQueue,
  cass,
  ai;
const users = {},
  clients = {},
  tokens = {};
let org, other, productId, foreignId;
function send(who, method, path) {
  return clients[who][method]("/api/v1" + path)
    .set("Origin", env.origin)
    .set("X-CSRF-Token", tokens[who]);
}
before(async () => {
  if (!enabled) return;
  ai = http.createServer((req, res) => {
    if (
      req.url === "/api/products/package-descriptor" &&
      req.headers["x-service-token"] === process.env.AI_SERVICE_TOKEN
    ) {
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify(
          JSON.parse(
            fs.readFileSync(
              new URL(
                "../../tests/package-ui/fixtures/packages.json",
                import.meta.url,
              ),
            ),
          ).red,
        ),
      );
      return;
    }

    if (
      req.url === "/api/products/search-label" &&
      req.headers["x-service-token"] === process.env.AI_SERVICE_TOKEN
    ) {
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          steps: [],
          variants: [{ name: "Ảnh gốc", text: "Gạc y tế" }],
        }),
      );
      return;
    }
    if (
      req.url === "/api/products/ocr" &&
      req.headers["x-service-token"] === process.env.AI_SERVICE_TOKEN
    ) {
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({ text: "Gạc y tế\n10 hộp", suggestedName: "Gạc y tế" }),
      );
    } else {
      res.statusCode = 401;
      res.end();
    }
  });
  await new Promise((resolve) => ai.listen(0, "127.0.0.1", resolve));
  process.env.AI_URL = `http://127.0.0.1:${ai.address().port}`;
  ({
    db,
    MedicalProduct: Product,
    User,
    Organization,
    Audit,
    Session,
  } = await import("../src/config/db.js"));
  ({ env } = await import("../src/config/env.js"));
  ({ redis, ekycQueue } = await import("../src/services/queue.js"));
  ({ cass } = await import("../src/services/audit.js"));
  app = (await import("../src/app.js")).createApp();
  org = await Organization.create({
    name: "Products A",
    code: "P" + crypto.randomUUID(),
  });
  other = await Organization.create({
    name: "Products B",
    code: "P" + crypto.randomUUID(),
  });
  const passwordHash = await bcrypt.hash("Product-test-password-123!", 4);
  for (const [name, role, organizationId] of [
    ["admin", "ADMIN", null],
    ["issuer", "ISSUER", org.id],
    ["outsider", "ISSUER", other.id],
    ["holder", "HOLDER", null],
    ["manager", "MANAGER", org.id],
  ]) {
    users[name] = await User.create({
      email: crypto.randomUUID() + "@test.invalid",
      name,
      role,
      organizationId,
      passwordHash,
      active: true,
    });
    const agent = request.agent(app);
    const pre = await agent.get("/api/v1/auth/csrf");
    const login = await agent
      .post("/api/v1/auth/login")
      .set("Origin", env.origin)
      .set("X-CSRF-Token", pre.body.data.csrfToken)
      .send({
        email: users[name].email,
        password: "Product-test-password-123!",
      });
    assert.equal(login.status, 200);
    clients[name] = agent;
    tokens[name] = login.body.data.csrfToken;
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
const payload = (code = "P001") => ({
  organizationId: org.id,
  code,
  name: "Gạc y tế",
  quantity: 12,
  unit: "Hộp",
  price: "12.50",
  description: "Mẫu thử",
});
const integration = (name, fn) => test(name, { skip: !enabled }, fn);
integration("roles, anonymous access and CSRF are enforced", async () => {
  for (const who of ["holder", "manager"])
    assert.equal((await send(who, "get", "/products")).status, 403);
  assert.equal((await request(app).get("/api/v1/products")).status, 401);
  assert.equal(
    (await clients.issuer.post("/api/v1/products").send(payload())).status,
    403,
  );
});
integration(
  "issuer creates, details and updates exact decimals within own scope",
  async () => {
    let r = await send("issuer", "post", "/products").send(payload());
    assert.equal(r.status, 201, JSON.stringify(r.body));
    productId = r.body.data.id;
    assert.equal(r.body.data.price, "12.50");
    r = await send("issuer", "patch", "/products/" + productId).send({
      ...payload(),
      price: "25.99",
      quantity: 20,
    });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.price, "25.99");
    assert.equal(
      (await send("issuer", "get", "/products/" + productId)).status,
      200,
    );
    assert.equal(
      (await send("issuer", "post", "/products").send(payload())).status,
      409,
    );
  },
);
integration(
  "foreign organization IDs cannot be read, changed, copied or partially deleted",
  async () => {
    let r = await send("outsider", "post", "/products").send({
      ...payload("OTHER"),
      organizationId: other.id,
    });
    assert.equal(r.status, 201);
    foreignId = r.body.data.id;
    for (const method of ["get", "delete"])
      assert.equal(
        (await send("issuer", method, "/products/" + foreignId)).status,
        404,
      );
    assert.equal(
      (await send("issuer", "patch", "/products/" + foreignId).send(payload()))
        .status,
      404,
    );
    assert.equal(
      (
        await send("issuer", "post", "/products").send({
          ...payload("BAD"),
          organizationId: other.id,
        })
      ).status,
      403,
    );
    for (const path of ["/products/copy", "/products/bulk-delete"])
      assert.equal(
        (
          await send("issuer", "post", path).send({
            ids: [productId, foreignId],
          })
        ).status,
        404,
      );
    assert.ok(await Product.findByPk(productId));
    assert.equal(
      (await send("issuer", "get", `/products?organizationId=${other.id}`))
        .status,
      403,
    );
  },
);
integration("pagination 10/15, search and scoped exports work", async () => {
  for (let i = 0; i < 16; i++)
    await Product.create({ ...payload("PAGE" + i), id: crypto.randomUUID() });
  let r = await send("issuer", "get", "/products?page=1&pageSize=10");
  assert.equal(r.body.data.items.length, 10);
  assert.equal(r.body.data.total, 17);
  r = await send("issuer", "get", "/products?page=2&pageSize=15");
  assert.equal(r.body.data.items.length, 2);
  assert.equal(
    (await send("issuer", "get", "/products?pageSize=1000")).status,
    422,
  );
  r = await send("issuer", "get", "/products?q=P001");
  assert.equal(r.body.data.total, 1);
  r = await send("issuer", "get", "/products/export?format=json");
  assert.equal(r.status, 200);
  assert.ok(r.body.every((p) => p.organizationId === org.id));
  assert.equal(
    (await send("admin", "get", "/products?organizationId=" + other.id)).body
      .data.total,
    1,
  );
});
integration(
  "single and multi-copy create fresh IDs/codes and timestamps",
  async () => {
    const r = await send("issuer", "post", "/products/copy").send({
      ids: [productId],
    });
    assert.equal(r.status, 201);
    assert.notEqual(r.body.data[0].code, "P001");
    assert.notEqual(r.body.data[0].id, productId);
    const ids = (
      await Product.findAll({ where: { organizationId: org.id }, limit: 2 })
    ).map((p) => p.id);
    const many = await send("issuer", "post", "/products/copy").send({ ids });
    assert.equal(many.status, 201);
    assert.equal(many.body.data.length, 2);
  },
);
integration(
  "import is atomic, enforces scope and protects internal fields",
  async () => {
    const rows = [payload("IMP1"), payload("IMP2")];
    let r = await send("issuer", "post", "/products/import").attach(
      "file",
      Buffer.from(JSON.stringify(rows)),
      "products.json",
    );
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal(r.body.data.count, 2);
    const before = await Product.count();
    r = await send("issuer", "post", "/products/import").attach(
      "file",
      Buffer.from(JSON.stringify([payload("SHOULDROLLBACK"), payload("IMP1")])),
      "products.json",
    );
    assert.equal(r.status, 409);
    assert.equal(await Product.count(), before);
    r = await send("issuer", "post", "/products/import").attach(
      "file",
      Buffer.from(
        JSON.stringify([{ ...payload("HACK"), organizationId: other.id }]),
      ),
      "products.json",
    );
    assert.equal(r.status, 403);
    r = await send("issuer", "post", "/products/import").attach(
      "file",
      Buffer.from(
        JSON.stringify([{ ...payload("HACK"), id: crypto.randomUUID() }]),
      ),
      "products.json",
    );
    assert.equal(r.status, 422);
    r = await send("issuer", "post", "/products/import").attach(
      "file",
      Buffer.from(
        'code,name,quantity,unit,price,description\nCSV1,"Gạc, mẫu",5,Hộp,100.25,"Dòng 1\nDòng 2"',
      ),
      "products.csv",
    );
    assert.equal(r.status, 201, JSON.stringify(r.body));
  },
);
integration(
  "soft delete hides products but preserves code and audit evidence",
  async () => {
    let r = await send("issuer", "delete", "/products/" + productId);
    assert.equal(r.status, 200);
    assert.equal(
      (await send("issuer", "get", "/products/" + productId)).status,
      404,
    );
    assert.ok(
      (await Product.findByPk(productId, { paranoid: false })).deletedAt,
    );
    assert.equal(
      (await send("issuer", "post", "/products").send(payload())).status,
      409,
    );
    const ids = (
      await Product.findAll({ where: { organizationId: org.id }, limit: 2 })
    ).map((p) => p.id);
    r = await send("issuer", "post", "/products/bulk-delete").send({ ids });
    assert.equal(r.status, 200);
    assert.equal(r.body.data.count, 2);
    assert.ok(
      (await Audit.count({
        where: { actorId: users.issuer.id, action: "PRODUCT_DELETED" },
      })) >= 2,
    );
  },
);
integration(
  "OCR proxy authenticates to AI, returns suggestions and never creates a product",
  async () => {
    const before = await Product.count();
    const r = await send("issuer", "post", "/products/ocr").attach(
      "file",
      Buffer.from("synthetic image handled by mock service"),
      { filename: "label.png", contentType: "image/png" },
    );
    assert.equal(r.status, 200);
    assert.equal(r.body.data.suggestedName, "Gạc y tế");
    assert.equal(await Product.count(), before);
    assert.equal(
      (
        await send("issuer", "post", "/products/ocr").attach(
          "file",
          Buffer.from("x"),
          "label.pdf",
        )
      ).status,
      422,
    );
  },
);

integration(
  "invalid input, malformed import and duplicate bulk IDs cannot mutate data",
  async () => {
    const before = await Product.count();
    for (const body of [
      { ...payload("INVALID"), quantity: -1 },
      { ...payload("INVALID"), price: "1.234" },
      { ...payload("INVALID"), id: crypto.randomUUID() },
    ])
      assert.equal(
        (await send("issuer", "post", "/products").send(body)).status,
        422,
      );
    assert.equal(
      (await send("issuer", "get", "/products/not-a-uuid")).status,
      422,
    );
    assert.equal(
      (
        await send("issuer", "post", "/products/import").attach(
          "file",
          Buffer.from("{bad"),
          "x.json",
        )
      ).status,
      422,
    );
    assert.equal(
      (
        await send("issuer", "post", "/products/copy").send({
          ids: [foreignId, foreignId],
        })
      ).status,
      422,
    );
    assert.equal(await Product.count(), before);
    assert.equal(
      (await send("issuer", "get", "/products?q=%25")).body.data.total,
      0,
    );
  },
);

integration(
  "label search enforces scope, roles and leaves products unchanged",
  async () => {
    const before = await Product.count();
    const body = { text: "Gạc y tế" };
    const own = await send("issuer", "post", "/products/search-text").send(
      body,
    );
    assert.equal(own.status, 200);
    assert.ok(own.body.data.matches.length > 0);
    assert.ok(
      own.body.data.matches.every((m) => m.product.organizationId === org.id),
    );
    assert.equal(
      (
        await send("issuer", "post", "/products/search-text").send({
          ...body,
          organizationId: other.id,
        })
      ).status,
      403,
    );
    for (const who of ["holder", "manager"])
      assert.equal(
        (await send(who, "post", "/products/search-text").send(body)).status,
        403,
      );
    assert.equal(
      (await clients.issuer.post("/api/v1/products/search-text").send(body))
        .status,
      403,
    );
    const image = await send("issuer", "post", "/products/search-image").attach(
      "file",
      Buffer.from("mock AI handles image bytes"),
      { filename: "label.png", contentType: "image/png" },
    );
    assert.equal(image.status, 200);
    assert.ok(image.body.data.matches.length > 0);
    assert.ok(
      image.body.data.matches.every((m) => m.product.organizationId === org.id),
    );
    assert.equal(
      (
        await send("issuer", "post", "/products/search-image")
          .field("organizationId", other.id)
          .attach("file", Buffer.from("x"), {
            filename: "x.png",
            contentType: "image/png",
          })
      ).status,
      403,
    );
    assert.equal(
      (
        await send("issuer", "post", "/products/search-text").send({
          text: " ",
        })
      ).status,
      422,
    );
    assert.equal(await Product.count(), before);
  },
);

integration(
  "package image upload persists, replaces, scopes searches and deletes",
  async () => {
    const create = await send("issuer", "post", "/products").send(
      payload("PACKAGE-TEST"),
    );
    assert.equal(create.status, 201);
    const id = create.body.data.id;
    const path = "/products/" + id + "/package-image";
    const attach = (req) =>
      req.attach("file", Buffer.from("AI mock descriptor"), {
        filename: "package.png",
        contentType: "image/png",
      });
    assert.equal((await send("issuer", "get", path)).body.data, null);
    assert.equal((await attach(send("issuer", "put", path))).status, 200);
    const read = await send("issuer", "get", path);
    assert.match(read.body.data.preview, /^data:image\/jpeg;base64,/);
    assert.equal(read.body.data.descriptor, undefined);
    const { ProductPackageImage } = await import("../src/config/db.js");
    assert.equal(
      await ProductPackageImage.count({ where: { productId: id } }),
      1,
    );
    assert.equal((await attach(send("issuer", "put", path))).status, 200);
    assert.equal(
      await ProductPackageImage.count({ where: { productId: id } }),
      1,
    );
    for (const method of ["get", "delete"])
      assert.equal((await send("outsider", method, path)).status, 404);
    assert.equal((await attach(send("outsider", "put", path))).status, 404);
    assert.equal((await attach(send("holder", "put", path))).status, 403);
    assert.equal((await clients.issuer.put("/api/v1" + path)).status, 403);
    const hits = await attach(
      send("issuer", "post", "/products/search-package"),
    );
    assert.equal(hits.status, 200);
    assert.equal(hits.body.data.matches[0].product.id, id);
    assert.equal(hits.body.data.matches[0].score, 100);
    const foreign = await attach(
      send("outsider", "post", "/products/search-package"),
    );
    assert.equal(foreign.status, 200);
    assert.equal(foreign.body.data.matches.length, 0);
    const forbidden = await attach(
      send("issuer", "post", "/products/search-package").field(
        "organizationId",
        other.id,
      ),
    );
    assert.equal(forbidden.status, 403);
    assert.equal((await send("issuer", "delete", path)).status, 200);
    assert.equal((await send("issuer", "get", path)).body.data, null);
    assert.ok(await Product.findByPk(id));
  },
);
