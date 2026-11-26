import { defineConfig } from "@playwright/test";
import base from "./playwright.ekyc.config";
export default defineConfig({ ...base, testDir: "./tests/product-search-ui" });
