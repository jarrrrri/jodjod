import { defineConfig, devices } from '@playwright/test'

// On-demand regression suite (see docs/REGRESSION.md). Run with `npm run e2e`; never part of `npm test` or CI.
const PORT = 5199

export default defineConfig({
  testDir: './e2e/specs',
  // Files starting with "_" are templates, not tests.
  testIgnore: '**/_*.spec.ts',
  fullyParallel: true,
  forbidOnly: true,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    ...devices['iPhone 13'],
    // iPhone 13 defaults to WebKit; the suite is Chromium only.
    defaultBrowserType: 'chromium',
    baseURL: `http://localhost:${PORT}`,
    locale: 'th-TH',
    timezoneId: 'Asia/Bangkok',
    trace: 'retain-on-failure',
    // Fail fast with the locator in the message instead of waiting the 30s test timeout.
    actionTimeout: 5_000,
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    // Empty keys force demo mode (isDemo in src/lib/supabase.ts) even when a dev has a real .env.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '', VITE_E2E_AI: '1' },
  },
})
