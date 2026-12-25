import { describe, expect, it } from 'vitest'
import type { CreditCard, Loan, Transaction } from '../types/database'
import { cycleView, type CycleView } from './billingCycle'
import { cardView } from './calculators'
import { bahtExact, billAmount, billsToPay, carouselLabel, dueCountdown, estimate } from './cycleText'
import { loanView } from './loans'

// Fake data only: the worked example of JJ-50, today 20 Dec 2569. Months are 0-based.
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
const cycle = (c: CreditCard, rows: Transaction[], today = TODAY) => cycleView(cardView(c, [], [], rows, today), rows, today)
const loan: Loan = {
  id: 'l', user_id: 'u', type: 'car', name: 'Fake Car', lender: null, base_balance: 300000, monthly_amount: 6200, due_day: 28, interest_rate: null,
  total_months: 48, paid_months: 10, sort_order: 0, created_at: '',
}

const A = card({ id: 'A', statement_day: 3, due_day: 23, initial_balance: 9300 })
const B = card({ id: 'B', statement_day: 24, due_day: 10, credit_limit: 30000 })
const C = card({ id: 'C', statement_day: 10, due_day: 25, credit_limit: 20000 })
const example = [
  charge('A', 400, at(11, 1)), charge('A', 300, at(11, 3)), charge('A', 1000, at(11, 4)), charge('A', 800, at(11, 20)),
  charge('B', 3000, at(10, 10)), pay('B', 3000, at(11, 8)), charge('B', 1000, at(11, 5)), charge('B', 1500, at(11, 15)),
  charge('C', 400, at(11, 19)),
]
const [vA, vB, vC] = [A, B, C].map((c) => cycle(c, example))

describe('worked example (20 Dec 2569)', () => {
  it('carousel: A "จ่าย ~฿10,000", B "จ่ายครบแล้ว", C "ยังไม่มีบิล"', () => {
    expect([vA, vB, vC].map(carouselLabel)).toEqual(['จ่าย ~฿10,000', 'จ่ายครบแล้ว', 'ยังไม่มีบิล'])
  })
  it('A is due in 3 days; B and C show no countdown', () => {
    expect([vA, vB, vC].map(dueCountdown)).toEqual(['อีก 3 วัน', '', ''])
  })
  it('spending this cycle is an estimate', () => {
    expect([vA, vB, vC].map((v) => estimate(v.cycleSpend))).toEqual(['~฿1,800', '~฿2,500', '~฿400'])
  })
  it('top box: ฿16,200 (A ฿10,000 + loan ฿6,200), next due 23 Dec', () => {
    const box = billsToPay([vA, vB, vC], [loanView(loan, example, TODAY)])
    expect(box).toMatchObject({ total: 16200, cards: 10000, loans: 6200 })
    expect(box.nextDue).toEqual(new Date(2026, 11, 23))
  })
})

describe('billAmount', () => {
  it('shows a statement amount with satang and no ~, a typed one as is, else ~', () => {
    expect(billAmount({ exactSource: 'statement' }, 10000)).toBe('฿10,000.00')
    expect(billAmount({ exactSource: 'statement' }, 1234.5)).toBe('฿1,234.50')
    expect(billAmount({ exactSource: 'edited' }, 1234.5)).toBe('฿1,234.50')
    expect(billAmount({ exactSource: 'typed' }, 10000)).toBe('฿10,000')
    expect(billAmount({ exactSource: null }, 6000)).toBe('~฿6,000')
  })
  it('bahtExact keeps the sign', () => expect(bahtExact(-5)).toBe('-฿5.00'))
})

describe('states', () => {
  it('partial: A after paying ฿4,000 shows "จ่าย ~฿6,000"', () => {
    const v = cycle(A, [...example, pay('A', 4000, at(11, 20))])
    expect(v.state).toBe('partial')
    expect(carouselLabel(v)).toBe('จ่าย ~฿6,000')
    expect(dueCountdown(v)).toBe('อีก 3 วัน')
  })
  it('due today', () => {
    const v = cycle(A, example, new Date(2026, 11, 23, 9))
    expect(dueCountdown(v)).toBe('วันนี้')
  })
  it('overdue: grey "ครบกำหนดไปแล้ว N วัน" until the next statement date', () => {
    const v = cycle(A, example, new Date(2026, 11, 26, 9))
    expect(v.state).toBe('overdue')
    expect(dueCountdown(v)).toBe('ครบกำหนดไปแล้ว 3 วัน')
    expect(carouselLabel(v)).toBe('จ่าย ~฿10,000')
  })
  it('statement imported for the latest statement date: exact, with satang', () => {
    const imported = tx({ amount: 700.25, tx_date: at(11, 2), payment_method: 'CREDIT_CARD', card_id: 'S', metadata: { statement: { fp: 'f', line: '1', at: '2026-12-05T10:00:00Z', period: '2026-12-03' } } })
    const v = cycle(card({ id: 'S', bill_date: '2026-12-03', bill_total: 700.25, bill_source: 'statement' }), [imported])
    expect(v.exactSource).toBe('statement')
    expect(carouselLabel(v)).toBe('จ่าย ฿700.25')
  })
})

describe('billsToPay', () => {
  it('is 0 with no date when nothing is left to pay', () => {
    expect(billsToPay([vB, vC], [])).toEqual({ total: 0, cards: 0, loans: 0, nextDue: null })
  })
  it('takes the loan date when it is nearer than every card', () => {
    const early = loanView({ ...loan, due_day: 21 }, [], TODAY)
    expect(billsToPay([vA] as CycleView[], [early]).nextDue).toEqual(early.dueDate)
  })
})
