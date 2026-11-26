import { test, expect, type Page } from "@playwright/test";
const admin = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Quản trị thử nghiệm",
  role: "ADMIN",
  email: "admin@test.invalid",
  ekycStatus: "APPROVED",
};
async function authenticated(
  page: Page,
  user = admin,
  handler?: (
    path: string,
    route: any,
  ) => Promise<boolean | void> | boolean | void,
) {
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const data = (value: unknown) => route.fulfill({ json: { data: value } });
    if (handler && (await handler(path, route))) return;
    if (path === "/auth/csrf") return data({ csrfToken: "synthetic-csrf" });
    if (path === "/auth/refresh")
      return data({ user, csrfToken: "synthetic-csrf" });
    if (path === "/auth/me") return data(user);
    if (path === "/users") return data([admin]);
    if (["/hospitals", "/records", "/ekyc"].includes(path)) return data([]);
    return route.fulfill({
      status: 404,
      json: { error: { code: "NOT_FOUND" } },
    });
  });
}

test("login explains wrong password, missing account and disabled account", async ({
  page,
}) => {
  let code = "WRONG_PASSWORD";
  await page.route("**/api/v1/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/csrf"))
      return route.fulfill({ json: { data: { csrfToken: "test" } } });
    return route.fulfill({
      status: path.endsWith("/login") ? 401 : 401,
      json: {
        error: { code: path.endsWith("/login") ? code : "REFRESH_INVALID" },
      },
    });
  });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("user@test.invalid");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("wrong-password");
  for (const [error, text] of [
    ["WRONG_PASSWORD", "Mật khẩu không đúng"],
    ["ACCOUNT_NOT_FOUND", "Tài khoản không tồn tại"],
    ["ACCOUNT_DISABLED", "Tài khoản đã bị khóa"],
  ]) {
    code = error;
    await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
    await expect(page.getByRole("alert")).toContainText(text);
  }
});

for (const [code, text] of [
  ["USER_ID_EXISTS", "ID tài khoản đã tồn tại"],
  ["EMAIL_EXISTS", "Email này đã được sử dụng"],
  ["WALLET_EXISTS", "Địa chỉ ví này đã được gắn"],
]) {
  test(`admin sees conflict ${code}`, async ({ page }) => {
    await authenticated(page, admin, async (path, route) => {
      if (path === "/users" && route.request().method() === "POST") {
        await route.fulfill({ status: 409, json: { error: { code } } });
        return true;
      }
    });
    await page.goto("/admin");
    await page
      .getByLabel("Họ tên", { exact: true })
      .fill("Người dùng thử nghiệm");
    await page.getByLabel("Email", { exact: true }).fill("user@test.invalid");
    await page
      .getByLabel("Mật khẩu ban đầu (tối thiểu 12 ký tự)")
      .fill("Synthetic-password-123!");
    await page
      .getByRole("button", { name: "Cấp tài khoản", exact: true })
      .click();
    await expect(page.getByRole("alert")).toContainText(text);
  });
}

