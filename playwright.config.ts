import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'tests/browser',
  timeout: 180_000,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1280, height: 960 },
    trace: 'on-first-retry',
  },
  webServer: {
    command: 'node scripts/start-demos-for-playwright.mjs',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
  },
})