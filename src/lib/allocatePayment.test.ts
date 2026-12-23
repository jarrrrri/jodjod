// JJ-58: allocatePayment ticks an installment period once per billing cycle, not per calendar month.
// Fake data only. Months are 0-based: 11 = December.
import { describe, expect, it } from 'vitest'
import type { CreditCard, Installment, PayType, Transaction } from '../types/database'
import { cycleView } from './billingCycle'
import { allocatePayment, cardView } from './calculators'
import { planRows } from './statement/installments'
import type { Statement } from './statement/types'

const day = (d: number, m = 11, y = 2026) => new Date(y, m, d, 12)
const card = (over: Partial<CreditCard>): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day: 25, due_day: 10, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
const plan = (over: Partial<Installment> = {}): Installment => ({
  id: 'i1', user_id: 'u', card_id: 'c', item_name: 'Fake Phone', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4, created_at: '', ...over,
})
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: day(20).toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const charge = (amount: number, on: Date) => tx({ amount, payment_method: 'CREDIT_CARD', card_id: 'c', tx_date: on.toISOString() })

/** Like `payBill`: allocated on the card as it is on the day of the payment. */
function pay(c: CreditCard, insts: Installment[], rows: Transaction[], amount: number, type: PayType, on: Date) {
  const payment = allocatePayment(cardView(c, insts, [], rows, on), amount, type)
  return tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, tx_date: on.toISOString(), card_id: c.id, metadata: { payment } })
}
const cycle = (c: CreditCard, insts: Installment[], rows: Transaction[], today: Date) => cycleView(cardView(c, insts, [], rows, today), rows, today)

