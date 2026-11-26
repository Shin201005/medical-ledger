import { defineConfig } from "@playwright/test";
import base from "./playwright.ekyc.config";
export default defineConfig({
  ...base,
  testDir: "./tests/image-lab-ui",
  use: {
    ...base.use,
    screenshot: "only-on-failure",
    trace: "retain-on-failure",
  },
});
