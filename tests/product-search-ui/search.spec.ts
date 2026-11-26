import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
const analysis = JSON.parse(
  fs.readFileSync(
    path.resolve("tests/product-search-ui/fixtures/analysis.json"),
    "utf8",
  ),
);
const product = {
  id: "11111111-1111-4111-8111-111111111111",
  organizationId: "22222222-2222-4222-8222-222222222222",
  code: "TH001",
  name: "Paracetamol 500 mg",
  unit: "Hộp",
  quantity: 10,
  price: "20000",
  description: "Mẫu thử nghiệm",
  createdAt: "2026-11-13T00:00:00Z",
  updatedAt: "2026-11-13T00:00:00Z",
};
test("Upload one photo, see seven real processing images, correct OCR and open product", async ({
  page,
}) => {
  let imageCalls = 0,
    textCalls = 0;
  await page.route("**/api/v1/**", async (route) => {
    const endpoint = new URL(route.request().url()).pathname.replace(
      "/api/v1",
      "",
    );
    const data = (value: any) => route.fulfill({ json: { data: value } });
    if (endpoint === "/auth/csrf") return data({ csrfToken: "test" });
    if (endpoint === "/auth/refresh")
      return data({
        csrfToken: "test",
        user: {
          id: "issuer",
          name: "Issuer",
          role: "ISSUER",
          organizationId: product.organizationId,
          ekycStatus: "APPROVED",
        },
      });
    if (endpoint === "/hospitals") return data([]);
    if (endpoint === "/blockchain/config")
      return data({ network: "Sepolia", chainId: 11155111 });
    if (endpoint === "/products")
      return data({ items: [product], total: 1, page: 1, pageSize: 10 });
    if (
      endpoint === "/products/search-image" ||
      endpoint === "/products/search-text"
    ) {
      if (endpoint.endsWith("image")) imageCalls++;
      else textCalls++;
      return data({
        catalogSize: 1,
        matches: [
          {
            product,
            score: 95,
            reasons: ["Tên có từ khớp"],
            matchedVariant: "Ảnh gốc",
          },
        ],
        warnings: ["Kiểm tra tên và hàm lượng."],
        ...(endpoint.endsWith("image") ? { analysis } : {}),
      });
    }
    if (endpoint === "/products/" + product.id) return data(product);
    return data({});
  });
  await page.goto("/products");
  const panel = page
    .locator("section,div")
    .filter({
      has: page.getByRole("heading", {
        name: "Tìm sản phẩm bằng ảnh có tên",
        exact: true,
      }),
    });
  await page
    .getByLabel("Ảnh nhãn PNG/JPEG, tối đa 5 MB")
    .setInputFiles("docs/product-label-search/nhan-paracetamol-hoi-mo.png");
  await page
    .getByRole("button", { name: "Làm rõ ảnh và tìm sản phẩm", exact: true })
    .click();
  await expect(page.getByRole("img", { name: /^Bước \d:/ })).toHaveCount(7);
  await expect(
    page.getByRole("heading", {
      name: "Bước 4: Tăng tương phản CLAHE",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByLabel("Chữ OCR / nhập tên hoặc mã để tìm")
    .fill("Paracetamol 500 mg");
  await page
    .getByRole("button", { name: "Tìm lại theo chữ đã kiểm tra" })
    .click();
  await expect.poll(() => textCalls).toBe(1);
  expect(imageCalls).toBe(1);
  await expect(page.getByRole("img", { name: /^Bước \d:/ })).toHaveCount(7);
  await page.getByRole("button", { name: "Xem sản phẩm", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
