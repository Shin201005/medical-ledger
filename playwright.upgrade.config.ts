import { defineConfig } from "@playwright/test";
import base from "./playwright.ekyc.config";
export default defineConfig({
  ...base,
  testDir: "./tests",
  testMatch: ["ekyc-ui/*.spec.ts", "upgrade-ui/*.spec.ts"],
  use: {
    ...base.use,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
