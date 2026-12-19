import { defineConfig, devices } from '@playwright/test'

const PORT = 4179
const CI = Boolean(process.env.CI)

/** Runs against the production build, always headless. Run `npm run build` first. */
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : 4,
  timeout: 45_000,
  expect: { timeout: 8_000 },
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: {
    headless: true,
    baseURL: `http://localhost:${PORT}/FoundyChess/`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /mobile/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile|accessibility/ },
  ],
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/FoundyChess/`,
    reuseExistingServer: !CI,
  },
})