test("change password validates confirmation, displays current-password error then signs out", async ({
  page,
}) => {
  let posts = 0;
  await authenticated(page, admin, async (path, route) => {
    if (path === "/auth/change-password") {
      posts++;
      const body = route.request().postDataJSON();
      expect(body.newPassword).toBe("Synthetic-new-password-123!");
      if (posts === 1)
        await route.fulfill({
          status: 422,
          json: { error: { code: "CURRENT_PASSWORD_INCORRECT" } },
        });
      else
        await route.fulfill({
          json: { data: { changed: true, loginRequired: true } },
        });
      return true;
    }
  });
  await page.goto("/account/password");
  await page
    .getByLabel("Mật khẩu hiện tại", { exact: true })
    .fill("old-password");
  await page
    .getByLabel("Mật khẩu mới", { exact: true })
    .fill("Synthetic-new-password-123!");
  await page
    .getByLabel("Xác nhận mật khẩu mới", { exact: true })
    .fill("Mismatch-password-123!");
  await page.getByRole("button", { name: "Lưu mật khẩu mới" }).click();
  await expect(page.getByRole("alert")).toContainText("không khớp");
  expect(posts).toBe(0);
  await page
    .getByLabel("Xác nhận mật khẩu mới", { exact: true })
    .fill("Synthetic-new-password-123!");
  await page.getByRole("button", { name: "Lưu mật khẩu mới" }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Mật khẩu hiện tại không đúng",
  );
  await page.getByRole("button", { name: "Lưu mật khẩu mới" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("status")).toContainText(
    "Đổi mật khẩu thành công",
  );
  expect(posts).toBe(2);
});

test("file download refreshes an expired access token once and completes", async ({
  page,
}) => {
  let downloads = 0,
    refreshes = 0;
  const user = { ...admin, role: "HOLDER" };
  const id = "00000000-0000-4000-8000-000000000002";
  await authenticated(page, user, async (path, route) => {
    if (path === "/auth/refresh") {
      refreshes++;
      return;
    }
    if (path === `/records/${id}`) {
      await route.fulfill({
        json: {
          data: {
            id,
            ownerId: user.id,
            title: "Hồ sơ thử nghiệm",
            recordType: "MEDICAL",
            status: "ISSUED",
            entries: [],
          },
        },
      });
      return true;
    }
    if (path === `/consent/${id}`) {
      await route.fulfill({ json: { data: [] } });
      return true;
    }
    if (path === `/records/${id}/file`) {
      downloads++;
      if (downloads === 1)
        await route.fulfill({
          status: 401,
          json: { error: { code: "AUTH_REQUIRED" } },
        });
      else
        await route.fulfill({
          contentType: "application/pdf",
          body: "%PDF-1.4 synthetic",
        });
      return true;
    }
  });
  await page.goto(`/records/${id}`);
  const result = page.waitForEvent("download");
  await page.getByRole("button", { name: "Tải tài liệu đã giải mã" }).click();
  await result;
  expect(downloads).toBe(2);
  expect(refreshes).toBe(2);
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("transaction retry reconciles pending hash and releases a reverted hash", async ({
  page,
}) => {
  const operationId = "00000000-0000-4000-8000-000000000003";
  const key = `pending-tx:${admin.id}:${operationId}`;
  let code = "TRANSACTION_PENDING",
    confirmations = 0;
  await authenticated(page, admin, async (path, route) => {
    if (path === "/blockchain/config") {
      await route.fulfill({
        json: {
          data: {
            chainId: 31337,
            address: "0x1111111111111111111111111111111111111111",
          },
        },
      });
      return true;
    }
    if (path === "/blockchain/operations") {
      await route.fulfill({
        json: {
          data: [
            {
              id: operationId,
              chainId: 31337,
              kind: "ISSUE",
              status: "PREPARED",
              txHash: null,
            },
          ],
        },
      });
      return true;
    }
    if (path === `/blockchain/operations/${operationId}/confirm`) {
      confirmations++;
      await route.fulfill({ status: 409, json: { error: { code } } });
      return true;
    }
  });
  await page.goto("/transactions");
  await page.evaluate(
    ({ key }) => localStorage.setItem(key, "0x" + "a".repeat(64)),
    { key },
  );
  const retry = page.getByRole("button", { name: "Ký / thử lại", exact: true });
  await retry.click();
  await expect(page.getByRole("alert")).toContainText(
    "Giao dịch chưa được ghi nhận",
  );
  expect(
    await page.evaluate((key) => localStorage.getItem(key), key),
  ).toBeTruthy();
  code = "TRANSACTION_REVERTED";
  await retry.click();
  await expect(page.getByRole("alert")).toContainText(
    "Giao dịch bị blockchain từ chối",
  );
  expect(
    await page.evaluate((key) => localStorage.getItem(key), key),
  ).toBeNull();
  expect(confirmations).toBe(2);
  await retry.click();
  await expect(page.getByRole("alert")).toContainText("Vui lòng cài MetaMask");
});

test("wallet screen explains Sepolia and requires MetaMask", async ({
  page,
}) => {
  await authenticated(page, admin, async (path, route) => {
    if (path === "/blockchain/config") {
      await route.fulfill({
        json: {
          data: {
            network: "Sepolia",
            chainId: 11155111,
            address: "0x1111111111111111111111111111111111111111",
          },
        },
      });
      return true;
    }
  });
  await page.goto("/account/wallet");
  await expect(
    page.getByRole("heading", { name: "Liên kết ví thử nghiệm", exact: true }),
  ).toBeVisible();
  await page
    .getByLabel("Mật khẩu hiện tại", { exact: true })
    .fill("Test-password-123!");
  await page
    .getByRole("button", {
      name: "Liên kết ví MetaMask đang chọn",
      exact: true,
    })
    .click();
  await expect(page.getByRole("alert")).toContainText("Vui lòng cài MetaMask");
});
