import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30000,
  use: {
    baseURL: "http://127.0.0.1:4173",
    headless: true
  },
  webServer: {
    command: "node server/index.js",
    url: "http://127.0.0.1:4173/api/health",
    env: {
      PORT: "4173",
      NODE_ENV: "test"
    },
    reuseExistingServer: false,
    timeout: 15000
  }
});
