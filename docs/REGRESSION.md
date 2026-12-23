# Regression suite (JJ-45)

Whole-app Playwright checks, run **only when the user types `/regression`**. No agent, hook or CI job starts it on its own. It is not part of `npm test` and not in `checks.yml`.

**Standing rule:** every new feature, or change to an existing flow, adds or updates its flow rows below (steps + expected result), and its spec in `e2e/specs/` if that is quick. If not, `ba` opens a follow-up ticket. `reviewer` checks this.

## How to run

```bash
npx playwright install chromium   # once
npm run e2e                       # all specs, Chromium, iPhone 13 viewport
npm run e2e -- --grep @smoke      # core flows only
npm run e2e -- --grep @chat-logger  # one feature
npm run e2e:coverage              # lists src/features folders with no spec yet
npx playwright show-report        # HTML report after a run
```

The suite starts its own vite dev server on port 5199 with the Supabase env vars forced empty, so it always runs in demo mode (data in localStorage). Nothing real is ever called: any request to a host other than localhost fails the test (Google Fonts are answered with an empty stub).

## Layout

```
playwright.config.ts      config (mobile Chromium, webServer, reporters)
e2e/support/fixtures.ts   `test` with fixtures: app, nav, chat; auto guard (fixed clock, no network, no console errors)
e2e/support/seed.ts       typed builders for the demo store: seed.store, seed.wallet, seed.card, seed.tx, ...
e2e/support/money.ts      amount strings as the app prints them: baht(1200), out(40), inc(30000)
e2e/pages/<screen>.ts     page objects: every locator and UI step
e2e/specs/<feature>.spec.ts   one spec per folder in src/features; titles start with the flow id and carry @<feature> (+ @smoke)
e2e/specs/_template.spec.ts   copy this for a new feature (never runs)
e2e/coverage.mjs          npm run e2e:coverage
```

Every test starts in a fresh browser context at a frozen clock, **2026-12-15 10:00 (Asia/Bangkok)**, so billing cycles and monthly summaries are stable. A test fails if the app logs a console error or throws (add known noise to `KNOWN_CONSOLE_NOISE` in fixtures.ts, with a comment why).

## Add a feature

1. Copy `e2e/specs/_template.spec.ts` to `e2e/specs/<folder name in src/features>.spec.ts`.
2. Add a page object `e2e/pages/<screen>.ts` (all locators and steps; specs never use raw locators) and register it as a fixture in `e2e/support/fixtures.ts`.
3. Set up state with `seed.store({...})` in `app.open(...)`, never by clicking through another feature. Add a builder to `seed.ts` if a table has none.
4. Add the flow rows to the table below, using the same ids as the test titles.
5. Run `npm run e2e:coverage` and `npm run e2e`.

If a schema type changes, `seed.ts` stops compiling (`tsc -b`, `npm run build`): fix the builder defaults there, once.

Locators: `getByRole` / `getByText` with the Thai UI text first. Add `data-testid` only where the app has no stable text or role; list it in the PR.

## Coverage

| Feature (src/features) | Spec | Status |
|---|---|---|
| chat-logger | e2e/specs/chat-logger.spec.ts | covered |
| accounts | e2e/specs/accounts.spec.ts | not covered yet |
| ai | e2e/specs/ai.spec.ts | not covered yet |
| auth | e2e/specs/auth.spec.ts | not covered yet |
| cards-and-debt | e2e/specs/cards-and-debt.spec.ts | not covered yet |
| categories | e2e/specs/categories.spec.ts | not covered yet |
| loans | e2e/specs/loans.spec.ts | not covered yet |
| monthly-summary | e2e/specs/monthly-summary.spec.ts | not covered yet |
| qr-slip-scanner | e2e/specs/qr-slip-scanner.spec.ts | not covered yet |
| statement-import | e2e/specs/statement-import.spec.ts | not covered yet |
| subscriptions | e2e/specs/subscriptions.spec.ts | not covered yet |
| wallets | e2e/specs/wallets.spec.ts | not covered yet |

`financial-health` is a README only and is not covered.

## Flows

### chat-logger

All flows start from a seeded store; main wallet "บัญชีหลัก" unless noted.

| Id | Steps | Expected | Tags |
|---|---|---|---|
| CL-1 | Open the app (demo, no data) | Bottom tabs show; chat header shows "คงเหลือใน บัญชีหลัก ฿0"; no console errors | smoke |
| CL-2 | Main wallet ฿1,000. Send "ข้าว 40" | Bubble item "ข้าว −฿40"; line "จ่ายจาก บัญชีหลัก เหลือ ฿960"; header ฿960 | smoke |
| CL-3 | Main wallet ฿1,000. Send "เงินเดือน 30000" | Bubble item "เงินเดือน +฿30,000"; line "เข้า บัญชีหลัก เหลือ ฿31,000"; header ฿31,000 | smoke |
| CL-4 | Main ฿1,000 + e-wallet ฿300. Pick e-wallet in "จ่ายจาก", send "กาแฟ 65" | Line "จ่ายจาก <e-wallet> เหลือ ฿235"; header shows that wallet ฿235; all-wallets total ฿1,235 | |
| CL-5 | Send "ข้าว 40, กาแฟ 65" | Two items in one bubble; header ฿895 | |
| CL-6 | Send "ข้าว 40", tap the item, "ลบ", confirm "ลบเลย" | Item gone; header back to ฿1,000 | |
| CL-7 | Send "ซื้อของ 200", tap "+ รับ", then "− จ่าย" | Header ฿800, then ฿1,200, then ฿800 | |
| CL-8 | Seed one expense "ส้มตำ" ฿55 | Item shown in the chat; header -฿55 | |

The app has no user-facing "undo" button; the closest flows are delete (CL-6) and the direction switch (CL-7). `src/store/data.undo.test.ts` covers the internal rollback of a failed save, which is not reachable from the UI in demo mode.

### Other features

Not covered yet. Add a section here (table: Id, Steps, Expected, Tags) when the spec is written.
