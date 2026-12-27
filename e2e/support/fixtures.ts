// Playwright's fixture callback is named `use`, which the React hooks lint rule mistakes for a hook.
/* oxlint-disable react-hooks/rules-of-hooks */
import { test as base, expect } from '@playwright/test'
import { Accounts } from '../pages/accounts'
import { Ai } from '../pages/ai'
import { AllCards } from '../pages/allCards'
import { Auth } from '../pages/auth'
import { Cards } from '../pages/cards'
import { Categories } from '../pages/categories'
import { Chat } from '../pages/chat'
import { Goals } from '../pages/goals'
import { Loans } from '../pages/loans'
import { Nav } from '../pages/nav'
import { Slips } from '../pages/slips'
import { Statements } from '../pages/statements'
import { Subscriptions } from '../pages/subscriptions'
import { Summary } from '../pages/summary'
import { Wallets } from '../pages/wallets'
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
   * `options.today` moves the fixed clock (default NOW, 15 Dec 2026) before the app loads: test code only, the app is untouched.
   */
  open(seed?: SeedStore, options?: { today?: Date }): Promise<void>
  /** Open the app with nobody logged in: the welcome / login screen. */
  openLoggedOut(): Promise<void>
}

// Page objects: one line per screen, keep the lists below in alphabetical order so parallel additions merge cleanly.
interface Fixtures {
  accounts: Accounts
  ai: Ai
  allCards: AllCards
  app: App
  auth: Auth
  cards: Cards
  categories: Categories
  chat: Chat
  goals: Goals
  loans: Loans
  nav: Nav
  slips: Slips
  statements: Statements
  subscriptions: Subscriptions
  summary: Summary
  wallets: Wallets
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
    // Runs before the app's own scripts on every load. The flag keeps a reload from resetting the data.
    const prepare = (loggedIn: boolean, data: SeedStore | null) =>
      page.addInitScript(
        ({ key, sessionKey, loggedIn, data }) => {
          if (localStorage.getItem('e2e:seeded')) return
          localStorage.setItem('e2e:seeded', '1')
          if (loggedIn) localStorage.setItem(sessionKey, '1')
          if (data) localStorage.setItem(key, JSON.stringify(data))
        },
        { key: DEMO_KEY, sessionKey: DEMO_SESSION_KEY, loggedIn, data },
      )
    await use({
      async open(seed, options) {
        if (options?.today) await page.clock.setFixedTime(options.today)
        await prepare(true, seed ?? null)
        await page.goto('/')
        // The app is ready once the bottom tabs exist (past the splash screen).
        await expect(page.getByRole('navigation', { name: 'เมนูหลัก' })).toBeVisible()
      },
      async openLoggedOut() {
        await prepare(false, null)
        await page.goto('/')
      },
    })
  },

  accounts: async ({ page }, use) => use(new Accounts(page)),
  ai: async ({ page }, use) => use(new Ai(page)),
  allCards: async ({ page }, use) => use(new AllCards(page)),
  auth: async ({ page }, use) => use(new Auth(page)),
  cards: async ({ page }, use) => use(new Cards(page)),
  categories: async ({ page }, use) => use(new Categories(page)),
  chat: async ({ page }, use) => use(new Chat(page)),
  goals: async ({ page }, use) => use(new Goals(page)),
  loans: async ({ page }, use) => use(new Loans(page)),
  nav: async ({ page }, use) => use(new Nav(page)),
  slips: async ({ page }, use) => use(new Slips(page)),
  statements: async ({ page }, use) => use(new Statements(page)),
  subscriptions: async ({ page }, use) => use(new Subscriptions(page)),
  summary: async ({ page }, use) => use(new Summary(page)),
  wallets: async ({ page }, use) => use(new Wallets(page)),
})

export { expect }
