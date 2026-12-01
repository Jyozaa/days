import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests/e2e",
  use: { baseURL: process.env.DAYS_TEST_URL || "http://localhost:3011" },
  workers: 1,
});
