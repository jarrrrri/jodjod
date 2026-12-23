// JJ-51 QA: what the cards tab and PaySheet rely on from billingCycle / calculators / cycleText.
// Fake data only. Months are 0-based: 11 = December.
import { describe, expect, it } from 'vitest'
import type { CreditCard, Installment, Loan, PayType, Transaction } from '../types/database'
import { cycleView, freeLimit } from './billingCycle'
import { allocatePayment, cardView, limitPools, poolKey } from './calculators'
import { billsToPay, carouselLabel, dueCountdown, limitBar, nextDueLabel } from './cycleText'
import { loanView } from './loans'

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
const plan = (over: Partial<Installment> = {}): Installment => ({
  id: 'i1', user_id: 'u', card_id: 'c', item_name: 'Fake Phone', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4, created_at: '', ...over,
})
const loan = (over: Partial<Loan> = {}): Loan => ({
  id: 'l', user_id: 'u', type: 'car', name: 'Fake Car', lender: null, base_balance: 300000, monthly_amount: 6200, due_day: 28, interest_rate: null,
  total_months: 48, paid_months: 10, sort_order: 0, created_at: '', ...over,
})

/** A PaySheet payment: allocated with `allocatePayment` on the card as it is on that day, like `payBill`. */
function paySheet(c: CreditCard, insts: Installment[], rows: Transaction[], amount: number, type: PayType, day: Date): Transaction {
  const view = cardView(c, insts, [], rows, day)
  return tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, tx_date: day.toISOString(), card_id: c.id, metadata: { payment: allocatePayment(view, amount, type) } })
}
const cycle = (c: CreditCard, insts: Installment[], rows: Transaction[], today: Date) => cycleView(cardView(c, insts, [], rows, today), rows, today)

describe('PaySheet amounts and allocatePayment (bill with an installment period)', () => {
  // Bill of 3 Dec: typed 6,000 + period 3,500 = 9,500.
  const I = card({ id: 'c', initial_balance: 6000 })
  const day = (d: number, m = 11, y = 2026) => new Date(y, m, d, 12)

  it('"ตามยอด" pays the whole bill: the period goes to the installment, due 0', () => {
    const p = paySheet(I, [plan()], [], cycle(I, [plan()], [], day(20)).due, 'full', day(20))
    expect(p.amount).toBe(9500)
    expect(p.metadata.payment).toMatchObject({ installment_amount: 3500, installments: [{ id: 'i1', periods: 1 }] })
    expect(cycle(I, [plan()], [p], day(20))).toMatchObject({ due: 0, state: 'paid', overpaid: 0 })
  })

  it('partial ฿4,000 then "ตามยอด" in the same month: second payment is the due ฿5,500, period not allocated twice', () => {
    const p1 = paySheet(I, [plan()], [], 4000, 'custom', day(10))
    const after1 = cycle(I, [plan()], [p1], day(15))
    expect(after1).toMatchObject({ paid: 4000, due: 5500, state: 'partial' })
    const p2 = paySheet(I, [plan()], [p1], after1.due, 'full', day(15))
    expect(p2.metadata.payment?.installment_amount).toBe(0)
    expect(cycle(I, [plan()], [p1, p2], day(15))).toMatchObject({ paid: 9500, due: 0, state: 'paid', overpaid: 0 })
  })

  it('"ขั้นต่ำ" = 8% of 6,000 (480 → at least 500) + 3,500 = 4,000', () => {
    const v = cycle(I, [plan()], [], day(20))
    expect(v.minimum).toBe(4000)
    const p = paySheet(I, [plan()], [], v.minimum, 'min', day(20))
    expect(p.metadata.payment?.installment_amount).toBe(3500)
    expect(cycle(I, [plan()], [p], day(20))).toMatchObject({ due: 5500, minimum: 0 })
  })

  // JJ-58: a period paid earlier in the same billing cycle (even in the previous calendar month) is
  // not allocated again. Statement 25 Dec, due 10 Jan: ฿4,000 on 28 Dec pays the ฿3,500 period;
  // "ตามยอด" on 5 Jan (due ฿5,500) goes to normal spending, so the ฿9,500 bill ends at due 0.
  it('part-payment in Dec + "ตามยอด" in Jan of the same bill leaves due 0', () => {
    const X = card({ id: 'c', initial_balance: 6000, statement_day: 25, due_day: 10 })
    const p1 = paySheet(X, [plan()], [], 4000, 'custom', day(28))
    const mid = cycle(X, [plan()], [p1], day(5, 0, 2027))
    expect(mid).toMatchObject({ bill: 9500, paid: 4000, due: 5500 })
    const p2 = paySheet(X, [plan()], [p1], mid.due, 'full', day(5, 0, 2027))
    expect(p2.metadata.payment?.installment_amount).toBe(0)
    expect(cycle(X, [plan()], [p1, p2], day(5, 0, 2027))).toMatchObject({ paid: 9500, due: 0, state: 'paid' })
  })

  it('decimal bill: ฿1,234.56 paid ฿1,000.06 leaves exactly ฿234.50', () => {
    const D = card({ id: 'c', initial_balance: 1234.56 })
    const p = paySheet(D, [], [], 1000.06, 'custom', day(20))
    expect(cycle(D, [], [p], day(20))).toMatchObject({ due: 234.5, paid: 1000.06, state: 'partial' })
  })
})

