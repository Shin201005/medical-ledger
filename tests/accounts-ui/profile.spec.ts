import { test, expect, type Page } from "@playwright/test";
const admin = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Admin test",
  email: "admin@test.invalid",
  role: "ADMIN",
  wallet: null,
  organizationId: null,
  ekycStatus: "UNVERIFIED",
};
const holder = {
  id: "00000000-0000-4000-8000-000000000002",
  name: "Nguyễn Minh Khoa",
  email: "holder@test.invalid",
  role: "HOLDER",
  wallet: null,
  organizationId: null,
  ekycStatus: "APPROVED",
  active: true,
  createdAt: "2026-11-01T10:00:00Z",
  profile: {
    kind: "PATIENT",
    insuranceId: "DN4010123456789",
    birthDate: "2002-08-15",
  },
};
async function mock(
  page: Page,
  who = admin,
  handler?: (path: string, route: any) => Promise<boolean>,
) {
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const data = (x: any) => route.fulfill({ json: { data: x } });
    if (handler && (await handler(path, route))) return;
    if (path === "/auth/csrf") return data({ csrfToken: "test" });
    if (path === "/auth/refresh") return data({ user: who, csrfToken: "test" });
    if (path === "/blockchain/config")
      return data({ network: "Sepolia", chainId: 11155111 });
    if (path === "/users") return data([admin, holder]);
    if (path === "/hospitals") return data([]);
    if (path === "/users/" + holder.id || path === "/auth/profile")
      return data(holder);
    return data([]);
  });
}
test("admin views and edits a user with identity and email fields", async ({
  page,
}) => {
  let changed: any;
  await mock(page, admin, async (path, route) => {
    if (
      path === "/users/" + holder.id &&
      route.request().method() === "PATCH"
    ) {
      changed = route.request().postDataJSON();
      await route.fulfill({
        json: { data: { ...holder, ...changed, ekycStatus: "UNVERIFIED" } },
      });
      return true;
    }
    return false;
  });
  await page.goto("/admin");
  const row = page.locator(".row").filter({ hasText: holder.email });
  await row.getByRole("button", { name: "Xem thông tin", exact: true }).click();
  await expect(page.getByLabel("Họ tên tài khoản")).toBeDisabled();
  await page.getByRole("button", { name: "Đóng thông tin" }).click();
  await row.getByRole("button", { name: "Sửa thông tin", exact: true }).click();
  await page.getByLabel("Họ tên tài khoản").fill("Nguyễn Minh Khoa mới");
  await page.getByLabel("Email tài khoản").fill("new@test.invalid");
  await page.getByLabel("Mã BHYT / CCCD đăng ký").fill("DN5010123456789");
  await page.getByRole("button", { name: "Lưu thông tin tài khoản" }).click();
  await expect(
    page.getByText(
      "Đã lưu thông tin. Người dùng đăng nhập lại bằng email mới nếu đã thay đổi.",
      { exact: true },
    ),
  ).toBeVisible();
  expect(changed.name).toBe("Nguyễn Minh Khoa mới");
  expect(changed.email).toBe("new@test.invalid");
  expect(changed.insuranceId).toBe("DN5010123456789");
  expect(changed.wallet).toBeUndefined();
});
test("own account edit checks password, displays duplicate error, then signs out on save", async ({
  page,
}) => {
  let failure = true;
  await mock(page, holder, async (path, route) => {
    if (path === "/auth/profile" && route.request().method() === "PATCH") {
      const body = route.request().postDataJSON();
      expect(body.currentPassword).toBe("Current-password-123!");
      expect(body.role).toBeUndefined();
      await route.fulfill(
        failure
          ? { status: 409, json: { error: { code: "EMAIL_EXISTS" } } }
          : { json: { data: { ...holder, ...body } } },
      );
      return true;
    }
    return false;
  });
  await page.goto("/account/profile");
  await expect(page.getByLabel("Mã BHYT / CCCD đăng ký")).toBeEnabled();
  await expect(page.getByLabel("Ngày sinh đăng ký")).toBeEnabled();
  await page.getByLabel("Mã BHYT / CCCD đăng ký").fill("DN6010123456789");
  await page.getByLabel("Ngày sinh đăng ký").fill("2001-05-20");
  await page.getByLabel("Email tài khoản").fill("taken@test.invalid");
  await page
    .getByLabel("Mật khẩu hiện tại để lưu thông tin")
    .fill("Current-password-123!");
  await page.getByRole("button", { name: "Lưu thông tin tài khoản" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Email này đã được sử dụng",
  );
  failure = false;
  await page.getByLabel("Email tài khoản").fill("free@test.invalid");
  await page.getByRole("button", { name: "Lưu thông tin tài khoản" }).click();
  await expect(
    page.getByRole("button", { name: "Đăng nhập", exact: true }),
  ).toBeVisible();
});
test("pending eKYC error is explained without losing edit form", async ({
  page,
}) => {
  await mock(page, admin, async (path, route) => {
    if (
      path === "/users/" + holder.id &&
      route.request().method() === "PATCH"
    ) {
      await route.fulfill({
        status: 409,
        json: { error: { code: "IDENTITY_EDIT_PENDING" } },
      });
      return true;
    }
    return false;
  });
  await page.goto("/admin");
  await page
    .locator(".row")
    .filter({ hasText: holder.email })
    .getByRole("button", { name: "Sửa thông tin", exact: true })
    .click();
  await page.getByLabel("Họ tên tài khoản").fill("Changed");
  await page.getByRole("button", { name: "Lưu thông tin tài khoản" }).click();
  await expect(page.getByRole("alert")).toContainText("chờ xử lý/xét duyệt");
  await expect(page.getByLabel("Họ tên tài khoản")).toHaveValue("Changed");
});
