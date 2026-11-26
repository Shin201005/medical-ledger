import { test, expect } from "@playwright/test";
for (const [reason, match, message, label] of [
  [
    "IDENTITY_UNREADABLE",
    null,
    "Chưa đọc được mã BHYT/CCCD đầy đủ",
    "Mã BHYT/CCCD: Chưa đủ dữ liệu đối chiếu",
  ],
  [
    "IDENTITY_NOT_MATCHED",
    false,
    "Mã định danh trên thẻ không khớp",
    "Mã BHYT/CCCD: Không khớp",
  ],
] as const) {
  test(`identity result ${reason} explains the actual failure`, async ({
    page,
  }) => {
    await page.route("**/api/v1/**", (route) => {
      const path = new URL(route.request().url()).pathname;
      let data: any = [];
      if (path.endsWith("/csrf")) data = { csrfToken: "test" };
      if (path.endsWith("/refresh"))
        data = {
          csrfToken: "test",
          user: {
            id: "holder-test",
            name: "Bệnh nhân thử",
            role: "HOLDER",
            ekycStatus: "REJECTED",
          },
        };
      if (path.endsWith("/ekyc"))
        data = [
          {
            id: "job-test",
            status: "REJECTED",
            result: {
              reason,
              identityMatch: match,
              nameMatch: null,
              birthDateMatch: true,
              faceDistance: 0.2252,
            },
          },
        ];
      return route.fulfill({ json: { data } });
    });
    await page.goto("/ekyc");
    await expect(page.getByText(message, { exact: false })).toBeVisible();
    await expect(page.getByText(label, { exact: true })).toBeVisible();
  });
}
