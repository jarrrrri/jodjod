import { describe, expect, it } from 'vitest'
import type { CreditCard, Loan, Transaction } from '../types/database'
import { cycleView, stillToPay } from './billingCycle'
import { cardView } from './calculators'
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
    expect(cardsButtonSubtitle(stillToPay(exViews, exLoans).cards)).toBe('บิลที่ยังต้องจ่าย ฿10,000 · ครบถัดไป 23 ธ.ค.')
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
    expect(cardsButtonSubtitle(stillToPay(paidOnly, []).cards)).toBe('ไม่มีบิลที่ยังต้องจ่าย')
  })

  it('satang and the nearest due date of several cards', () => {
    expect(cardsButtonSubtitle({ total: 1234.5, count: 2, nextDue: new Date(2027, 0, 10), lastDue: new Date(2027, 0, 25) })).toBe(
      'บิลที่ยังต้องจ่าย ฿1,234.50 · ครบถัดไป 10 ม.ค.',
    )
  })
})
