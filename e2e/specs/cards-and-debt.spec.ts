import { expect, test } from '../support/fixtures'
import { baht } from '../support/money'
import { seed, TODAY_20_DEC, at } from '../support/seed'

// Flows: docs/REGRESSION.md, feature "cards-and-debt" (R6): CD-7 ... CD-16 (JJ-51 bill by billing cycle, JJ-60) and CD-31 ... CD-35. CD-1 ... CD-6 and CD-17 ... CD-30 have no spec yet.
// CD-7 ... CD-16 run on the JJ-50 worked example (seed.billingExample) with today fixed to 20 Dec 2569 (app.open option `today`).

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
  // JJ-51 / JJ-60: bill by billing cycle --------------------------------------------------

  test.describe('billing cycle (worked example, today 20 Dec 2569)', () => {
    const open = async (app: { open: (s?: ReturnType<typeof seed.store>, o?: { today?: Date }) => Promise<void> }, cards: { open: () => Promise<void> }, store = seed.billingExample().store, today = TODAY_20_DEC) => {
      await app.open(store, { today })
      await cards.open()
    }

    test('CD-7 top box and carousel show each card\'s bill @cards-and-debt @smoke', async ({ app, cards }) => {
      await open(app, cards)

      await cards.expectToPay(baht(16200), 'ครบถัดไป 23 ธ.ค.')
      await cards.expectCarousel('บัตรเอทดสอบ', 'จ่าย ~฿10,000')
      await cards.expectCarousel('บัตรบีทดสอบ', 'จ่ายครบแล้ว')
      await cards.expectCarousel('บัตรซีทดสอบ', 'ยังไม่มีบิล')
    })

    test('CD-8 card A: bill, minimum, due countdown, interest and this cycle @cards-and-debt', async ({ app, cards, page }) => {
      await open(app, cards)

      await cards.select('บัตรเอทดสอบ')

      await cards.expectLimit('วงเงิน', baht(80000), baht(68200))
      await cards.expectBill('ต้องจ่ายรอบนี้', '~฿10,000', 'ขั้นต่ำของบิลนี้', '฿800', 'บิลวันที่ 3 ธ.ค. 69', 'ครบกำหนดจ่าย 23 ธ.ค. 69', 'อีก 3 วัน', 'ดอกเบี้ยรอบหน้า ~฿133')
      await cards.expectThisCycle('~฿1,800', 'ตัดยอด 3 ม.ค. 70', 'ครบกำหนด 23 ม.ค. 70')
      await expect(page.getByText('วันสรุปยอด')).toHaveCount(0)
    })

    test('CD-9 "ยอดนี้คำนวณจาก" lists the typed balance, the cycle spending and the total @cards-and-debt', async ({ app, cards }) => {
      await open(app, cards)
      await cards.select('บัตรเอทดสอบ')

      await cards.openBillSource()

      const source = cards.billSource()
      await expect(source).toContainText('ยอดที่ใส่ไว้ตอนเพิ่มบัตร')
      await expect(source).toContainText('฿9,300')
      await expect(source).toContainText('ยอดรูด 4 พ.ย. – 3 ธ.ค.')
      await expect(source).toContainText('฿700')
      await expect(source).toContainText('ยอดบิลวันที่ 3 ธ.ค.')
      await expect(source).toContainText('~฿10,000')
    })

    test('CD-10 a new card has no bill yet; the link opens an empty bill form @cards-and-debt', async ({ app, cards }) => {
      await open(app, cards)

      await cards.select('บัตรซีทดสอบ')

      await cards.expectBill('ยังไม่มีบิล บิลแรกจะออกวันที่ 10 ม.ค. 70')
      await expect(cards.payButton()).toHaveCount(0)
      await cards.expectThisCycle('~฿400')
      const form = await cards.openBillFormFromNoBill()
      await expect(form.getByLabel('ยอดบิลเต็มจำนวน')).toHaveValue('')
      await expect(form.getByLabel('ขั้นต่ำ (ไม่บังคับ)')).toHaveValue('')
    })

    test('CD-11 part payment: the bill, the carousel and the top box follow @cards-and-debt', async ({ app, cards }) => {
      await open(app, cards)
      await cards.select('บัตรเอทดสอบ')

      await cards.openPay()
      await expect(cards.payOption('ตามยอด')).toContainText('฿10,000')
      await expect(cards.payOption('ขั้นต่ำ')).toContainText('฿800')
      await cards.payCustom(4000)

      await cards.expectBill('จ่ายแล้ว ฿4,000 จาก ฿10,000', 'ต้องจ่ายรอบนี้', '~฿6,000')
      await cards.expectCarousel('บัตรเอทดสอบ', 'จ่าย ~฿6,000')
      await cards.expectToPay(baht(12200))
    })

    test('CD-12 paid card: no minimum, no pay button; an overpayment is carried to the next bill @cards-and-debt', async ({ app, cards }) => {
      await open(app, cards)

      await cards.select('บัตรบีทดสอบ')

      await cards.expectBill('จ่ายครบแล้ว ฿3,000')
      await cards.expectNoBillText('ขั้นต่ำ')
      await expect(cards.payButton()).toHaveCount(0)
      await cards.expectThisCycle('~฿2,500', 'ตัดยอด 24 ธ.ค. 69', 'ครบกำหนด 10 ม.ค. 70')
    })

    test('CD-12 a payment above the bill shows "จ่ายเกิน" (seeded: the pay sheet itself caps at the bill) @cards-and-debt', async ({ app, cards }) => {
      const store = seed.billingExample({ extra: [seed.cardPayment('card-A', 12000, at(12, 10))] }).store
      await open(app, cards, store)

      await cards.select('บัตรเอทดสอบ')

      await cards.expectBill('จ่ายครบแล้ว ฿12,000', 'จ่ายเกิน ฿2,000 หักจากบิลรอบหน้า')
    })

    test('CD-13 past the due date the line is grey and the top box says "ครบกำหนด" @cards-and-debt', async ({ app, cards, page }) => {
      await open(app, cards, undefined, at(12, 26))
      await cards.select('บัตรเอทดสอบ')

      await cards.expectBill('ครบกำหนดไปแล้ว 3 วัน')
      await cards.expectNoRedBill()
      await cards.expectToPay(baht(18700), 'ครบกำหนด 23 ธ.ค.')
      await expect(page.getByText('ครบถัดไป 23 ธ.ค.')).toHaveCount(0)
    })

    test('CD-13 on the due day the top box still says "ครบถัดไป" @cards-and-debt', async ({ app, cards }) => {
      await open(app, cards, undefined, at(12, 23))

      await cards.expectToPay(baht(16200), 'ครบถัดไป 23 ธ.ค.')
    })

    test('CD-14 a bill from a statement shows satang, the tag and the import date; a bill that differs keeps "~" @cards-and-debt', async ({ app, cards }) => {
      const stated = { bill_date: '2026-12-03', bill_total: 10000, bill_minimum: 900, bill_source: 'statement' as const, last_statement_date: '2026-12-03', last_statement_imported_at: at(12, 10).toISOString() }
      const base = seed.billingExample()
      await open(app, cards, { ...base.store, credit_cards: base.store.credit_cards.map((c) => (c.id === 'card-A' ? { ...c, ...stated } : c)) })

      await cards.select('บัตรเอทดสอบ')

      await cards.expectBill('฿10,000.00', 'จาก Statement', 'ตรงกับใบแจ้งยอดที่นำเข้าเมื่อ 10 ธ.ค. 69', 'ขั้นต่ำของบิลนี้', '฿900')
      await cards.expectNoBillText('~฿10,000')
    })

    test('CD-14 a stored total that differs from the app\'s bill is shown as an estimate, no tag @cards-and-debt', async ({ app, cards }) => {
      const stated = { bill_date: '2026-12-03', bill_total: 9000, bill_minimum: 900, bill_source: 'statement' as const, last_statement_date: '2026-12-03', last_statement_imported_at: at(12, 10).toISOString() }
      const base = seed.billingExample()
      await open(app, cards, { ...base.store, credit_cards: base.store.credit_cards.map((c) => (c.id === 'card-A' ? { ...c, ...stated } : c)) })

      await cards.select('บัตรเอทดสอบ')

      await cards.expectBill('~฿10,000')
      await cards.expectNoBillText('จาก Statement')
    })

    test('CD-15 shared limit: both cards show the same free limit and list each other\'s share @cards-and-debt', async ({ app, cards }) => {
      const a = seed.card({ card_name: 'บัตรเอทดสอบ', last_four_digits: '1111', credit_limit: 80000, initial_balance: 10000, limit_group: 'pool-1' })
      const b = seed.card({ card_name: 'บัตรบีทดสอบ', last_four_digits: '2222', credit_limit: 80000, initial_balance: 2000, limit_group: 'pool-1' })
      await app.open(seed.store({ credit_cards: [a, b] }))
      await cards.open()

      await cards.select('บัตรเอทดสอบ')
      await cards.expectLimit('วงเงินร่วม', baht(80000), baht(68000))
      await cards.select('บัตรบีทดสอบ')
      await cards.expectLimit('วงเงินร่วม', baht(80000), baht(68000))
      // The details panel stays open when another card is picked, so open it last.
      await cards.openLimitDetails()
      await expect(cards.limitParts()).toContainText('ใช้โดย บัตรเอทดสอบ')
      await expect(cards.limitParts()).toContainText('วงเงินว่าง')
    })

    test('CD-16 nothing to pay; deleting the card shown goes back to the first card @cards-and-debt', async ({ app, cards }) => {
      await open(app, cards, seed.billingExample({ cards: ['B', 'C'], loan: false }).store)
      await cards.expectNothingToPay()

      await cards.select('บัตรซีทดสอบ')
      await cards.deleteSelected()

      await cards.expectCardCount(1)
      await cards.expectCarousel('บัตรบีทดสอบ', 'จ่ายครบแล้ว')
      await cards.expectBill('จ่ายครบแล้ว ฿3,000')
      await cards.expectLimit('วงเงิน', baht(30000), baht(27500))
    })
  })
})
