import { test } from '../support/fixtures'
import { baht } from '../support/money'
import { seed } from '../support/seed'

// Flows: docs/REGRESSION.md, feature "loans" (R7): LN-1, LN-2.

test.describe('loans', () => {
  test('LN-1 add a loan, it shows with its balance @loans @smoke', async ({ app, loans }) => {
    await app.open()
    await loans.open()

    await loans.add({ name: 'สินเชื่อใหม่ทดสอบ', balance: 24000, monthly: 2000, dueDay: 5 })

    await loans.expectLoan('สินเชื่อใหม่ทดสอบ', baht(24000))
    await loans.expectPayoffOrder(['สินเชื่อใหม่ทดสอบ'])
  })

  test('LN-2 a loan joins the payoff order after the card with higher interest @loans', async ({ app, loans }) => {
    const card = seed.card({ card_name: 'บัตรทดสอบ', initial_balance: 3000, interest_rate: 16 })
    await app.open(seed.store({ credit_cards: [card], loans: [seed.loan({ name: 'สินเชื่อเก่าทดสอบ', base_balance: 20000, interest_rate: 5 })] }))

    await loans.expectPayoffOrder(['บัตรทดสอบ', 'สินเชื่อเก่าทดสอบ'])
  })
})
