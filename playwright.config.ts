import { defineConfig } from '@playwright/test'
import { existsSync } from 'node:fs'
if (process.env.DINESYNC_E2E_EXTERNAL === 'true') {
  if (existsSync('.env')) process.loadEnvFile()
} else {
  process.env.PUBLIC_URL = 'http://127.0.0.1:5188'
}
export default defineConfig({
  testDir: 'e2e',
  timeout: 360000,
  workers: 1,
  expect: { timeout: 50000 },
  use: {
    actionTimeout: 25000,
    navigationTimeout: 90000,
    baseURL: process.env.PUBLIC_URL || 'http://localhost:5173',
    channel: process.platform === 'win32' ? 'chrome' : undefined,
    trace: 'off',
    screenshot: 'only-on-failure',
    viewport: { width: 1440, height: 900 },
  },
})
