import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/ekyc-ui",
  workers: 1,
  reporter: "list",
  use: {
    baseURL: "http://localhost:5181",
    permissions: ["camera"],
    launchOptions: {
      ...(process.env.CHROMIUM_PATH
        ? { executablePath: process.env.CHROMIUM_PATH }
        : {}),
      args: [
        "--use-fake-device-for-media-stream",
        "--use-fake-ui-for-media-stream",
      ],
    },
  },
  webServer: {
    command: "npm run dev -w frontend -- --port 5181 --strictPort",
    url: "http://localhost:5181",
    reuseExistingServer: false,
  },
});
