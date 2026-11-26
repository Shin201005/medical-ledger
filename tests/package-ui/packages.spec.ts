import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
const fixture = JSON.parse(
  fs.readFileSync(
    path.resolve("tests/package-ui/fixtures/packages.json"),
    "utf8",
  ),
);
const org = "22222222-2222-4222-8222-222222222222";
const product = {
  id: "11111111-1111-4111-8111-111111111111",
  organizationId: org,
  code: "TH001",
  name: "Paracetamol 500 mg",
  unit: "Hộp",
  quantity: 10,
  price: "20000",
  description: "Demo",
  createdAt: "2026-11-13T00:00:00Z",
  updatedAt: "2026-11-13T00:00:00Z",
};
test("Save a reference package, search without OCR, replace and remove it", async ({
  page,
}) => {
  let saved: any = null,
    uploads = 0,
    searches = 0;
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request(),
      endpoint = new URL(req.url()).pathname.replace("/api/v1", "");
    const data = (x: any) => route.fulfill({ json: { data: x } });
    if (endpoint === "/auth/csrf") return data({ csrfToken: "test" });
    if (endpoint === "/auth/refresh")
      return data({
        csrfToken: "test",
        user: {
          id: "issuer",
          name: "Issuer",
          role: "ISSUER",
          organizationId: org,
        },
      });
    if (endpoint === "/hospitals") return data([]);
    if (endpoint === "/products")
      return data({ items: [product], total: 1, page: 1, pageSize: 10 });
    if (endpoint === "/products/" + product.id + "/package-image") {
      if (req.method() === "PUT") {
        uploads++;
        saved = { productId: product.id, preview: fixture.red.preview };
        return data({ ...saved, steps: fixture.red.steps });
      }
      if (req.method() === "DELETE") {
        saved = null;
        return data({ removed: true });
      }
      return data(saved);
    }
    if (endpoint === "/products/" + product.id) return data(product);
    if (endpoint === "/products/search-package") {
      searches++;
      return data({
        catalogSize: 1,
        matches: [
          {
            product,
            preview: fixture.red.preview,
            score: 95,
            reasons: ["Màu và họa tiết khớp"],
          },
        ],
        warnings: ["Kiểm tra tên và hàm lượng."],
        analysis: { steps: fixture.query.steps },
      });
    }
    return data({});
  });
  await page.goto("/products");
  await page
    .locator(".product-table")
    .getByRole("button", { name: "Chi tiết", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByLabel("Chọn ảnh mẫu bao bì")
    .setInputFiles("docs/package-search/bao-bi-mau-red.png");
  await dialog.getByRole("button", { name: "Lưu ảnh mẫu bao bì" }).click();
  await expect(
    dialog.getByRole("img", { name: "Ảnh mẫu bao bì đang lưu" }),
  ).toBeVisible();
  expect(uploads).toBe(1);
  await dialog.getByRole("button", { name: "Đóng", exact: true }).click();
  await page
    .getByLabel("Chọn ảnh bao bì để tìm")
    .setInputFiles("docs/package-search/bao-bi-tim-hoi-mo.png");
  await page
    .getByRole("button", { name: "Tìm theo bao bì", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: product.name, exact: true }),
  ).toBeVisible();
  expect(searches).toBe(1);
  await page.getByText("Xem các bước so sánh bao bì", { exact: true }).click();
  await expect(page.getByRole("img", { name: /Bao bì bước/ })).toHaveCount(4);
  await page.getByRole("button", { name: "Xem sản phẩm", exact: true }).click();
  await dialog
    .getByLabel("Chọn ảnh mẫu bao bì")
    .setInputFiles("docs/package-search/bao-bi-mau-blue.png");
  await dialog.getByRole("button", { name: "Lưu ảnh mẫu bao bì" }).click();
  await expect.poll(() => uploads).toBe(2);
  page.once("dialog", (d) => d.accept());
  await dialog.getByRole("button", { name: "Xóa ảnh mẫu bao bì" }).click();
  await expect(
    dialog.getByRole("img", { name: "Ảnh mẫu bao bì đang lưu" }),
  ).toHaveCount(0);
});
for (const width of [1280, 1366, 1920, 390])
  test(`All seven account controls stay on one row at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await page.route("**/api/v1/**", async (route) => {
      const endpoint = new URL(route.request().url()).pathname.replace(
        "/api/v1",
        "",
      );
      const data = (x: any) => route.fulfill({ json: { data: x } });
      const admin = {
        id: "admin",
        name: "Quản trị",
        role: "ADMIN",
        email: "admin@test.invalid",
      };
      if (endpoint === "/auth/csrf") return data({ csrfToken: "test" });
      if (endpoint === "/auth/refresh")
        return data({ csrfToken: "test", user: admin });
      if (endpoint === "/users")
        return data([
          admin,
          {
            id: "issuer",
            name: "Bệnh viện có tên rất dài",
            role: "ISSUER",
            email: "benhvien@example.invalid",
            ekycStatus: "UNVERIFIED",
            active: true,
          },
        ]);
      if (endpoint === "/hospitals") return data([]);
      return data({});
    });
    await page.goto("/admin");
    const controls = page
      .locator(".account-row")
      .filter({ hasText: "benhvien@example.invalid" })
      .locator(".account-actions > button,.account-actions > select");
    await expect(controls).toHaveCount(7);
    const boxes = await controls.evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect();
        return {
          y: r.y,
          w: r.width,
          scroll: n.scrollWidth,
          client: n.clientWidth,
        };
      }),
    );
    expect(new Set(boxes.map((b) => Math.round(b.y))).size).toBe(1);
    expect(boxes.every((b) => b.w > 50 && b.scroll <= b.client + 1)).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    if (width === 1366)
      await page.screenshot({
        path: "docs/package-search/quan-ly-tai-khoan-1366.png",
        fullPage: true,
      });
  });
