import { describe, expect, it } from 'vitest'
import type { CreditCard, Installment, Loan, Transaction } from '../types/database'
import { cycleView, stillToPay } from './billingCycle'
import { cardView, round2 } from './calculators'
import { loanView } from './loans'
import { cardsButtonSubtitle, splitText, summaryCase, summaryTop } from './monthlySummary'

// Fake data only. Months are 0-based: 11 = December.
const TODAY = new Date(2026, 11, 20, 12)
const at = (m: number, day: number, y = 2026) => new Date(y, m, day, 12).toISOString()

const card = (over: Partial<CreditCard>): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day: 3, due_day: 23, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: at(11, 20), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const charge = (cardId: string, amount: number, date: string) => tx({ amount, tx_date: date, payment_method: 'CREDIT_CARD', card_id: cardId })
const pay = (cardId: string, amount: number, date: string) =>
  tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, tx_date: date, card_id: cardId, metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } } })
const loanPay = (amount: number, date: string) => tx({ category: 'ผ่อนสินเชื่อ', amount, tx_date: date, metadata: { loan_id: 'l' } })
const income = (amount: number, date: string) => tx({ type: 'INCOME', category: 'รายรับ', amount, tx_date: date })
const save = (amount: number, transfer: 'deposit' | 'withdraw', date: string) => tx({ type: 'TRANSFER', category: 'ออม/ลงทุน', amount, tx_date: date, metadata: { transfer } })
const loan = (over: Partial<Loan> = {}): Loan => ({
  id: 'l', user_id: 'u', type: 'car', name: 'Fake Car', lender: null, base_balance: 300000, monthly_amount: 6200, due_day: 28, interest_rate: null,
  total_months: 48, paid_months: 10, sort_order: 0, created_at: '', ...over,
})
const views = (cards: CreditCard[], rows: Transaction[], today = TODAY) => cards.map((c) => cycleView(cardView(c, [], [], rows, today), rows, today))

// Worked example of JJ-50, today 20 Dec 2569 --------------------------------

const A = card({ id: 'A', statement_day: 3, due_day: 23, initial_balance: 9300 })
const B = card({ id: 'B', statement_day: 24, due_day: 10, credit_limit: 30000 })
const C = card({ id: 'C', statement_day: 10, due_day: 25, credit_limit: 20000, created_at: at(11, 18) })
const example: Transaction[] = [
  charge('A', 400, at(11, 1)),
  charge('A', 300, at(11, 3)),
  charge('A', 1000, at(11, 4)),
  charge('A', 800, at(11, 20)),
  charge('B', 3000, at(10, 10)),
  pay('B', 3000, at(11, 8)),
  charge('B', 1000, at(11, 5)),
  charge('B', 1500, at(11, 15)),
  charge('C', 400, at(11, 19)),
  tx({ amount: 3000, tx_date: at(11, 2) }),
  tx({ amount: 2000, tx_date: at(11, 12) }),
]
const exViews = views([A, B, C], example)
const exLoans = [loanView(loan(), example, TODAY)]

describe('worked example, case 3 (cards + loan)', () => {
  const top = summaryTop(example, exViews, exLoans, 2026, 11, TODAY)

  it('ใช้ไป ฿10,400', () => expect(top.spent).toBe(10400))
  it('split "จ่ายสด/โอน ฿5,000 · รูดบัตร ฿700 · ยังไม่ตัดรอบบิล ~฿4,700"', () => {
    expect(splitText(top.parts)).toBe('จ่ายสด/โอน ฿5,000 · รูดบัตร ฿700 · ยังไม่ตัดรอบบิล ~฿4,700')
  })
  it('box 3 "จ่ายหนี้ + เก็บ" with split bar and button', () => {
    expect(top.kind).toBe('debt')
    expect(top.box3.label).toBe('จ่ายหนี้ + เก็บ')
    expect(top.showCards).toBe(true)
  })
  it('box 3 counts the ฿3,000 paid on card B this month', () => expect(top.box3).toMatchObject({ value: 3000, cardPaid: 3000, loanPaid: 0, saved: 0 }))
  it('button "บิลที่ยังต้องจ่าย ฿10,000 · ครบถัดไป 23 ธ.ค."', () => {
    expect(cardsButtonSubtitle(stillToPay(exViews, exLoans).cards, TODAY)).toBe('บิลที่ยังต้องจ่าย ฿10,000 · ครบถัดไป 23 ธ.ค.')
  })
  it('ยังไม่ตัดรอบบิล equals the sum of every card\'s spending this cycle (money rule 8)', () => {
    expect(top.split.unbilled).toBe(exViews.reduce((n, v) => n + v.cycleSpend, 0))
  })
  it('bar shares add up to 100%', () => {
    expect(top.parts.reduce((n, p) => n + p.percent, 0)).toBeCloseTo(100)
    expect(top.parts.find((p) => p.key === 'cash')!.percent).toBeCloseTo((5000 / 10400) * 100)
  })
})

