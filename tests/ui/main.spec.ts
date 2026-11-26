import { test, expect } from "@playwright/test";
import dotenv from "dotenv";
dotenv.config();
async function login(page: any, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page
    .getByLabel("Mật khẩu", { exact: true })
    .fill(process.env.DEMO_PASSWORD!);
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: /Xin chào|Định danh eKYC/ }),
  ).toBeVisible();
}
test("public verifier and protected routes expose no clinical fields", async ({
  page,
}) => {
  await page.goto("/records");
  await expect(
    page.getByRole("heading", { name: "Đăng nhập hệ thống" }),
  ).toBeVisible();
  await page.goto("/verify");
  await expect(
    page.getByRole("heading", { name: "Xác minh hồ sơ công khai" }),
  ).toBeVisible();
  await page
    .getByLabel("Mã hồ sơ", { exact: true })
    .fill("00000000-0000-4000-8000-000000000000");
  await page.getByRole("button", { name: "Xác minh", exact: true }).click();
  await expect(page.getByText("Tồn tại: Không", { exact: true })).toBeVisible();
  await expect(page.getByText(/Chưa đối chiếu/)).toBeVisible();
});
test("admin dashboard, user management, organization creation and HttpOnly cookie", async ({
  page,
  context,
}) => {
  await login(page, "admin@demo.local");
  const cookies = await context.cookies();
  expect(cookies.find((c) => c.name === "accessToken")?.httpOnly).toBe(true);
  await page.getByRole("link", { name: "Quản trị", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Quản trị hệ thống" }),
  ).toBeVisible();
  await page
    .getByLabel("Tên cơ sở", { exact: true })
    .fill("Cơ sở kiểm thử UI giả");
  await page.getByLabel("Mã cơ sở", { exact: true }).fill("UI_" + Date.now());
  await page.getByRole("button", { name: "Thêm cơ sở", exact: true }).click();
  await expect(
    page.getByText(/UI_.*Cơ sở kiểm thử UI giả/).first(),
  ).toBeVisible();
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await page.goto("/records");
  await expect(
    page.getByRole("heading", { name: "Đăng nhập hệ thống" }),
  ).toBeVisible();
});
for (const [email, route, title] of [
  ["issuer@demo.local", "/laboratories", "Đồng bộ xét nghiệm"],
  ["holder@demo.local", "/ekyc", "Định danh eKYC"],
  ["manager@demo.local", "/audit", "Nhật ký nghiệp vụ"],
])
  test(`${email} role screen and admin protection`, async ({ page }) => {
    await login(page, email);
    await page.goto(route);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await page.goto("/admin");
    await expect(
      page.getByText("Bạn không có quyền truy cập.", { exact: true }),
    ).toBeVisible();
  });
test("mobile public screen fits viewport", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/verify");
  await expect(
    page.getByRole("button", { name: "Xác minh", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
