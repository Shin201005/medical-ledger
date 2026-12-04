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
        const result = structuredClone(results.facePair);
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

test("face-only page shows numbered code and real intermediate images", async ({ page }) => {
  await setup(page);
  await page.goto("/image-lab");
  await expect(page.getByRole("heading", {name:"Phát hiện và đối chiếu khuôn mặt", exact:true})).toBeVisible();
  await expect(page.getByLabel("Cơ chế xử lý")).toHaveCount(0);
  await page.getByLabel("Ảnh đầu vào", {exact:true}).setInputFiles(portrait);
  await page.getByRole("button", {name:"Xử lý và xem từng bước",exact:true}).click();
  await expect(page.locator(".lab-step")).toHaveCount(1);
  await expect(page.locator(".lab-code")).toBeVisible();
  await expect.poll(()=>page.locator(".lab-step img").evaluate((i: HTMLImageElement)=>i.naturalWidth)).toBeGreaterThan(0);
  await page.getByRole("button",{name:"Bước sau",exact:true}).click();
  await expect(page.locator(".lab-code")).toContainText("equalizeHist");
  const download=page.waitForEvent("download");
  await page.getByRole("link",{name:"Tải ảnh bước 2",exact:true}).click();
  expect((await download).suggestedFilename()).toBe("face-buoc-02.png");
  await page.getByLabel("Chọn bước xử lý").selectOption("2");
  await expect(page.locator(".lab-step h2")).toHaveText("Lấy đường dẫn model Haar");
  await expect(page.locator(".lab-step img")).toHaveCount(0);
  await expect(page.locator(".lab-step")).toContainText("File model");
  await page.getByLabel("Chọn bước xử lý").selectOption("10");
  await expect(page.locator(".lab-step")).toContainText("Chưa thực hiện");
  await expect(page.getByText("Ảnh trung gian không hợp lệ.")).toHaveCount(0);
  await page.getByLabel("Chế độ xem",{exact:true}).selectOption("all");
  await expect(page.locator(".lab-step")).toHaveCount(results.face.steps.length);
  await page.screenshot({path:"docs/face-lab/frontend-face.png",fullPage:true});
  await page.getByRole("button",{name:"Xóa kết quả trên màn hình",exact:true}).click();
  await expect(page.locator(".lab-step")).toHaveCount(0);
});
test("HOLDER can submit optional reference", async ({page})=>{
  await setup(page,"HOLDER");
  await page.goto("/image-lab");
  await page.getByLabel("Ảnh đầu vào",{exact:true}).setInputFiles(portrait);
  await page.getByLabel("Ảnh khuôn mặt đối chiếu",{exact:true}).setInputFiles(portrait);
  await page.getByRole("button",{name:"Xử lý và xem từng bước",exact:true}).click();
  await expect(page.getByText("Hai ảnh đang được thực hành; không cập nhật eKYC.",{exact:true})).toBeVisible();
  await expect(page.getByLabel("Chọn bước xử lý").locator("option")).toHaveCount(12);
  await expect(page.locator(".lab-step img")).toHaveCount(2);
  await page.getByLabel("Chọn bước xử lý").selectOption("10");
  await expect(page.locator(".lab-step h2")).toHaveText("Tính khoảng cách Euclidean");
  await expect(page.locator(".lab-step img")).toHaveCount(0);
  await expect(page.locator(".lab-step")).toContainText("Khoảng cách Euclidean");
  await page.getByLabel("Chọn bước xử lý").selectOption("11");
  await expect(page.locator(".lab-step h2")).toHaveText("So sánh với ngưỡng 0.45");
  await expect(page.locator(".lab-code")).toHaveText("similar = distance < 0.45");
});
test("file validation and AI failures remain visible",async({page})=>{
  await setup(page,"ISSUER",true);
  await page.goto("/image-lab");
  await page.getByLabel("Ảnh đầu vào",{exact:true}).setInputFiles({name:"bad.pdf",mimeType:"application/pdf",buffer:Buffer.from("bad")});
  await expect(page.getByRole("alert")).toContainText("PNG/JPEG");
  await page.getByLabel("Ảnh đầu vào",{exact:true}).setInputFiles(portrait);
  await page.getByRole("button",{name:"Xử lý và xem từng bước",exact:true}).click();
  await expect(page.getByRole("alert")).toContainText("chưa sẵn sàng");
});
test("mobile face step fits viewport",async({page})=>{
  await page.setViewportSize({width:390,height:844});
  await setup(page,"HOLDER");
  await page.goto("/image-lab");
  await page.getByLabel("Ảnh đầu vào",{exact:true}).setInputFiles(portrait);
  await page.getByRole("button",{name:"Xử lý và xem từng bước",exact:true}).click();
  await expect(page.locator(".lab-step")).toHaveCount(1);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBeTruthy();
});