describe('allocatePayment by billing cycle (JJ-58)', () => {
  it('part-payment in Dec + "ตามยอด" in Jan of the same bill: period paid once, due 0', () => {
    // Bill of 25 Dec, due 10 Jan: typed 6,000 + period 3,500 = 9,500.
    const X = card({ initial_balance: 6000 })
    const p1 = pay(X, [plan()], [], 4000, 'custom', day(28))
    expect(p1.metadata.payment?.installment_amount).toBe(3500)
    const mid = cycle(X, [plan()], [p1], day(5, 0, 2027))
    expect(mid).toMatchObject({ bill: 9500, paid: 4000, due: 5500 })
    const p2 = pay(X, [plan()], [p1], mid.due, 'full', day(5, 0, 2027))
    expect(p2.metadata.payment).toMatchObject({ installment_amount: 0, installments: [] })
    const end = cycle(X, [plan()], [p1, p2], day(5, 0, 2027))
    expect(end).toMatchObject({ paid: 9500, due: 0, state: 'paid' })
    expect(end.card.installments[0].paid).toBe(5)
  })

  it('chat "จ่ายเต็มบิล" after a part-payment in the previous calendar month of the same cycle', () => {
    const I = card({ statement_day: 28, due_day: 15 })
    const tv = plan({ monthly_amount: 1000, total_amount: 10000, paid_months: 2 })
    const rows = [charge(4000, day(10, 10))]
    rows.push(pay(I, [tv], rows, 2000, 'custom', day(30, 10)))
    const before = cycle(I, [tv], rows, day(2))
    expect(before).toMatchObject({ bill: 5000, due: 3000 })
    rows.push(pay(I, [tv], rows, before.due, 'full', day(2)))
    const after = cycle(I, [tv], rows, day(2))
    expect(after).toMatchObject({ due: 0, state: 'paid' })
    expect(after.card.installments[0].paid).toBe(3)
  })

  it('final full payment after a part-payment smaller than the period ticks the period (new spending in between)', () => {
    // Bill of 3 Dec: typed 2,000 + period 3,000 = 5,000.
    const C = card({ initial_balance: 2000, statement_day: 3, due_day: 23 })
    const p = plan({ monthly_amount: 3000, total_amount: 30000 })
    const rows = [pay(C, [p], [], 2500, 'custom', day(10))]
    expect(rows[0].metadata.payment?.installment_amount).toBe(0)
    rows.push(charge(1000, day(12)))
    const mid = cycle(C, [p], rows, day(15))
    expect(mid).toMatchObject({ bill: 5000, due: 2500 })
    rows.push(pay(C, [p], rows, mid.due, 'full', day(15)))
    expect(rows[2].metadata.payment).toMatchObject({ installment_amount: 3000, installments: [{ id: 'i1', periods: 1 }] })
    const end = cycle(C, [p], rows, day(15))
    expect(end).toMatchObject({ paid: 5000, due: 0, state: 'paid', paidToInstallments: 3000 })
    expect(end.card.installments[0].paid).toBe(5)
    // The ฿1,000 spent this cycle is still owed as normal spending.
    expect(end.card.normalSigned).toBe(1000)
  })

  it('same, with the part-payment in the previous calendar month (year rollover)', () => {
    const C = card({ initial_balance: 2000 })
    const p = plan({ monthly_amount: 3000, total_amount: 30000 })
    const rows = [pay(C, [p], [], 2500, 'custom', day(28))]
    rows.push(charge(800, day(2, 0, 2027)))
    const jan = day(5, 0, 2027)
    rows.push(pay(C, [p], rows, cycle(C, [p], rows, jan).due, 'full', jan))
    const end = cycle(C, [p], rows, jan)
    expect(end).toMatchObject({ bill: 5000, paid: 5000, due: 0, state: 'paid' })
    expect(end.card.installments[0].paid).toBe(5)
  })

  it('two cycles in one calendar month: each bill ticks its own period', () => {
    // Statement day 5: a payment on 3 Dec pays the bill of 5 Nov, one on 20 Dec the bill of 5 Dec.
    const C = card({ statement_day: 5, due_day: 25 })
    const p = plan({ monthly_amount: 1000, total_amount: 10000, paid_months: 2 })
    const rows = [pay(C, [p], [], 1000, 'full', day(3))]
    expect(rows[0].metadata.payment?.installment_amount).toBe(1000)
    expect(cycle(C, [p], rows, day(20))).toMatchObject({ bill: 1000, due: 1000 })
    rows.push(pay(C, [p], rows, 1000, 'full', day(20)))
    expect(rows[1].metadata.payment).toMatchObject({ installment_amount: 1000, installments: [{ id: 'i1', periods: 1 }] })
    const end = cycle(C, [p], rows, day(20))
    expect(end).toMatchObject({ due: 0, state: 'paid' })
    expect(end.card.installments[0].paid).toBe(4)
  })

  it('satang: part-payment then full payment, period counted exactly once and due exactly 0', () => {
    const C = card({ initial_balance: 1234.56 })
    const p = plan({ monthly_amount: 999.99, total_amount: 9999.9 })
    const rows = [pay(C, [p], [], 1000, 'custom', day(28))]
    const jan = day(3, 0, 2027)
    const mid = cycle(C, [p], rows, jan)
    expect(mid).toMatchObject({ bill: 2234.55, due: 1234.55 })
    rows.push(pay(C, [p], rows, mid.due, 'full', jan))
    const parts = rows.map((t) => t.metadata.payment?.installment_amount)
    expect(parts).toEqual([999.99, 0])
    const end = cycle(C, [p], rows, jan)
    expect(end).toMatchObject({ paid: 2234.55, due: 0, state: 'paid' })
    expect(end.card.installments[0].paid).toBe(5)
  })

  it('a credit from an earlier overpayment still counts toward the period', () => {
    const C = card({ initial_balance: -2000 })
    const v = cycle(C, [plan()], [], day(28))
    expect(v).toMatchObject({ bill: 1500, due: 1500 })
    const p = pay(C, [plan()], [], 1500, 'full', day(28))
    expect(p.metadata.payment?.installment_amount).toBe(3500)
    expect(cycle(C, [plan()], [p], day(28))).toMatchObject({ due: 0, state: 'paid' })
  })

  it('a payment on the statement day pays the new bill (the one shown that day)', () => {
    const C = card({ statement_day: 5, due_day: 25 })
    const p = plan({ monthly_amount: 1000, total_amount: 10000, paid_months: 2 })
    const rows = [pay(C, [p], [], 1000, 'full', day(4))]
    rows.push(pay(C, [p], rows, 1000, 'full', day(5)))
    rows.push(pay(C, [p], rows, 1000, 'full', day(6)))
    expect(rows.map((t) => t.metadata.payment?.installment_amount)).toEqual([1000, 1000, 0])
  })

  it('statement import agrees: a period paid on the statement day is that statement\'s period', () => {
    // Statement day 10, plan ฿1,000 x 10 with 5 paid. Paying the shown ฿1,000 on 10 Dec ticks period 6;
    // importing the 10 Dec statement (006/010) then finds nothing to change.
    const C = card({ statement_day: 10, due_day: 25 })
    const p = plan({ monthly_amount: 1000, total_amount: 10000, paid_months: 5 })
    const on = day(10)
    const due = cycle(C, [p], [], on).due
    expect(due).toBe(1000)
    const rows = [pay(C, [p], [], due, 'full', on)]
    const v = cardView(C, [p], [], rows, on)
    expect(v.installments[0].paid).toBe(6)
    const s: Statement = { fingerprint: 'fp', bank: 'ttb', statementDate: '2026-12-10', cards: [{ last4: '0000', previousBalance: null, totalBalance: 1000, balanceChecks: null, lines: [
      { txDate: '2026-12-01', postDate: '2026-12-01', description: 'FAKE IPP 0001 006/010', amount: 1000, kind: 'installment', installment: { period: 6, of: 10, part: 'principal' } },
    ] }] }
    expect(planRows(s, [v], rows)[0]).toMatchObject({ status: 'ok', target: 6, paidMonths: 5 })
  })
})
