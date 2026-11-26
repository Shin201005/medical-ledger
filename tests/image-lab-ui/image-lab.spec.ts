import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
const catalog = JSON.parse(
  fs.readFileSync(
    path.resolve("tests/image-lab-ui/fixtures/catalog.json"),
    "utf-8",
  ),
);
const results = JSON.parse(
  fs.readFileSync(
    path.resolve("tests/image-lab-ui/fixtures/results.json"),
    "utf-8",
  ),
);
const sample = path.resolve("docs/image-lab/samples/nhan-thuoc-mau.png");
const portrait = path.resolve("docs/image-lab/samples/chan-dung-gia-lap.png");
async function setup(page: Page, role = "ISSUER", fail = false) {
  const user = {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Người học thử nghiệm",
    role,
    email: "student@test.invalid",
    ekycStatus: "UNVERIFIED",
  };
  await page.route("**/api/v1/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname.replace("/api/v1", "");
    const data = (v: any) => route.fulfill({ json: { data: v } });
    if (path === "/auth/csrf") return data({ csrfToken: "test" });
    if (path === "/auth/refresh") return data({ user, csrfToken: "test" });
    if (path === "/blockchain/config")
      return data({ network: "Sepolia", chainId: 11155111 });
    if (path === "/images/lab/mechanisms") return data(catalog);
    if (path === "/images/lab") {
      expect(req.headers()["content-type"]).toContain("multipart/form-data");
      const body = req.postDataBuffer()!.toString("latin1");
      const match = body.match(/name="mechanism"\r\n\r\n([^\r]+)/);
      expect(match).toBeTruthy();
      const mechanism = match![1];
      if (fail)
        return route.fulfill({
          status: 503,
          json: { error: { code: "IMAGE_LAB_UNAVAILABLE" } },
        });
      if (mechanism === "face" && body.includes('name="reference"')) {
        const result = structuredClone(results.face);
        result.warnings = ["Hai ảnh đang được thực hành; không cập nhật eKYC."];
        result.summary = {
          referenceProvided: true,
          comparisonPerformed: false,
        };
        return data(result);
      }
      return data(results[mechanism]);
    }
    return data([]);
  });
}
test("all 15 mechanisms show actual intermediate PNGs and explanations", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/image-lab");
  await expect(page.getByLabel("Cơ chế xử lý").locator("option")).toHaveCount(
    15,
  );
  await page.getByLabel("Ảnh đầu vào", { exact: true }).setInputFiles(sample);
  for (const item of catalog) {
    await page.getByLabel("Cơ chế xử lý").selectOption(item.id);
    if (item.id === "face")
      await page
        .getByLabel("Ảnh đầu vào", { exact: true })
        .setInputFiles(portrait);
    await page
      .getByRole("button", { name: "Xử lý và xem từng bước", exact: true })
      .click();
    await expect(page.locator(".lab-step")).toHaveCount(
      results[item.id].steps.length,
    );
    const first = page.locator(".lab-step").first();
    await expect(first.locator("img")).toBeVisible();
    await expect
      .poll(() =>
        first
          .locator("img")
          .evaluate((img: HTMLImageElement) => img.naturalWidth),
      )
      .toBeGreaterThan(0);
    await expect(first.getByText("Ảnh đầu vào độc lập")).toBeVisible();
  }
});
test("step-by-step navigation, code, download and clearing results work", async ({
  page,
}) => {
  await setup(page);
  await page.goto("/image-lab");
  await page.getByLabel("Cơ chế xử lý").selectOption("morphology");
  await page.getByLabel("Ảnh đầu vào", { exact: true }).setInputFiles(sample);
  await page
    .getByRole("button", { name: "Xử lý và xem từng bước", exact: true })
    .click();
  await expect(page.locator(".lab-step")).toHaveCount(8);
  await page.screenshot({
    path: "docs/image-lab/frontend-morphology.png",
    fullPage: true,
  });
  await page.getByLabel("Chế độ xem", { exact: true }).selectOption("single");
  await expect(page.locator(".lab-step")).toHaveCount(1);
  await page.getByRole("button", { name: "Bước sau", exact: true }).click();
  await expect(page.locator(".lab-step h2")).toHaveText("Chuyển sang ảnh xám");
  await page.getByRole("checkbox", { name: "Hiện lệnh xử lý" }).check();
  await expect(page.locator(".lab-code")).toContainText("cvtColor");
  const downloaded = page.waitForEvent("download");
  await page.getByRole("link", { name: "Tải ảnh bước 2", exact: true }).click();
  expect((await downloaded).suggestedFilename()).toBe("morphology-buoc-02.png");
  await page.getByLabel("Chọn bước xử lý").selectOption("7");
  await expect(page.locator(".lab-step h2")).toContainText("Đóng");
  await expect(
    page.getByRole("button", { name: "Bước sau", exact: true }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Xóa kết quả trên màn hình" }).click();
  await expect(page.locator(".lab-step")).toHaveCount(0);
});
test("face accepts optional reference; ordinary roles can open learning page", async ({
  page,
}) => {
  await setup(page, "HOLDER");
  await page.goto("/image-lab");
  await page.getByLabel("Cơ chế xử lý").selectOption("face");
  await page.getByLabel("Ảnh đầu vào", { exact: true }).setInputFiles(portrait);
  await page
    .getByLabel("Ảnh khuôn mặt đối chiếu", { exact: true })
    .setInputFiles(portrait);
  await page
    .getByRole("button", { name: "Xử lý và xem từng bước", exact: true })
    .click();
  await expect(
    page.getByText("Hai ảnh đang được thực hành; không cập nhật eKYC.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Đăng xuất", exact: true }),
  ).toBeInViewport({ ratio: 1 });
});
test("invalid files and service failures have actionable errors", async ({
  page,
}) => {
  await setup(page, "ISSUER", true);
  await page.goto("/image-lab");
  await page.getByLabel("Ảnh đầu vào", { exact: true }).setInputFiles({
    name: "wrong.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("bad"),
  });
  await expect(page.getByRole("alert")).toContainText("PNG/JPEG");
  await page.getByLabel("Ảnh đầu vào", { exact: true }).setInputFiles(sample);
  await page
    .getByRole("button", { name: "Xử lý và xem từng bước", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText("chưa sẵn sàng");
  await expect(
    page.getByRole("button", { name: "Xử lý và xem từng bước", exact: true }),
  ).toBeEnabled();
});

test("mobile layout keeps processing controls and images within the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await setup(page, "HOLDER");
  await page.goto("/image-lab");
  await page.getByLabel("Cơ chế xử lý").selectOption("gaussian");
  await page.getByLabel("Ảnh đầu vào", { exact: true }).setInputFiles(sample);
  await page
    .getByRole("button", { name: "Xử lý và xem từng bước", exact: true })
    .click();
  await expect(page.locator(".lab-step")).toHaveCount(4);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: "docs/image-lab/frontend-mobile.png",
    fullPage: true,
  });
});