describe('cases', () => {
  it('no card, no loan: "เก็บเงิน", no split bar, no button (R0b)', () => {
    const rows = [tx({ amount: 500 }), save(2000, 'deposit', at(11, 10))]
    const top = summaryTop(rows, [], [], 2026, 11, TODAY)
    expect(top).toMatchObject({ kind: 'save', showCards: false, spent: 500, box3: { label: 'เก็บเงิน', value: 2000, saved: 2000 } })
  })

  it('cards, no loan: "จ่ายบัตร + เก็บ" (R0c)', () => {
    const top = summaryTop(example, exViews, [], 2026, 11, TODAY)
    expect(top).toMatchObject({ kind: 'cards', showCards: true, box3: { label: 'จ่ายบัตร + เก็บ' } })
  })

  it('loan only: case 3 without split bar and button', () => {
    const top = summaryTop([], [], exLoans, 2026, 11, TODAY)
    expect(top).toMatchObject({ kind: 'debt', showCards: false })
  })

  it('a closed loan with no payment this month does not make it case 3', () => {
    const closed = loanView(loan({ base_balance: 0, paid_months: 48 }), [], TODAY)
    expect(closed.closed).toBe(true)
    expect(summaryTop([], [], [closed], 2026, 11, TODAY).kind).toBe('save')
  })

  it('a loan closed by a payment this month still counts', () => {
    const rows = [loanPay(6200, at(11, 15))]
    const closed = loanView(loan({ base_balance: 6200, paid_months: 47 }), rows, TODAY)
    expect(closed.closed).toBe(true)
    expect(summaryTop(rows, [], [closed], 2026, 11, TODAY).kind).toBe('debt')
  })

  it('summaryCase', () => {
    expect([summaryCase(false, false), summaryCase(true, false), summaryCase(true, true), summaryCase(false, true)]).toEqual(['save', 'cards', 'debt', 'debt'])
  })
})

describe('box 3 and loan payments', () => {
  it('card payments + loan payments + net savings, with satang', () => {
    const rows = [...example, loanPay(6200.5, at(11, 15)), save(1000, 'deposit', at(11, 1)), save(250.25, 'withdraw', at(11, 5))]
    const top = summaryTop(rows, exViews, exLoans, 2026, 11, TODAY)
    expect(top.box3).toMatchObject({ cardPaid: 3000, loanPaid: 6200.5, saved: 749.75, value: 9950.25 })
  })

  it('net savings below 0 add nothing', () => {
    const top = summaryTop([save(500, 'withdraw', at(11, 5))], [], [], 2026, 11, TODAY)
    expect(top.box3).toMatchObject({ saved: 0, value: 0 })
  })

  it('a loan payment is never in ใช้ไป, จ่ายสด/โอน or the categories', () => {
    const rows = [...example, loanPay(6200, at(11, 15))]
    const top = summaryTop(rows, exViews, exLoans, 2026, 11, TODAY)
    expect(top.spent).toBe(10400)
    expect(top.split.cash).toBe(5000)
    expect(top.summary.expense).toBe(10400)
    expect(top.summary.categories.some((c) => c.category === 'ผ่อนสินเชื่อ')).toBe(false)
  })

  it('a wallet move is not savings', () => {
    const rows = [tx({ type: 'TRANSFER', category: 'ออม/ลงทุน', amount: 900, metadata: { transfer: 'wallet' } })]
    expect(summaryTop(rows, [], [], 2026, 11, TODAY).box3.value).toBe(0)
  })
})

