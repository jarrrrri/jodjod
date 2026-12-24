import { test } from '../support/fixtures'
import { baht } from '../support/money'
import { seed } from '../support/seed'

// Flows: docs/REGRESSION.md, feature "cards-and-debt" (R6): CD-31 ... CD-33. Detailed bill maths is in CD-7 ... CD-30 (no spec yet).

test.describe('cards-and-debt', () => {
  test('CD-31 add a credit card, it shows with its limit @cards-and-debt @smoke', async ({ app, cards }) => {
    await app.open()
    await cards.open()

    await cards.add({ name: 'บัตรใหม่ทดสอบ', last4: '1234', limit: 30000, balance: 0, statementDay: 25, dueDay: 10 })

    await cards.expectCardCount(1)
    await cards.expectLimit('วงเงิน', baht(30000), baht(30000))
  })

  test('CD-32 pay the whole bill from the main wallet @cards-and-debt @smoke', async ({ app, cards }) => {
    const card = seed.card({ card_name: 'บัตรทดสอบ', credit_limit: 50000, initial_balance: 6000 })
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 20000 })], credit_cards: [card] }))
    await cards.open()
    await cards.expectLimit('วงเงิน', baht(50000), baht(44000))

    await cards.openPay()
    await cards.confirmPay(baht(6000))

    await cards.expectBillText('จ่ายครบแล้ว')
    await cards.expectLimit('วงเงิน', baht(50000), baht(50000))
  })

  test('CD-33 two cards on one shared limit show the same free limit (JJ-36) @cards-and-debt', async ({ app, cards }) => {
    const a = seed.card({ card_name: 'บัตรเอทดสอบ', last_four_digits: '1111', credit_limit: 80000, initial_balance: 10000, limit_group: 'pool-1' })
    const b = seed.card({ card_name: 'บัตรบีทดสอบ', last_four_digits: '2222', credit_limit: 80000, initial_balance: 2000, limit_group: 'pool-1' })
    await app.open(seed.store({ credit_cards: [a, b] }))
    await cards.open()

    await cards.select('บัตรเอทดสอบ')
    await cards.expectLimit('วงเงินร่วม', baht(80000), baht(68000))
    await cards.select('บัตรบีทดสอบ')
    await cards.expectLimit('วงเงินร่วม', baht(80000), baht(68000))
  })
})
