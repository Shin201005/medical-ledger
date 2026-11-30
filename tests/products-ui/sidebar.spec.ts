import { test, expect } from "@playwright/test";
for (const viewport of [
  { width: 1366, height: 600 },
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
  { width: 844, height: 390 },
  { width: 390, height: 844 },
]) {
  test(`logout visible and usable at ${viewport.width}x${viewport.height}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.route("**/api/v1/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      let value: any = [];
      if (path.endsWith("/csrf")) value = { csrfToken: "test" };
      if (path.endsWith("/refresh"))
        value = {
          csrfToken: "test",
          user: {
            id: "admin-test",
            name: "Quản trị thử nghiệm",
            email: "admin@test.invalid",
            role: "ADMIN",
            organizationId: null,
          },
        };
      if (path.endsWith("/blockchain/config"))
        value = { network: "Sepolia", chainId: 11155111 };
      if (path.endsWith("/products"))
        value = { items: [], total: 0, page: 1, pageSize: 10 };
      return route.fulfill({ json: { data: value } });
    });
    await page.goto("/products");
    const logout = page.getByRole("button", { name: "Đăng xuất", exact: true });
    await expect(logout).toBeInViewport({ ratio: 1 });
    if (viewport.width > 600) {
      await page
        .getByRole("link", { name: "Liên kết ví / mạng", exact: true })
        .scrollIntoViewIfNeeded();
      await expect(logout).toBeInViewport({ ratio: 1 });
    }
    if (viewport.width === 1366)
      await page.screenshot({ path: "docs/products/sidebar-1366x600.png" });
    await logout.click();
    await expect(
      page.getByRole("button", { name: "Đăng nhập", exact: true }),
    ).toBeVisible();
  });
}
