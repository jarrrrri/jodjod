// Playwright's fixture callback is named `use`, which the React hooks lint rule mistakes for a hook.
/* oxlint-disable react-hooks/rules-of-hooks */
import { test as base, expect } from '@playwright/test'
import { Chat } from '../pages/chat'
import { Nav } from '../pages/nav'
import { DEMO_KEY, DEMO_SESSION_KEY, NOW, type SeedStore } from './seed'

/** Console errors that are known noise. Add a RegExp here (with a comment why), never silence everything. */
const KNOWN_CONSOLE_NOISE: RegExp[] = [
  // Google Fonts are blocked on purpose (no real network in tests).
  /fonts\.(googleapis|gstatic)\.com/,
]

/** Hosts answered with an empty 200 instead of failing: cosmetic only (web fonts). */
const STUBBED_HOSTS = /(^|\.)(fonts\.googleapis\.com|fonts\.gstatic\.com)$/

export interface App {
  /**
   * Open the app logged in to demo mode. `seed` is written to localStorage before the app loads,
   * so state comes from `seed.store(...)` and never from clicking through another feature.
   * With no seed the app starts with just its default wallet.
   */
  open(seed?: SeedStore): Promise<void>
}

interface Fixtures {
  app: App
  nav: Nav
  chat: Chat
  /** Auto: fixed clock, no real network, fails the test on console errors. */
  guard: void
}

export const test = base.extend<Fixtures>({
  guard: [
    async ({ page, context }, use) => {
      const problems: string[] = []

      // Nothing leaves localhost. Anything but stubbed fonts is a failure.
      await context.route(
        (url) => !['localhost', '127.0.0.1'].includes(url.hostname),
        (route) => {
          const { hostname } = new URL(route.request().url())
          if (STUBBED_HOSTS.test(hostname)) return route.fulfill({ status: 200, contentType: 'text/css', body: '' })
          problems.push(`outbound request blocked: ${route.request().method()} ${route.request().url()}`)
          return route.abort()
        },
      )

      page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`))
      page.on('console', (m) => {
        if (m.type() !== 'error') return
        const text = `${m.text()} ${m.location().url}`
        if (!KNOWN_CONSOLE_NOISE.some((re) => re.test(text))) problems.push(`console.error: ${m.text()}`)
      })

      // Same clock for every test, so billing cycles, "today" and month summaries are stable.
      await page.clock.setFixedTime(NOW)

      await use()
      expect(problems, 'console errors / blocked network during the test').toEqual([])
    },
    { auto: true },
  ],

  app: async ({ page }, use) => {
    await use({
      async open(seed) {
        // Runs before the app's own scripts on every load. The flag keeps a reload from resetting the data.
        await page.addInitScript(
          ({ key, sessionKey, data }) => {
            if (localStorage.getItem('e2e:seeded')) return
            localStorage.setItem('e2e:seeded', '1')
            localStorage.setItem(sessionKey, '1')
            if (data) localStorage.setItem(key, JSON.stringify(data))
          },
          { key: DEMO_KEY, sessionKey: DEMO_SESSION_KEY, data: seed ?? null },
        )
        await page.goto('/')
        // The app is ready once the bottom tabs exist (past the splash screen).
        await expect(page.getByRole('navigation', { name: 'เมนูหลัก' })).toBeVisible()
      },
    })
  },

  nav: async ({ page }, use) => use(new Nav(page)),
  chat: async ({ page }, use) => use(new Chat(page)),
})

export { expect }
