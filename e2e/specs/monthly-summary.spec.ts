import { expect, test } from '../support/fixtures'
import { baht } from '../support/money'
import { TRANSFER_CATEGORY } from '../../src/types/database'
import { at, seed, TODAY_20_DEC } from '../support/seed'

// Flows: docs/REGRESSION.md, feature "monthly-summary" (R12): MS-1 and, with today fixed to 20 Dec 2569 (JJ-53, JJ-60), MS-1 ... MS-8 on the JJ-50 worked example and AS-1 ... AS-10 (JJ-54 "สรุปบัตรทุกใบ").
// Other tests: today is 15 Dec 2026, shown as ธ.ค. 2569.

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
  // JJ-53: the three cases of the top boxes, on the worked example --------------------------

  test.describe('JJ-53 top boxes (today 20 Dec 2569)', () => {
    test('MS-1 worked example: spent, debt box and the split bar (case 3) @monthly-summary @smoke', async ({ app, summary }) => {
      await app.open(seed.billingExample().store, { today: TODAY_20_DEC })

      await summary.open()

      await summary.expectTotal('ใช้ไป', baht(10400))
      await summary.expectBox3('จ่ายหนี้ + เก็บ', baht(3000))
      await summary.expectSplit('จ่ายสด/โอน ฿5,000 · รูดบัตร ฿700 · ยังไม่ตัดรอบบิล ~฿4,700')
    })

    test('MS-2 no card, no loan: savings box, no split bar, no all-cards button @monthly-summary', async ({ app, summary }) => {
      const savings = seed.wallet({ id: 'wallet-save', kind: 'save', type: 'บัญชีออมทรัพย์', name: 'เงินเก็บทดสอบ', base_amount: 0, sort_order: 2 })
      const deposit = seed.tx({ type: 'TRANSFER', category: TRANSFER_CATEGORY, item_title: 'ฝากเงินทดสอบ', amount: 2000, account_id: savings.id, metadata: { transfer: 'deposit' } })
      await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 5000 }), savings], transactions: [seed.tx({ item_title: 'ข้าว', amount: 500 }), deposit] }))

      await summary.open()

      await summary.expectBox3('เก็บเงิน', baht(2000))
      await summary.expectNoSplit()
      await expect(summary.allCardsButton()).toHaveCount(0)
    })

    test('MS-3 one card, no loan: "จ่ายบัตร + เก็บ" and the split bar @monthly-summary', async ({ app, summary }) => {
      const card = seed.card({ id: 'card-1', initial_balance: 0 })
      await app.open(seed.store({ credit_cards: [card], transactions: [seed.charge(card.id, 300, at(12, 14))] }))

      await summary.open()

      await summary.expectBox3('จ่ายบัตร + เก็บ', baht(0))
      expect(await summary.splitText()).toContain('จ่ายสด/โอน')
    })

    test('MS-4 loan only: payment counts in the debt box, not in spending, no split bar @monthly-summary', async ({ app, summary, page }) => {
      const car = seed.loan({ id: 'loan-car', name: 'รถทดสอบ', base_balance: 300000, monthly_amount: 6200, due_day: 28, total_months: 48, paid_months: 10 })
      const payment = seed.tx({ category: 'ผ่อนสินเชื่อ', item_title: 'ผ่อนรถทดสอบ', amount: 6200, metadata: { loan_id: car.id } })
      await app.open(seed.store({ accounts: [seed.mainWallet({ base_amount: 20000 })], loans: [car], transactions: [seed.tx({ item_title: 'ข้าว', amount: 100 }), payment] }))

      await summary.open()

      await summary.expectBox3('จ่ายหนี้ + เก็บ', baht(6200))
      await summary.expectTotal('ใช้ไป', baht(100))
      await summary.expectNoSplit()
      await expect(page.getByText('ผ่อนสินเชื่อ')).toHaveCount(0)
    })

    test('MS-5 income still to come shows under เงินเข้า, and hides when nothing is due @monthly-summary', async ({ app, summary }) => {
      const salary = seed.subscription({ kind: 'in', service_name: 'เงินเดือนทดสอบ', monthly_amount: 30000, billing_day: 28, category: 'รายรับ' })
      await app.open(seed.store({ subscriptions: [salary], transactions: [seed.tx({ type: 'INCOME', category: 'รายรับ', item_title: 'โบนัสทดสอบ', amount: 2000 })] }), { today: TODAY_20_DEC })

      await summary.open()

      await summary.expectTotal('เงินเข้า', baht(2000))
      await summary.expectToCome(baht(30000))
    })

    test('MS-5 with no income to come there is no "รอเข้า" line @monthly-summary', async ({ app, summary }) => {
      await app.open(seed.store({ transactions: [seed.tx({ type: 'INCOME', category: 'รายรับ', item_title: 'โบนัสทดสอบ', amount: 2000 })] }), { today: TODAY_20_DEC })

      await summary.open()

      await summary.expectToCome(null)
    })

    test('MS-6 last month: no "ยังไม่ตัดรอบบิล" and no "รอเข้า" @monthly-summary', async ({ app, summary }) => {
      await app.open(seed.billingExample().store, { today: TODAY_20_DEC })
      await summary.open()

      await summary.pickMonth(1)

      await summary.expectMonth('พฤศจิกายน 2569')
      const split = await summary.splitText()
      expect(split).toContain('จ่ายสด/โอน')
      expect(split).toContain('รูดบัตร')
      expect(split).not.toContain('ยังไม่ตัดรอบบิล')
      await summary.expectToCome(null)
    })

    test('MS-7 the all-cards button shows the bills to pay, then "ไม่มีบิลที่ยังต้องจ่าย" once paid @monthly-summary', async ({ app, summary, cards }) => {
      await app.open(seed.billingExample().store, { today: TODAY_20_DEC })
      await summary.open()
      await summary.expectAllCardsSubtitle('บิลที่ยังต้องจ่าย ฿10,000 · ครบถัดไป 23 ธ.ค.')

      await cards.open()
      await cards.select('บัตรเอทดสอบ')
      await cards.openPay()
      await cards.confirmPay(baht(10000))
      await summary.open()

      await summary.expectAllCardsSubtitle('ไม่มีบิลที่ยังต้องจ่าย')
    })

    test.describe('MS-8 on a 390x844 screen', () => {
      test.use({ viewport: { width: 390, height: 844 } })

      test('MS-8 at least half of the day calendar shows without scrolling @monthly-summary', async ({ app, summary }) => {
        await app.open(seed.billingExample().store, { today: TODAY_20_DEC })

        await summary.open()

        expect(await summary.calendarVisibleShare()).toBeGreaterThanOrEqual(0.5)
      })
    })
  })

  // JJ-54: "สรุปบัตรทุกใบ" ----------------------------------------------------------------------

  test.describe('JJ-54 all cards (today 20 Dec 2569)', () => {
    const NOW_TITLE = 'แต่ละใบใช้ไปเท่าไหร่เดือนนี้'
    const openPage = async (app: { open: (s?: ReturnType<typeof seed.store>, o?: { today?: Date }) => Promise<void> }, summary: { open: () => Promise<void>; openAllCards: () => Promise<void> }, store = seed.billingExample().store, today = TODAY_20_DEC) => {
      await app.open(store, { today })
      await summary.open()
      await summary.openAllCards()
    }

    test('AS-1 (ก) total bills, count, due date and the next due @monthly-summary @smoke', async ({ app, summary, allCards }) => {
      await openPage(app, summary)

      await allCards.expectText('บิลที่ยังต้องจ่าย', 'บิลที่ยังต้องจ่ายทั้งหมด', baht(10000), '1 ใบ · ครบ 23 ธ.ค.', `ครบถัดไป 23 ธ.ค. ${baht(10000)}`)
    })

    test('AS-2 (ข) split by how the money left; ใช้ไป equals the summary @monthly-summary', async ({ app, summary, allCards }) => {
      await openPage(app, summary)

      await allCards.expectText('ยอดใช้แยกตามการตัดเงิน', 'จ่ายสด/โอน', baht(5000), 'รูดบัตรอยู่ในบิลแล้ว', baht(700), 'งวดผ่อนในบิล', 'ยังไม่ตัดรอบบิล', `~${baht(4700)}`)
      expect(await allCards.total('ยอดใช้แยกตามการตัดเงิน', 'ใช้ไป')).toBe(baht(10400))
    })

    test('AS-3 (ค) cards with a bill by due date; paid is faded; a new card is not listed @monthly-summary', async ({ app, summary, allCards }) => {
      await openPage(app, summary)

      expect(await allCards.dueOrder()).toEqual(['บัตรบีทดสอบ', 'บัตรเอทดสอบ'])
      await allCards.expectText('ต้องจ่ายวันไหน', '~฿10,000', 'อีก 3 วัน', 'จ่ายครบแล้ว')
      await expect(allCards.paidRows()).toHaveCount(1)
      await expect(allCards.paidRows()).toContainText('บัตรบีทดสอบ')
      await allCards.expectNoText('ต้องจ่ายวันไหน', 'บัตรซีทดสอบ')
    })

    test('AS-4 (ง) every card by its next statement date with the spending so far @monthly-summary', async ({ app, summary, allCards }) => {
      await openPage(app, summary)

      expect(await allCards.nextStatementOrder()).toEqual(['บัตรบีทดสอบ', 'บัตรเอทดสอบ', 'บัตรซีทดสอบ'])
      await allCards.expectText('ตัดยอดรอบถัดไป', 'ตัดยอด 24 ธ.ค. · ครบกำหนด 10 ม.ค.', '~฿2,500', 'ตัดยอด 3 ม.ค. · ครบกำหนด 23 ม.ค.', '~฿1,800', 'ตัดยอด 10 ม.ค. · ครบกำหนด 25 ม.ค.', '~฿400')
    })

    test('AS-5 (จ) per card spending, "ยังไม่มีบิล" on the new card, total of all cards @monthly-summary', async ({ app, summary, allCards }) => {
      await openPage(app, summary)

      await allCards.expectText(NOW_TITLE, 'ครบกำหนดชำระ 23 ธ.ค. · ต้องจ่าย ~฿10,000', 'บิลครบกำหนด 10 ธ.ค. · จ่ายครบแล้ว', 'ยังไม่มีบิล')
      // บัตรซี spent least (฿400), so it is the last card row.
      expect((await allCards.section(NOW_TITLE).locator('span.truncate').allInnerTexts()).at(-1)).toBe('บัตรซีทดสอบ')
      // รูดบัตร ฿700 + ยังไม่ตัดรอบบิล ~฿4,700 of (ข).
      expect(await allCards.total(NOW_TITLE, 'รวมทุกใบ')).toBe(baht(5400))
    })

    test('AS-6 every bill paid: (ก) says there is nothing to pay @monthly-summary', async ({ app, summary, cards, allCards }) => {
      await app.open(seed.billingExample().store, { today: TODAY_20_DEC })
      await cards.open()
      await cards.select('บัตรเอทดสอบ')
      await cards.openPay()
      await cards.confirmPay(baht(10000))
      await summary.open()
      await summary.openAllCards()

      await allCards.expectText('บิลที่ยังต้องจ่าย', 'ไม่มีบิลที่ยังต้องจ่าย')
    })

    test('AS-7 a bill past its due date is on top of (ค) with a grey "ครบกำหนดไปแล้ว" @monthly-summary', async ({ app, summary, allCards }) => {
      await openPage(app, summary, undefined, at(12, 26))

      expect((await allCards.dueOrder())[0]).toBe('บัตรเอทดสอบ')
      await allCards.expectText('ต้องจ่ายวันไหน', 'ครบกำหนดไปแล้ว 3 วัน')
    })

    test('AS-8 a past month hides (ค), (ง) and "ยังไม่ตัดรอบบิล"; (จ) shows that month\'s spending @monthly-summary', async ({ app, summary, allCards }) => {
      await app.open(seed.billingExample().store, { today: TODAY_20_DEC })
      await summary.open()
      await summary.pickMonth(1)
      await summary.openAllCards()

      await allCards.expectSectionHidden('ต้องจ่ายวันไหน')
      await allCards.expectSectionHidden('ตัดยอดรอบถัดไป')
      await allCards.expectNoText('ยอดใช้แยกตามการตัดเงิน', 'ยังไม่ตัดรอบบิล')
      await allCards.expectText('แต่ละใบใช้ไปเท่าไหร่เดือนนั้น', 'บัตรบีทดสอบ', baht(3000))
    })

    test('AS-9 back returns to the monthly summary at the same month @monthly-summary', async ({ app, summary, allCards }) => {
      await app.open(seed.billingExample().store, { today: TODAY_20_DEC })
      await summary.open()
      await summary.pickMonth(1)
      await summary.openAllCards()

      await allCards.back()

      await summary.expectMonth('พฤศจิกายน 2569')
    })

    test('AS-10 a deleted card\'s charges show as "บัตรที่ลบแล้ว" before the total @monthly-summary', async ({ app, summary, cards, allCards }) => {
      await app.open(seed.billingExample().store, { today: TODAY_20_DEC })
      await cards.open()
      await cards.select('บัตรซีทดสอบ')
      await cards.deleteSelected()
      await summary.open()
      await summary.openAllCards()

      await allCards.expectText(NOW_TITLE, 'บัตรที่ลบแล้ว', baht(400))
      await allCards.expectNoText(NOW_TITLE, 'บัตรซีทดสอบ')
      expect(await allCards.total(NOW_TITLE, 'รวมทุกใบ')).toBe(baht(5400))
    })
  })
})