describe('cycleText edge cases', () => {
  const TODAY = new Date(2026, 11, 20, 12)

  it('typed balance with no chat rows: "จ่าย ฿5,000" without ~', () => {
    expect(carouselLabel(cycle(card({ initial_balance: 5000 }), [], [], TODAY))).toBe('จ่าย ฿5,000')
  })

  it('due today: "วันนี้"; a day after: "ครบกำหนดไปแล้ว 1 วัน"', () => {
    const c = card({ initial_balance: 5000 })
    expect(dueCountdown(cycle(c, [], [], new Date(2026, 11, 23, 12)))).toBe('วันนี้')
    expect(dueCountdown(cycle(c, [], [], new Date(2026, 11, 24, 12)))).toBe('ครบกำหนดไปแล้ว 1 วัน')
  })

  it('year rollover: on 2 Jan the bill of 3 Dec is overdue 10 days, next cut 3 Jan', () => {
    const v = cycle(card({ initial_balance: 5000 }), [], [], new Date(2027, 0, 2, 12))
    expect(v.state).toBe('overdue')
    expect(dueCountdown(v)).toBe('ครบกำหนดไปแล้ว 10 วัน')
    expect(v.nextStatementDate).toEqual(new Date(2027, 0, 3))
  })

  it('statement day 31 in February: latest 31 Jan, next 28 Feb', () => {
    const v = cycle(card({ statement_day: 31, due_day: 15, initial_balance: 1000 }), [], [], new Date(2027, 1, 20, 12))
    expect(v.statementDate).toEqual(new Date(2027, 0, 31))
    expect(v.nextStatementDate).toEqual(new Date(2027, 1, 28))
    expect(v.dueDate).toEqual(new Date(2027, 1, 15))
  })

  it('billsToPay with no cards and no loans: total 0, no next due', () => {
    expect(billsToPay([], [])).toEqual({ total: 0, cards: 0, loans: 0, nextDue: null })
  })

  it('billsToPay with loans only (last card deleted): loan total and its due date', () => {
    const today = new Date(2026, 11, 20, 12)
    expect(billsToPay([], [loanView(loan(), [], today)])).toMatchObject({ total: 6200, cards: 0, loans: 6200, nextDue: new Date(2026, 11, 28) })
  })

  // nextDue is the nearest due date among unpaid bills, past or not; a past one reads "ครบกำหนด" (PO).
  it('overdue card: nextDue is the past due date (23 Dec on 26 Dec), labelled "ครบกำหนด"', () => {
    const today = new Date(2026, 11, 26, 12)
    const v = cycle(card({ initial_balance: 5000 }), [], [], today)
    const { nextDue } = billsToPay([v], [loanView(loan(), [], today)])
    expect(nextDue).toEqual(new Date(2026, 11, 23))
    expect(nextDueLabel(nextDue, today)).toBe('ครบกำหนด 23 ธ.ค.')
  })
  it('nextDueLabel: "ครบถัดไป" for today or later, nothing without a date', () => {
    const today = new Date(2026, 11, 23, 18)
    expect(nextDueLabel(new Date(2026, 11, 23), today)).toBe('ครบถัดไป 23 ธ.ค.')
    expect(nextDueLabel(new Date(2026, 11, 28), today)).toBe('ครบถัดไป 28 ธ.ค.')
    expect(nextDueLabel(new Date(2026, 11, 22), today)).toBe('ครบกำหนด 22 ธ.ค.')
    expect(nextDueLabel(null, today)).toBe('')
  })
})

