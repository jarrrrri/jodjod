import { expect, test } from '../support/fixtures'
import { baht } from '../support/money'
import { seed } from '../support/seed'

// Flows: docs/REGRESSION.md, feature "cards-and-debt" (R6): CD-31 ... CD-35. Detailed bill maths is in CD-7 ... CD-30 (no spec yet, CD-34 and CD-35 are below).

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

  test('CD-34 edit the latest bill by hand: total and minimum (JJ-141) @cards-and-debt', async ({ app, cards, page }) => {
    const card = seed.card({ card_name: 'บัตรทดสอบ', credit_limit: 50000, initial_balance: 6000 })
    await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 20000 })], credit_cards: [card] }))
    await cards.open()
    await cards.expectLimit('วงเงิน', baht(50000), baht(44000))

    await cards.editBill(7234.56, 723)

    await cards.expectToast('แก้ยอดบิลแล้ว')
    await cards.expectBillText('฿7,234.56')
    await cards.expectBillText('แก้ยอดเอง')
    await cards.expectBillText('฿723')
    // Debt and free limit move by the same difference (7,234.56 - 6,000).
    await cards.expectLimit('วงเงิน', baht(50000), baht(42765.44))

    // The minimum is the stored one in the pay sheet.
    await cards.openPay()
    await expect(page.getByText('ตามใบแจ้งยอด หักที่จ่ายไปแล้ว')).toBeVisible()
  })

  test('CD-34 the edited bill stays after a reload (JJ-141) @cards-and-debt', async ({ app, cards }) => {
    const card = seed.card({ card_name: 'บัตรทดสอบ', credit_limit: 50000, initial_balance: 6000 })
    await app.open(seed.store({ credit_cards: [card] }))
    await cards.open()
    await cards.editBill(7234.56, 723)
    await cards.expectBillText('฿7,234.56')

    await cards.reload()

    await cards.expectBillText('฿7,234.56')
    await cards.expectBillText('แก้ยอดเอง')
    await cards.expectLimit('วงเงิน', baht(50000), baht(42765.44))
  })

  test('CD-35 ttb card with a plan: the switch is off, other banks on, saving untouched keeps the debt (JJ-141) @cards-and-debt', async ({ app, cards }) => {
    const ttb = seed.card({ bank_name: 'TTB', card_name: 'บัตรทีทีบีทดสอบ', last_four_digits: '1111', credit_limit: 50000, initial_balance: 9000 })
    const plan = seed.installment(ttb.id, { total_amount: 12000, monthly_amount: 1000, total_months: 12, paid_months: 4 })
    await app.open(seed.store({ credit_cards: [ttb], installments: [plan] }))
    await cards.open()
    const before = await cards.limitLine()

    await cards.openEditCard()
    await expect(cards.holdsFutureSwitch()).toHaveAttribute('aria-checked', 'false')
    const shownOff = await cards.usedField().inputValue()
    await cards.holdsFutureSwitch().click()
    await expect(cards.holdsFutureSwitch()).toHaveAttribute('aria-checked', 'true')
    expect(await cards.usedField().inputValue()).not.toBe(shownOff)
    // Back to the default and save without typing in "ยอดที่ใช้ไป".
    await cards.holdsFutureSwitch().click()
    await cards.saveCardForm()

    expect(await cards.limitLine()).toBe(before)
  })

  test('CD-35 a card of another bank with a plan has the switch on (JJ-141) @cards-and-debt', async ({ app, cards }) => {
    const other = seed.card({ bank_name: 'KBank', card_name: 'บัตรเคทดสอบ', last_four_digits: '2222', credit_limit: 50000, initial_balance: 9000 })
    const plan = seed.installment(other.id, { total_amount: 12000, monthly_amount: 1000, total_months: 12, paid_months: 4 })
    await app.open(seed.store({ credit_cards: [other], installments: [plan] }))
    await cards.open()
    const before = await cards.limitLine()

    await cards.openEditCard()
    await expect(cards.holdsFutureSwitch()).toHaveAttribute('aria-checked', 'true')
    await cards.saveCardForm()

    expect(await cards.limitLine()).toBe(before)
  })
})
