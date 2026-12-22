import { defineConfig, devices } from '@playwright/test'

// Another port lets several checkouts be tested at the same time.
const PORT = Number(process.env.E2E_PORT ?? 4179)
// PLAYWRIGHT_CHANNEL=chrome uses the installed Chrome when Playwright's own browser is missing.
const channel = process.env.PLAYWRIGHT_CHANNEL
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
    ...(channel ? { channel } : {}),
    baseURL: `http://localhost:${PORT}/FoundyChess/`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testIgnore: /mobile/ },
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile|accessibility/ },
  ],
  webServer: {
    command: `npx vite preview --port ${PORT} --strictPort --bypass-lock`,
    url: `http://localhost:${PORT}/FoundyChess/`,
    reuseExistingServer: !CI,
  },
})
