import { test, expect } from "@playwright/test";
test("Public verification displays masked BHYT only and labels the chain hash correctly", async ({
  page,
}) => {
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const data = (x: any) => route.fulfill({ json: { data: x } });
    if (path.endsWith("/auth/csrf")) return data({ csrfToken: "test" });
    if (path.endsWith("/auth/refresh"))
      return route.fulfill({
        status: 401,
        json: { error: { code: "AUTH_REQUIRED" } },
      });
    if (path.includes("/verify/"))
      return data({
        exists: true,
        valid: true,
        invalidated: false,
        integrity: null,
        maskedInsuranceId: "***********6789",
        hashScheme: "keccak256-bhyt-icd10-cid-v1",
      });
    return data({});
  });
  await page.goto("/verify");
  await page
    .getByLabel("Mã hồ sơ", { exact: true })
    .fill("11111111-1111-4111-8111-111111111111");
  await page.getByRole("button", { name: "Xác minh", exact: true }).click();
  await expect(
    page.getByText("BHYT/CCCD: ***********6789", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByLabel("Mã băm trên blockchain (tùy chọn)"),
  ).toBeVisible();
  await expect(page.locator("body")).not.toContainText("DN4010123456789");
});
test("Stored XSS strings render as text, never as HTML event handlers", async ({
  page,
}) => {
  const payload = '<img src=x onerror="window.__xss=1">';
  await page.route("**/api/v1/**", async (route) => {
    const endpoint = new URL(route.request().url()).pathname.replace(
      "/api/v1",
      "",
    );
    const data = (x: any) => route.fulfill({ json: { data: x } });
    const admin = {
      id: "admin",
      name: "Admin",
      role: "ADMIN",
      email: "admin@test.invalid",
    };
    if (endpoint === "/auth/csrf") return data({ csrfToken: "test" });
    if (endpoint === "/auth/refresh")
      return data({ csrfToken: "test", user: admin });
    if (endpoint === "/users")
      return data([
        admin,
        {
          id: "issuer",
          name: payload,
          role: "ISSUER",
          email: "issuer@test.invalid",
          active: true,
        },
      ]);
    if (endpoint === "/hospitals") return data([]);
    return data({});
  });
  await page.goto("/admin");
  const row = page
    .locator(".account-row")
    .filter({ hasText: "issuer@test.invalid" });
  await expect(row.getByText(payload, { exact: true })).toBeVisible();
  await expect(row.locator("img")).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__xss)).toBeUndefined();
});
test('ADMIN verifies audit integrity and can download/recheck checkpoint',async({page})=>{
 let checked=false;
 await page.route('**/api/v1/**',async route=>{
  const endpoint=new URL(route.request().url()).pathname.replace('/api/v1','');const data=(x:any)=>route.fulfill({json:{data:x}});
  if(endpoint==='/auth/csrf')return data({csrfToken:'test'});if(endpoint==='/auth/refresh')return data({csrfToken:'test',user:{id:'admin',name:'Admin',role:'ADMIN'}});
  if(endpoint==='/audit')return data([]);if(endpoint==='/audit/integrity')return data({checked:3,total:3,issues:[],pending:0,legacyUnsigned:0,valid:true,notice:'Đối chiếu kiểm thử'});
  if(endpoint==='/audit/checkpoint')return data({version:1,createdAt:'2026-11-26T00:00:00.000Z',entries:[],signature:'a'.repeat(64)});
  if(endpoint==='/audit/checkpoint/verify'){checked=route.request().postDataJSON().version===1;return data({valid:true,issues:[]});}
  return data({});
 });
 await page.goto('/audit');await page.getByRole('button',{name:'Kiểm tra chữ ký và Cassandra'}).click();await expect(page.getByText('Các sự kiện được kiểm tra khớp.',{exact:true})).toBeVisible();
 const pendingDownload=page.waitForEvent('download');await page.getByRole('button',{name:'Tải checkpoint audit'}).click();expect((await pendingDownload).suggestedFilename()).toBe('audit-checkpoint.json');
 await page.getByLabel('Kiểm tra checkpoint đã lưu').setInputFiles({name:'checkpoint.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({version:1}))});await expect(page.getByText('Các sự kiện trong checkpoint khớp PostgreSQL.',{exact:true})).toBeVisible();expect(checked).toBe(true);
});
