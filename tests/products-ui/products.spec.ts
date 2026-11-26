import { test, expect, type Page } from "@playwright/test";
const org = "11111111-1111-4111-8111-111111111111";
const user = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Demo issuer",
  email: "issuer@test.invalid",
  role: "ISSUER",
  organizationId: org,
  wallet: null,
  ekycStatus: "APPROVED",
};
async function setup(page: Page, role = "ISSUER") {
  let rows = Array.from({ length: 16 }, (_, i) => ({
    id: `p${i}`,
    organizationId: org,
    code: `VT${String(i).padStart(2, "0")}`,
    name: `Vật tư ${i}`,
    quantity: 10,
    unit: "Hộp",
    price: "20000.00",
    description: "Mẫu",
    createdAt: "2026-11-08T10:00:00Z",
    updatedAt: "2026-11-08T10:00:00Z",
  }));
  let serial = 20;
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request(),
      url = new URL(req.url()),
      path = url.pathname.replace("/api/v1", "");
    const data = (v: any) => route.fulfill({ json: { data: v } });
    const body = req.postDataJSON?.bind(req);
    if (path === "/auth/csrf") return data({ csrfToken: "test" });
    if (path === "/auth/refresh")
      return data({ user: { ...user, role }, csrfToken: "test" });
    if (path === "/blockchain/config")
      return data({ network: "Sepolia", chainId: 11155111 });
    if (path === "/hospitals") return data([{ id: org, name: "Cơ sở Demo" }]);
    if (path === "/products" && req.method() === "GET") {
      const q = url.searchParams.get("q") || "",
        page = Number(url.searchParams.get("page") || 1),
        size = Number(url.searchParams.get("pageSize") || 10);
      const filtered = rows.filter((r) =>
        (r.code + r.name + r.description).includes(q),
      );
      return data({
        items: filtered.slice((page - 1) * size, page * size),
        total: filtered.length,
        page,
        pageSize: size,
      });
    }
    if (path === "/products" && req.method() === "POST") {
      const row = {
        ...body!(),
        id: "p" + serial++,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      rows.push(row);
      return data(row);
    }
    if (path === "/products/bulk-delete") {
      const ids = body!().ids;
      rows = rows.filter((r) => !ids.includes(r.id));
      return data({ count: ids.length });
    }
    if (path === "/products/copy") {
      const ids = body!().ids;
      const copies = rows
        .filter((r) => ids.includes(r.id))
        .map((r) => ({
          ...r,
          id: "p" + serial++,
          code: "COPY-" + serial,
          name: r.name + " (bản sao)",
        }));
      rows.push(...copies);
      return data(copies);
    }
    if (path === "/products/import") return data({ count: 2 });
    if (path === "/products/ocr")
      return data({ text: "Gạc y tế\n10 hộp", suggestedName: "Gạc y tế" });
    if (path === "/products/export")
      return route.fulfill({
        body: "code,name\nVT01,Gac",
        contentType: "text/csv",
      });
    if (path.startsWith("/products/") && req.method() === "PATCH") {
      expect(Object.keys(body!()).sort()).toEqual(
        [
          "organizationId",
          "code",
          "name",
          "quantity",
          "unit",
          "price",
          "description",
        ].sort(),
      );
      const id = path.split("/").pop();
      rows = rows.map((r) => (r.id === id ? { ...r, ...body!() } : r));
      return data(rows.find((r) => r.id === id));
    }
    if (path === "/records") return data([]);
    return data([]);
  });
}
test("create, edit, details and OCR review work without auto-saving", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/products");
  await expect(page.getByText("16 sản phẩm")).toBeVisible();
  await page.screenshot({
    path: "docs/products/giao-dien-san-pham.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Thêm sản phẩm", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Mã sản phẩm", { exact: true }).fill("VT-NEW");
  await dialog
    .getByLabel("Tên sản phẩm", { exact: true })
    .fill("Tên trước OCR");
  await dialog.locator("input[type=file][hidden]").setInputFiles({
    name: "label.png",
    mimeType: "image/png",
    buffer: Buffer.from("fake image for mocked OCR"),
  });
  await expect(dialog.getByText("Gạc y tế\n10 hộp")).toBeVisible();
  await expect(dialog.getByLabel("Tên sản phẩm", { exact: true })).toHaveValue(
    "Tên trước OCR",
  );
  await dialog.getByRole("button", { name: "Dùng gợi ý làm tên" }).click();
  await expect(dialog.getByLabel("Tên sản phẩm", { exact: true })).toHaveValue(
    "Gạc y tế",
  );
  await dialog
    .getByRole("button", { name: "Lưu sản phẩm", exact: true })
    .click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("status")).toContainText("Đã lưu");
  await page.getByLabel("Tìm theo mã, tên, mô tả").fill("VT-NEW");
  await page.getByRole("button", { name: "Tìm kiếm", exact: true }).click();
  const filteredRow = page
    .locator("tbody tr")
    .filter({ has: page.getByRole("cell", { name: "VT-NEW", exact: true }) });
  await expect(filteredRow).toHaveCount(1);
  await filteredRow
    .getByRole("button", { name: "Chi tiết", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toContainText("VT-NEW");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Sửa sản phẩm" })
    .click();
  await page
    .getByRole("dialog")
    .getByLabel("Tên sản phẩm", { exact: true })
    .fill("Gạc sửa");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Lưu sản phẩm" })
    .click();
  await expect(
    page.getByRole("cell", { name: "Gạc sửa", exact: true }),
  ).toBeVisible();
});
test("pagination, multi-copy and confirmed bulk delete", async ({ page }) => {
  await setup(page);
  await page.goto("/products");
  await expect(page.locator("tbody tr")).toHaveCount(10);
  await page.getByLabel("Số dòng mỗi trang").selectOption("15");
  await expect(page.locator("tbody tr")).toHaveCount(15);
  await page.getByRole("button", { name: "Sau", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.getByRole("button", { name: "Trước", exact: true }).click();
  await page.getByLabel("Chọn VT00", { exact: true }).check();
  await page.getByLabel("Chọn VT01", { exact: true }).check();
  await page.getByRole("button", { name: "Sao chép đã chọn (2)" }).click();
  await expect(page.getByRole("status")).toContainText("Đã sao chép 2");
  await page.getByLabel("Chọn VT00", { exact: true }).check();
  await page.getByLabel("Chọn VT01", { exact: true }).check();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Xóa đã chọn", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Đã xóa 2");
});
test("column preferences persist, shortcuts open forms, import and export work", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/products");
  await page.getByRole("button", { name: "Cấu hình cột" }).click();
  await page.getByRole("checkbox", { name: "Mô tả", exact: true }).check();
  await page.reload();
  await expect(
    page.getByRole("columnheader", { name: "Mô tả", exact: true }),
  ).toBeVisible();
  await page.locator("h1").click();
  await page.keyboard.press("Alt+Shift+N");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.locator('input[type=file][accept=".csv,.json"]').setInputFiles({
    name: "products.json",
    mimeType: "application/json",
    buffer: Buffer.from("[]"),
  });
  await expect(page.getByRole("status")).toContainText("Đã nhập 2");
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Xuất CSV (Excel)" }).click();
  expect((await download).suggestedFilename()).toBe("san-pham-y-te.csv");
});
test("holder cannot access product module", async ({ page }) => {
  await setup(page, "HOLDER");
  await page.goto("/products");
  await expect(
    page.getByRole("heading", { name: "Sản phẩm y tế", exact: true }),
  ).toBeHidden();
  await expect(
    page.getByRole("link", { name: "Sản phẩm y tế", exact: true }),
  ).toBeHidden();
});