describe('income', () => {
  it('฿2,000 received and ฿30,000 to come: เงินเข้า ฿2,000, รอเข้า ฿30,000', () => {
    const top = summaryTop([income(2000, at(11, 5))], [], [], 2026, 11, TODAY, 30000)
    expect([top.income, top.toCome]).toEqual([2000, 30000])
  })

  it('a past month has nothing to come', () => {
    const top = summaryTop([income(2000, at(10, 5))], [], [], 2026, 10, TODAY, 30000)
    expect([top.income, top.toCome]).toEqual([2000, 0])
  })
})

describe('past month and edge cases', () => {
  it('a past month shows no "ยังไม่ตัดรอบบิล" (PO answer c)', () => {
    const top = summaryTop(example, exViews, exLoans, 2026, 10, TODAY)
    expect(top.parts.map((p) => p.key)).toEqual(['cash', 'card'])
    expect(top.split.unbilled).toBe(0)
    expect(splitText(top.parts)).toBe('จ่ายสด/โอน ฿0 · รูดบัตร ฿3,000')
  })

  it('nothing spent: shares are 0, not NaN', () => {
    const top = summaryTop([], exViews, [], 2026, 11, TODAY)
    expect(top.parts.map((p) => p.percent)).toEqual([0, 0, 0])
  })

  it('card added this month: all its charges are unbilled until its first statement', () => {
    const N = card({ id: 'N', statement_day: 25, due_day: 10, created_at: at(11, 2) })
    const rows = [charge('N', 600, at(11, 3)), charge('N', 400, at(11, 19))]
    const top = summaryTop(rows, views([N], rows), [], 2026, 11, TODAY)
    expect(top.split).toMatchObject({ billed: 0, unbilled: 1000, total: 1000 })
  })
})

describe('cardsButtonSubtitle', () => {
  it('nothing due: "ไม่มีบิลที่ยังต้องจ่าย"', () => {
    const paidOnly = exViews.filter((v) => v.card.id !== 'A')
    expect(cardsButtonSubtitle(stillToPay(paidOnly, []).cards, TODAY)).toBe('ไม่มีบิลที่ยังต้องจ่าย')
  })

  it('satang and the nearest due date of several cards', () => {
    expect(cardsButtonSubtitle({ total: 1234.5, count: 2, nextDue: new Date(2027, 0, 10), lastDue: new Date(2027, 0, 25) }, TODAY)).toBe(
      'บิลที่ยังต้องจ่าย ฿1,234.50 · ครบถัดไป 10 ม.ค.',
    )
  })

  it('a past nearest due date reads "ครบกำหนด" (overdue), today still "ครบถัดไป"', () => {
    const cards = { total: 10000, count: 1, nextDue: new Date(2026, 11, 23), lastDue: new Date(2026, 11, 23) }
    expect(cardsButtonSubtitle(cards, new Date(2026, 11, 26, 12))).toBe('บิลที่ยังต้องจ่าย ฿10,000 · ครบกำหนด 23 ธ.ค.')
    expect(cardsButtonSubtitle(cards, new Date(2026, 11, 23, 12))).toBe('บิลที่ยังต้องจ่าย ฿10,000 · ครบถัดไป 23 ธ.ค.')
  })
})

// Tester edge cases (JJ-53) --------------------------------------------------

const inst = (over: Partial<Installment> = {}): Installment => ({
  id: 'i', user_id: 'u', card_id: 'A', item_name: 'Fake TV', total_amount: 12000, monthly_amount: 1000, total_months: 12, paid_months: 2, created_at: '', ...over,
})
const viewsWith = (cards: CreditCard[], plans: Installment[], rows: Transaction[], today: Date) =>
  cards.map((c) => cycleView(cardView(c, plans.filter((p) => p.card_id === c.id), [], rows, today), rows, today))

