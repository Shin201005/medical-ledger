import { test, expect, type Page } from "@playwright/test";
// Chỉ kiểm thử hồi quy giao diện trình duyệt: camera giả lập + API mock tường minh, không khẳng định kết quả AI.
const user = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Synthetic eKYC test",
  email: "test@synthetic.invalid",
  role: "HOLDER",
  wallet: null,
  organizationId: null,
  ekycStatus: "UNVERIFIED",
};
const job = { id: "00000000-0000-4000-8000-000000000002", status: "QUEUED" };
async function setup(
  page: Page,
  options: {
    rejectFirst?: boolean;
    refreshFails?: boolean;
    expectSelfie?: boolean;
  } = {},
) {
  let posts = 0;
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request(),
      path = new URL(request.url()).pathname;
    const json = (data: unknown, status = 200) =>
      route.fulfill({ status, json: { data } });
    if (path === "/api/v1/auth/csrf")
      return json({ csrfToken: "synthetic-csrf" });
    if (path === "/api/v1/auth/refresh")
      return json({ user, csrfToken: "synthetic-csrf" });
    if (path === "/api/v1/auth/me")
      return options.refreshFails && posts
        ? route.fulfill({
            status: 503,
            json: { error: { code: "SERVICE_UNAVAILABLE" } },
          })
        : json(user);
    if (path === "/api/v1/ekyc" && request.method() === "POST") {
      posts++;
      expect(request.headers()["content-type"]).toContain(
        "multipart/form-data",
      );
      const body = request.postDataBuffer()!.toString("latin1");
      if (options.expectSelfie !== false)
        expect(body).toContain('name="selfie"; filename="selfie.jpg"');
      else expect(body).not.toContain('name="selfie"');
      expect(body).toContain('name="card"');
      if (options.rejectFirst && posts === 1)
        return route.fulfill({
          status: 503,
          json: { error: { code: "QUEUE_UNAVAILABLE" } },
        });
      return json(job, 202);
    }
    if (path === "/api/v1/ekyc") {
      if (options.refreshFails && posts)
        return route.fulfill({
          status: 503,
          json: { error: { code: "SERVICE_UNAVAILABLE" } },
        });
      return json(posts && !(options.rejectFirst && posts === 1) ? [job] : []);
    }
    return route.fulfill({
      status: 404,
      json: { error: { code: "TEST_ROUTE_NOT_CONFIGURED" } },
    });
  });
  await page.goto("/ekyc");
  await expect(
    page.getByRole("heading", { name: "Định danh eKYC", exact: true }),
  ).toBeVisible();
  return () => posts;
}
async function capture(page: Page) {
  await page.getByRole("button", { name: "Bật webcam", exact: true }).click();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.videoWidth),
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Chụp selfie", exact: true }).click();
  await expect(
    page.getByText("Đã chụp selfie — sẵn sàng gửi", { exact: true }),
  ).toBeVisible();
  await page.getByLabel("Ảnh thẻ BHYT / CCCD").setInputFiles({
    name: "synthetic.png",
    mimeType: "image/png",
    buffer: Buffer.from("synthetic card fixture - API intercepted"),
  });
}
test("accepted upload shows confirmation instead of claiming no selfie and prevents accidental resend", async ({
  page,
}) => {
  const posts = await setup(page);
  const send = page.getByRole("button", {
    name: "Gửi yêu cầu định danh",
    exact: true,
  });
  await expect(send).toBeDisabled();
  await capture(page);
  await send.click();
  await expect(page.getByRole("status")).toContainText(
    "Đã gửi yêu cầu định danh.",
  );
  await expect(page.getByRole("status")).toContainText(job.id);
  await expect(
    page.getByText("Chưa chụp selfie (không bắt buộc)", { exact: true }),
  ).toHaveCount(0);
  await expect(send).toBeDisabled();
  expect(posts()).toBe(1);
});
test("card-only upload submits without selfie", async ({ page }) => {
  const posts = await setup(page, { expectSelfie: false });
  const send = page.getByRole("button", {
    name: "Gửi yêu cầu định danh",
    exact: true,
  });
  await expect(send).toBeDisabled();
  await page.getByLabel("Ảnh thẻ BHYT / CCCD").setInputFiles({
    name: "synthetic.png",
    mimeType: "image/png",
    buffer: Buffer.from("synthetic card fixture - API intercepted"),
  });
  await expect(send).toBeEnabled();
  await send.click();
  await expect(page.getByRole("status")).toContainText(
    "Đã gửi yêu cầu định danh.",
  );
  await expect(send).toBeDisabled();
  expect(posts()).toBe(1);
});
test("failed submission keeps captured selfie so retry sends the image without recapturing", async ({
  page,
}) => {
  const posts = await setup(page, { rejectFirst: true });
  await capture(page);
  const send = page.getByRole("button", {
    name: "Gửi yêu cầu định danh",
    exact: true,
  });
  await send.click();
  await expect(page.getByRole("alert")).toContainText(
    "Hàng đợi định danh đang gián đoạn",
  );
  await expect(
    page.getByText("Đã chụp selfie — sẵn sàng gửi", { exact: true }),
  ).toBeVisible();
  await expect(send).toBeEnabled();
  await send.click();
  await expect(page.getByRole("status")).toContainText(
    "Đã gửi yêu cầu định danh.",
  );
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(posts()).toBe(2);
});
test("refresh failure after accepted upload does not misreport a failed submission", async ({
  page,
}) => {
  const posts = await setup(page, { refreshFails: true });
  await capture(page);
  await page
    .getByRole("button", { name: "Gửi yêu cầu định danh", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "Đã gửi yêu cầu định danh.",
  );
  await expect(page.getByRole("status")).toContainText(
    "không cần gửi lại yêu cầu",
  );
  await expect(page.getByText("Đang chờ xử lý", { exact: true })).toBeVisible();
  expect(posts()).toBe(1);
});
test("failed camera encoding is reported and never marks an empty selfie as captured", async ({
  page,
}) => {
  await setup(page);
  await page.evaluate(() => {
    HTMLCanvasElement.prototype.toBlob = function (callback) {
      callback(null);
    };
  });
  await page.getByRole("button", { name: "Bật webcam", exact: true }).click();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v: HTMLVideoElement) => v.videoWidth),
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Chụp selfie", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(
    "Không lưu được ảnh selfie",
  );
  await expect(
    page.getByRole("button", { name: "Gửi yêu cầu định danh", exact: true }),
  ).toBeDisabled();
});
