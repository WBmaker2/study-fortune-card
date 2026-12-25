import { defineConfig, devices } from "@playwright/test";

/**
 * Chromium은 전체 테스트를 실행하고,
 * WebKit·Firefox는 제목에 @core 가 붙은 핵심 흐름만 실행한다.
 */
export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 90_000,
  expect: { timeout: 8_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "off",
    serviceWorkers: "allow",
  },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "webkit", use: { ...devices["Desktop Safari"] }, grep: /@core/ },
    { name: "firefox", use: { ...devices["Desktop Firefox"] }, grep: /@core/ },
  ],
  webServer: {
    command: "npm run preview -- --port 4173 --strictPort --host 127.0.0.1",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