describe('nothing counted twice between ใช้ไป, จ่ายสด/โอน and box 3', () => {
  const rows = [
    ...example,
    loanPay(6200, at(11, 15)),
    save(1500, 'deposit', at(11, 6)),
    tx({ type: 'TRANSFER', category: 'ออม/ลงทุน', amount: 700, metadata: { transfer: 'wallet' } }),
    income(30000, at(11, 1)),
  ]
  const top = summaryTop(rows, exViews, exLoans, 2026, 11, TODAY)

  it('ใช้ไป = sum of the parts, and = EXPENSE rows (no loan) + installment periods billed this month', () => {
    expect(top.spent).toBe(top.split.cash + top.split.billed + top.split.installments + top.split.unbilled)
    expect(top.spent).toBe(top.summary.expense + top.split.installments)
  })
  it('box 3 = bill payments + loan payments + net savings, none of them in ใช้ไป', () => {
    expect(top.box3).toMatchObject({ cardPaid: 3000, loanPaid: 6200, saved: 1500, value: 10700 })
    expect(top.spent).toBe(10400)
  })
  it('income is not touched by loans, payments or transfers', () => expect(top.income).toBe(30000))
  it('a negative "to come" shows nothing', () => expect(summaryTop([], [], [], 2026, 11, TODAY, -500).toCome).toBe(0))
})

describe('installment periods in ใช้ไป', () => {
  // JJ-117: billed in the app from the 3 Dec statement on.
  const plan = inst({ paid_as_of: '2026-12-02' })
  it('a period billed on this month\'s statement is in รูดบัตร once', () => {
    const v = viewsWith([A, B, C], [plan], example, TODAY)
    const top = summaryTop(example, v, [], 2026, 11, TODAY)
    expect(top.split.installments).toBe(1000)
    expect(top.parts.find((p) => p.key === 'card')!.value).toBe(1700)
    expect(top.spent).toBe(top.summary.expense + 1000)
  })
  it('pie note (JJ-61): X = split.installments, so pie รวม + X = ใช้ไป; none billed = 0 (no note)', () => {
    const v = viewsWith([A, B, C], [plan], example, TODAY)
    const top = summaryTop(example, v, [], 2026, 11, TODAY)
    expect(top.split.installments).toBe(1000)
    expect(round2(top.summary.expense + top.split.installments)).toBe(top.spent)
  })
  it('statement day not reached yet: no period this month', () => {
    const early = new Date(2026, 11, 2, 12)
    const v = viewsWith([A, B, C], [plan], example, early)
    expect(summaryTop(example, v, [], 2026, 11, early).split.installments).toBe(0)
  })
})

describe('money rule 8: ยังไม่ตัดรอบบิล = sum of every card\'s spending this cycle', () => {
  // Card B cuts on the 24th; on 20 Dec its cycle started 25 Nov. Charges of 25-30 Nov are in the
  // cycle but in November's summary, so December's "ยังไม่ตัดรอบบิล" misses them.
  // PO (JJ-53): the summary counts this calendar month only, so this difference is expected.
  const rows = [...example, charge('B', 600, at(10, 27))]
  const v = views([A, B, C], rows)
  it('the cycle of B holds the 27 Nov charge', () => expect(v.find((x) => x.card.id === 'B')!.cycleSpend).toBe(3100))
  it('a cycle that started last month: ยังไม่ตัดรอบบิล leaves out last month\'s charges (documented difference)', () => {
    const top = summaryTop(rows, v, [], 2026, 11, TODAY)
    const cycles = round2(v.reduce((n, x) => n + x.cycleSpend, 0))
    expect([top.split.unbilled, cycles]).toEqual([4700, 5300])
    expect(round2(cycles - top.split.unbilled)).toBe(600)
  })
  it('today: Dec charges only (4,700), November shows the 27 Nov charge as รูดบัตร', () => {
    expect(summaryTop(rows, v, [], 2026, 11, TODAY).split.unbilled).toBe(4700)
    expect(summaryTop(rows, v, [], 2026, 10, TODAY).split).toMatchObject({ billed: 3600, unbilled: 0 })
  })

  it('overpaid card: cycleSpend is lowered, ยังไม่ตัดรอบบิล is not (spending stays spending)', () => {
    const over = [charge('A', 1000, at(11, 10)), pay('A', 3000, at(11, 5))]
    const card1 = card({ id: 'A', statement_day: 3, due_day: 23, initial_balance: 2000 })
    const v1 = views([card1], over)
    expect(v1[0]).toMatchObject({ overpaid: 1000, cycleSpend: 0, cycleCharges: 1000 })
    const top = summaryTop(over, v1, [], 2026, 11, TODAY)
    expect(top.split.unbilled).toBe(1000)
    expect(top.box3.cardPaid).toBe(3000)
  })
})

