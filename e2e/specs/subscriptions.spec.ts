import { test } from '../support/fixtures'
import { baht } from '../support/money'
import { seed } from '../support/seed'

// Flows: docs/REGRESSION.md, feature "subscriptions" (R8): SU-1, SU-2. "Today" is 15 Dec 2026 (fixtures.ts).

test.describe('subscriptions', () => {
  test('SU-1 add a recurring expense, it is listed @subscriptions @smoke', async ({ app, subscriptions }) => {
    await app.open()
    await subscriptions.open()

    await subscriptions.addExpense({ name: 'บริการสตรีมทดสอบ', amount: 199, day: 20 })

    await subscriptions.expectItem('บริการสตรีมทดสอบ', baht(199))
  })

  test('SU-2 an automatic item whose day has passed is recorded and counts in the monthly summary @subscriptions', async ({ app, summary, nav, chat }) => {
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 1000 })], subscriptions: [seed.subscription({ service_name: 'บริการสตรีมทดสอบ', monthly_amount: 199, billing_day: 5 })] }))

    await summary.open()

    await summary.expectTotal('ใช้ไป', baht(199))
    await nav.toChat()
    await chat.expectBalance('บัญชีหลัก', baht(801))
  })
})
