import { test, expect, type Page } from "@playwright/test";
const first = "00000000-0000-4000-8000-000000000001";
const foreign = "00000000-0000-4000-8000-000000000002";
async function setup(page: Page, role = "HOLDER", mode = true, enabled = true) {
  const user = { id: "demo-user", email: "demo@test.invalid", name: "Demo", role, organizationId: role === "ISSUER" ? "clinic-a" : null };
  let enforced = mode;
  const items = [
    { id: first, organizationId: "clinic-a", organizationName: "Clinic A", code: "MED-A", name: "Paracetamol", quantity: 20, unit: "box", updatedAt: "2026-12-14T00:00:00Z" },
    { id: foreign, organizationId: "clinic-b", organizationName: "Clinic B", code: "MED-B", name: "Gauze", quantity: 30, unit: "box", updatedAt: "2026-12-14T00:00:00Z" },
  ];
  let writes = 0;
  const context = () => ({ enforced, realBusinessData: true, table: "medical_products", actor: user });
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname.replace("/api/v1", "");
    const method = req.method();
    const body = method === "GET" ? undefined : req.postDataJSON();
    const ok = (data: any) => route.fulfill({ json: { data } });
    const error = (status: number, code: string) => route.fulfill({ status, json: { error: { code } } });
    if (path === "/auth/csrf") return ok({ csrfToken: "demo-token" });
    if (path === "/auth/refresh") return ok({ user, csrfToken: "demo-token" });
    if (path === "/blockchain/config") return ok({});
    if (path.startsWith("/demo/authorization/business-products")) {
      if (!enabled) return error(404, "NOT_FOUND");
      if (method === "GET") return ok({ ...context(), items, total: items.length, page: 1, pageSize: 50 });
      expect(method).toBe("PATCH");
      if (!req.headers()["x-csrf-token"]) return error(403, "CSRF_FORBIDDEN");
      if (body?.role || body?.enforced !== undefined) return error(422, "VALIDATION_ERROR");
      const product = items.find((p) => path.endsWith(p.id));
      if (!product) return error(404, "PRODUCT_NOT_FOUND");
      if (enforced && !["ADMIN", "ISSUER"].includes(role)) return error(403, "DEMO_ROLE_FORBIDDEN");
      if (enforced && role !== "ADMIN" && product.organizationId !== user.organizationId) return error(403, "DEMO_SCOPE_FORBIDDEN");
      const before = { ...product };
      expect(Object.keys(body).sort()).toEqual(["name", "quantity"]);
      Object.assign(product, body); writes++;
      return ok({ ...context(), before, product });
    }
    if (path === "/products") { expect(method).toBe("GET"); return error(403, "ROLE_FORBIDDEN"); }
    return ok([]);
  });
  await page.goto("/authorization-lab");
  await expect(page.getByRole("heading", { name: "Demo phân quyền RBAC/ABAC", exact: true })).toBeVisible();
  return { setMode: (value: boolean) => { enforced = value; }, writes: () => writes };
}
const latest = (page: Page) => page.locator(".authz-result").first();
async function values(page: Page, quantity = "99") {
  await page.getByLabel("Tên muốn ghi vào DB", { exact: true }).fill("Changed in business table");
  await page.getByLabel("Số lượng muốn ghi vào DB", { exact: true }).fill(quantity);
}
for (const enforced of [false, true]) {
  test(`HOLDER writes business product; enforced=${enforced}`, async ({ page }) => {
    const backend = await setup(page, "HOLDER", enforced);
    await expect(page.getByTestId("authz-mode")).toContainText(`ENFORCED=${enforced}`);
    await values(page);
    await page.getByRole("button", { name: "HOLDER thử sửa sản phẩm thật", exact: true }).click();
    await expect(latest(page)).toContainText(`HTTP ${enforced ? 403 : 200}`);
    await expect(latest(page)).toContainText("Đúng kết quả dự kiến");
    await expect(page.getByTestId("db-product-quantity")).toHaveText(enforced ? "20" : "99");
    expect(backend.writes()).toBe(enforced ? 0 : 1);
    await page.reload();
    await expect(page.getByTestId("db-product-quantity")).toHaveText(enforced ? "20" : "99");
  });
  test(`ISSUER own/foreign products and URL tampering; enforced=${enforced}`, async ({ page }) => {
    await setup(page, "ISSUER", enforced);
    await values(page, "11");
    await page.getByRole("button", { name: "ISSUER thử sửa sản phẩm đã chọn", exact: true }).click();
    await expect(latest(page)).toContainText("HTTP 200");
    await page.getByLabel("Chọn sản phẩm nghiệp vụ").selectOption(foreign);
    await values(page);
    await page.getByRole("button", { name: "ISSUER thử sửa sản phẩm đã chọn", exact: true }).click();
    await expect(latest(page)).toContainText(`HTTP ${enforced ? 403 : 200}`);
    await values(page, "55");
    await page.getByRole("button", { name: "Thử URL enforced=false", exact: true }).click();
    await expect(latest(page)).toContainText(`HTTP ${enforced ? 403 : 200}`);
    await expect(page.getByTestId("db-product-quantity")).toHaveText(enforced ? "30" : "55");
  });
}
test("mode change preserves previous write and prevents a second HOLDER write", async ({ page }) => {
  const backend = await setup(page, "HOLDER", false);
  await values(page);
  await page.getByRole("button", { name: "HOLDER thử sửa sản phẩm thật", exact: true }).click();
  await expect(latest(page)).toContainText("HTTP 200");
  backend.setMode(true);
  await page.getByRole("button", { name: "Làm mới từ database", exact: true }).click();
  await expect(page.getByTestId("authz-mode")).toContainText("ENFORCED=true");
  await values(page, "44");
  await page.getByRole("button", { name: "HOLDER thử sửa sản phẩm thật", exact: true }).click();
  await expect(latest(page)).toContainText("HTTP 403");
  await expect(page.getByTestId("db-product-quantity")).toHaveText("99");
  expect(backend.writes()).toBe(1);
});
test("schema/CSRF boundaries do not write in vulnerable mode; mobile fits", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const backend = await setup(page, "HOLDER", false);
  for (const [label, status] of [["Gửi thêm role và enforced", 422], ["Gửi PATCH thiếu CSRF", 403], ["HOLDER thử API danh sách thông thường", 403]] as const) {
    await page.getByRole("button", { name: label, exact: true }).click();
    await expect(latest(page)).toContainText(`HTTP ${status}`);
    await expect(latest(page)).toContainText("Đúng kết quả dự kiến");
  }
  expect(backend.writes()).toBe(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.getByRole("button", { name: "Xóa kết quả trên màn hình", exact: true }).click();
  await expect(page.locator(".authz-result")).toHaveCount(0);
});
test("lab off/network error never fabricate successful DB results", async ({ page }) => {
  await setup(page, "HOLDER", true, false);
  await expect(page.getByRole("alert")).toContainText("DEMO_AUTHZ_ENABLED=true");
  await expect(page.getByRole("button", { name: "HOLDER thử sửa sản phẩm thật", exact: true })).toBeDisabled();
  await page.route("**/api/v1/demo/authorization/business-products**", (route) => route.abort());
  await page.getByRole("button", { name: "Làm mới từ database", exact: true }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expect(page.locator(".authz-result")).toHaveCount(0);
});