describe('dates', () => {
  it('year rollover: January shows only January charges as unbilled, December becomes a past month', () => {
    const jan5 = new Date(2027, 0, 5, 12)
    const rows = [charge('B', 800, at(11, 26)), charge('B', 200, at(0, 3, 2027)), loanPay(6200, at(11, 31)), tx({ amount: 50, tx_date: at(0, 1, 2027) })]
    const v = views([B], rows, jan5)
    expect(v[0].statementDate).toEqual(new Date(2026, 11, 24))
    const jan = summaryTop(rows, v, [], 2027, 0, jan5)
    expect(jan.split).toMatchObject({ cash: 50, billed: 0, unbilled: 200, total: 250 })
    expect(jan.box3.loanPaid).toBe(0)
    const dec = summaryTop(rows, v, [], 2026, 11, jan5)
    expect(dec.parts.map((p) => p.key)).toEqual(['cash', 'card'])
    expect(dec.split).toMatchObject({ billed: 800, unbilled: 0 })
    expect(dec.box3.loanPaid).toBe(6200)
    expect(dec.kind).toBe('debt')
  })

  it('statement day 31 in February: cuts on the 28th', () => {
    const D = card({ id: 'D', statement_day: 31, due_day: 15 })
    const rows = [charge('D', 300, at(1, 10, 2027)), charge('D', 200, at(1, 28, 2027))]
    const feb27 = new Date(2027, 1, 27, 12)
    expect(summaryTop(rows, views([D], rows, feb27), [], 2027, 1, feb27).split).toMatchObject({ billed: 0, unbilled: 500 })
    const feb28 = new Date(2027, 1, 28, 12)
    expect(summaryTop(rows, views([D], rows, feb28), [], 2027, 1, feb28).split).toMatchObject({ billed: 500, unbilled: 0 })
  })
})

describe('satang and odd rows', () => {
  it('sums with satang come out exact', () => {
    const rows = [tx({ amount: 0.1 }), tx({ amount: 0.2 }), charge('C', 0.7, at(11, 19)), loanPay(0.1, at(11, 3)), save(0.2, 'deposit', at(11, 4))]
    const top = summaryTop(rows, views([C], rows), exLoans, 2026, 11, TODAY)
    expect(top.split).toMatchObject({ cash: 0.3, unbilled: 0.7, total: 1 })
    expect(top.box3.value).toBe(0.3)
  })

  it('zero-amount rows change nothing and shares stay finite', () => {
    const top = summaryTop([tx({ amount: 0 }), loanPay(0, at(11, 3))], [], [], 2026, 11, TODAY)
    expect(top.spent).toBe(0)
    expect(top.parts.every((p) => Number.isFinite(p.percent))).toBe(true)
    // A zero loan payment does not make it case 3.
    expect(top.kind).toBe('save')
  })

  it('a deleted loan\'s payment this month still makes it case 3 (row kept in history)', () => {
    expect(summaryTop([loanPay(6200, at(11, 3))], [], [], 2026, 11, TODAY)).toMatchObject({ kind: 'debt', showCards: false, box3: { value: 6200 } })
  })

  it('all cards deleted mid-month: case 1, no split bar', () => {
    const rows = [tx({ amount: 500 })]
    expect(summaryTop(rows, [], [], 2026, 11, TODAY)).toMatchObject({ kind: 'save', showCards: false, spent: 500 })
  })

  // Not reachable from the app today: payLoan always records cash, and editing a loan row
  // (editPayment) never changes its payment method. If a loan row ever lands on a card, it is in
  // box 3 (loanPaid) AND in รูดบัตร / ยังไม่ตัดรอบบิล: counted twice.
  it('a loan payment put on a card (unreachable) is counted in box 3 and in ใช้ไป', () => {
    const onCard = tx({ category: 'ผ่อนสินเชื่อ', amount: 6200, tx_date: at(11, 15), payment_method: 'CREDIT_CARD', card_id: 'A', metadata: { loan_id: 'l' } })
    const rows = [...example, onCard]
    const top = summaryTop(rows, views([A, B, C], rows), exLoans, 2026, 11, TODAY)
    expect(top.box3.loanPaid).toBe(6200)
    expect(top.summary.expense).toBe(10400)
    expect(top.split.unbilled).toBe(10900)
    expect(top.spent).toBe(16600)
  })
})