describe('shared limit', () => {
  const TODAY = new Date(2026, 11, 20, 12)

  it('the other card of the pool deleted: the card is alone, วงเงินว่าง is its own', () => {
    const G1 = card({ id: 'G1', credit_limit: 50000, initial_balance: 7000, limit_group: 'g' })
    const v = cycle(G1, [], [], TODAY)
    const pool = limitPools([v.card]).get(poolKey(G1))!
    expect(pool.cards).toHaveLength(1)
    expect(freeLimit(pool, [v])).toEqual({ limit: 50000, used: 7000, free: 43000 })
  })

  // The card detail's bar comes from `limitBar` (cycleText), built on the same `limitUsed` figures as
  // `freeLimit`, so it agrees with "วงเงินว่าง" even when a card of the pool holds a credit balance.
  it('shared pool with a credit balance: the bar and วงเงินว่าง agree', () => {
    const G1 = card({ id: 'G1', credit_limit: 50000, initial_balance: 7000, limit_group: 'g' })
    const G2 = card({ id: 'G2', credit_limit: 50000, initial_balance: 0, limit_group: 'g' })
    const insts = [plan({ card_id: 'G2' })]
    // G2 has a ฿3,500 period on the bill of 3 Dec; ฿5,500 paid after it is ฿2,000 too much on normal spending.
    const p = tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount: 5500, tx_date: at(11, 10), card_id: 'G2', metadata: { payment: { pay_type: 'custom', installment_amount: 3500, installments: [{ id: 'i1', periods: 1 }] } } })
    const rows = [p]
    const v1 = cycleView(cardView(G1, [], [], rows, TODAY), rows, TODAY)
    const v2 = cycleView(cardView(G2, insts, [], rows, TODAY), rows, TODAY)
    expect(v2.card.normalSigned).toBe(-2000)
    const pool = limitPools([v1.card, v2.card]).get('g')!
    const free = freeLimit(pool, [v1, v2]).free
    expect(free).toBe(50000 - 7000 - 17500)
    for (const v of [v1, v2]) {
      const bar = limitBar(v.card, pool, [v1, v2])
      expect(bar.free).toBe(free)
      expect(bar.normal + bar.installments + bar.othersUsed + bar.free).toBe(bar.limit)
      expect(bar.bar.normal + bar.bar.installments + bar.bar.others).toBeCloseTo(((bar.limit - free) / bar.limit) * 100, 6)
    }
  })

  it('limitBar counts what the other cards of a shared limit use', () => {
    const A = card({ id: 'A', credit_limit: 80000, initial_balance: 6000, limit_group: 'g' })
    const B = card({ id: 'B', credit_limit: 80000, initial_balance: 2000, limit_group: 'g' })
    const va = cycle(A, [], [], TODAY)
    const vb = cycle(B, [plan({ card_id: 'B', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4 })], [], TODAY)
    const pool = limitPools([va.card, vb.card]).get('g')!
    const bar = limitBar(va.card, pool, [va, vb])
    expect(bar.shared).toBe(true)
    expect(bar.normal).toBe(6000)
    expect(bar.othersUsed).toBe(vb.limitUsed)
    expect(bar.free).toBe(freeLimit(pool, [va, vb]).free)
    expect(bar.normal + bar.installments + bar.othersUsed + bar.free).toBe(bar.limit)
  })

  it('over the limit: free is negative and the bar stays within 100%', () => {
    const O = card({ id: 'O', credit_limit: 20000, initial_balance: 6000 })
    const v = cycle(O, [plan({ card_id: 'O', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4 })], [], TODAY)
    const bar = limitBar(v.card, limitPools([v.card]).get('O'), [v])
    expect(bar.free).toBeLessThan(0)
    expect(bar.bar.normal + bar.bar.installments + bar.bar.others).toBeCloseTo(100)
  })
})
