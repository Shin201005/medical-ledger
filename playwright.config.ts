import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/ui",
  use: {
    baseURL: "http://localhost:5173",
    headless: true,
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : {},
  },
  workers: 1,
  reporter: "list",
  webServer: [
    {
      command: "npm start -w backend",
      url: "http://localhost:3000/health/live",
      reuseExistingServer: true,
    },
    {
      command: "npm run dev -w frontend",
      url: "http://localhost:5173",
      reuseExistingServer: true,
    },
  ],
});
