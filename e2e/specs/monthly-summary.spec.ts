import { test } from '../support/fixtures'
import { baht } from '../support/money'
import { seed } from '../support/seed'

// Flows: docs/REGRESSION.md, feature "monthly-summary" (R12): MS-1. Today is 15 Dec 2026, shown as ธ.ค. 2569.

test.describe('monthly-summary', () => {
  test('MS-1 totals add up for seeded income, expense, a recurring item and a card bill @monthly-summary @smoke', async ({ app, summary }) => {
    await app.open(
      seed.store({
        accounts: [seed.mainWallet({ base_amount: 5000 })],
        transactions: [seed.tx({ item_title: 'ข้าว', amount: 40 }), seed.tx({ type: 'INCOME', category: 'รายรับ', item_title: 'เงินเดือนทดสอบ', amount: 30000 })],
        subscriptions: [seed.subscription({ service_name: 'บริการสตรีมทดสอบ', monthly_amount: 199, billing_day: 5, category: 'บิล' })],
        credit_cards: [seed.card({ initial_balance: 3000 })],
      }),
    )

    await summary.open()

    await summary.expectTotal('เงินเข้า', baht(30000))
    await summary.expectTotal('ใช้ไป', baht(239))
    await summary.expectCardBill(baht(3000))
    await summary.expectCategory('อาหาร', baht(40))
  })
})
