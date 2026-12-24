// JJ-58 QA: try to break allocatePayment's per-cycle period ticking, and check cycleView agrees after
// every sequence (due 0 when the bill is paid, each billed period ticked once, never +2 in one cycle).
// Fake data only. Months are 0-based: 11 = December.
import { describe, expect, it } from 'vitest'
import type { CreditCard, Installment, PayType, Transaction } from '../types/database'
import { cycleView, freeLimit } from './billingCycle'
import { allocatePayment, cardView, limitPools } from './calculators'

const day = (d: number, m = 11, y = 2026) => new Date(y, m, d, 12)
const card = (over: Partial<CreditCard> = {}): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day: 25, due_day: 10, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
const plan = (over: Partial<Installment> = {}): Installment => ({
  id: 'i1', user_id: 'u', card_id: 'c', item_name: 'Fake Phone', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4, created_at: '', ...over,
})
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `e${++seq}`, user_id: 'u', tx_date: day(20).toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const charge = (amount: number, on: Date, cardId = 'c') => tx({ amount, payment_method: 'CREDIT_CARD', card_id: cardId, tx_date: on.toISOString() })

/** Like `payBill`: allocated on the card as it is on the day of the payment. */
function pay(c: CreditCard, insts: Installment[], rows: Transaction[], amount: number, type: PayType, on: Date) {
  const payment = allocatePayment(cardView(c, insts, [], rows, on), amount, type)
  return tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, tx_date: on.toISOString(), card_id: c.id, metadata: { payment } })
}
/** Like `payInstallmentMonth` / `closeInstallment` (store/data.ts). */
const payMonth = (c: CreditCard, inst: Installment, on: Date) =>
  tx({ type: 'CARD_BILL_PAYMENT', amount: inst.monthly_amount, tx_date: on.toISOString(), card_id: c.id,
    metadata: { payment: { pay_type: 'installment', installment_amount: inst.monthly_amount, installments: [{ id: inst.id, periods: 1 }] } } })
function closePlan(c: CreditCard, insts: Installment[], rows: Transaction[], id: string, on: Date) {
  const v = cardView(c, insts, [], rows, on).installments.find((i) => i.id === id)!
  return tx({ type: 'CARD_BILL_PAYMENT', amount: v.remaining, tx_date: on.toISOString(), card_id: c.id,
    metadata: { payment: { pay_type: 'installment_close', installment_amount: v.remaining, installments: [{ id, periods: v.left }] } } })
}
const cycle = (c: CreditCard, insts: Installment[], rows: Transaction[], today: Date) => cycleView(cardView(c, insts, [], rows, today), rows, today)
const progress = (c: CreditCard, insts: Installment[], rows: Transaction[], today: Date) =>
  Object.fromEntries(cardView(c, insts, [], rows, today).installments.map((i) => [i.id, i.paid]))
const parts = (rows: Transaction[]) => rows.map((t) => t.metadata.payment?.installment_amount)

describe('overpaying', () => {
  it('overpay, then pay again in the same cycle: the period is ticked once only', () => {
    const C = card({ initial_balance: 6000 })
    const rows = [pay(C, [plan()], [], 20000, 'custom', day(28))]
    rows.push(pay(C, [plan()], rows, 1000, 'custom', day(30)))
    rows.push(pay(C, [plan()], rows, 50.5, 'custom', day(3, 0, 2027)))
    expect(parts(rows)).toEqual([3500, 0, 0])
    const v = cycle(C, [plan()], rows, day(3, 0, 2027))
    expect(v).toMatchObject({ bill: 9500, due: 0, state: 'paid', paidToInstallments: 3500, overpaid: 11550.5 })
    expect(progress(C, [plan()], rows, day(3, 0, 2027))).toEqual({ i1: 5 })
  })

  it('pay exactly the bill twice (double tap): second payment ticks nothing', () => {
    const C = card({ initial_balance: 6000 })
    const rows = [pay(C, [plan()], [], 9500, 'full', day(28))]
    rows.push(pay(C, [plan()], rows, 9500, 'full', day(28)))
    expect(parts(rows)).toEqual([3500, 0])
    expect(progress(C, [plan()], rows, day(28))).toEqual({ i1: 5 })
    expect(cycle(C, [plan()], rows, day(28))).toMatchObject({ due: 0, overpaid: 9500 })
  })

  it('zero payment ticks nothing', () => {
    const C = card({ initial_balance: 6000 })
    const p = allocatePayment(cardView(C, [plan()], [], [], day(28)), 0, 'custom')
    expect(p).toEqual({ pay_type: 'custom', installment_amount: 0, installments: [] })
  })

  // JJ-66: a credit that covers whole bills pays their periods (no payment is made for them), so the
  // credit shrinks and the card is billed again once it is used up.
  it('a credit covering the next bills is used up by their periods, then the card is billed again', () => {
    const C = card({ initial_balance: 6000 })
    const rows = [pay(C, [plan()], [], 20000, 'custom', day(28))] // credit 10,500 after the 9,500 bill
    // Jan bill: period 3,500 → credit 7,000. Feb → 3,500. Mar → 0. Apr bill: 3,500 to pay.
    expect(cycle(C, [plan()], rows, day(26, 3, 2027)).bill).toBe(3500)
  })

  it('JJ-66 repro month by month: bills 0 while the credit lasts, each period ticked once, then due', () => {
    const C = card({ initial_balance: 6000 })
    const rows = [pay(C, [plan()], [], 20000, 'custom', day(28))]
    const at = (m: number) => cycle(C, [plan()], rows, day(26, m, 2027))
    expect(at(0)).toMatchObject({ bill: 0, due: 0, overpaid: 7000 })
    expect(at(1)).toMatchObject({ bill: 0, due: 0, overpaid: 3500 })
    expect(at(2)).toMatchObject({ bill: 0, due: 0, overpaid: 0 })
    expect(at(3)).toMatchObject({ bill: 3500, due: 3500, billedInstallments: 3500, state: 'unpaid' })
    expect(progress(C, [plan()], rows, day(26, 3, 2027))).toEqual({ i1: 8 })
    // Paying the April bill ticks April's period only.
    rows.push(pay(C, [plan()], rows, 3500, 'full', day(27, 3, 2027)))
    expect(parts(rows)).toEqual([3500, 3500])
    expect(at(3)).toMatchObject({ due: 0, state: 'paid' })
    expect(progress(C, [plan()], rows, day(27, 3, 2027))).toEqual({ i1: 9 })
  })

  it('JJ-66: a credit smaller than the period lowers the bill; paying the rest ticks the period once', () => {
    const C = card({ initial_balance: 6000 })
    const rows = [pay(C, [plan()], [], 11500, 'custom', day(28))] // credit 2,000
    const jan = cycle(C, [plan()], rows, day(26, 0, 2027))
    expect(jan).toMatchObject({ bill: 1500, due: 1500 })
    expect(progress(C, [plan()], rows, day(26, 0, 2027))).toEqual({ i1: 5 })
    rows.push(pay(C, [plan()], rows, 1500, 'full', day(27, 0, 2027)))
    expect(parts(rows)).toEqual([3500, 3500])
    expect(cycle(C, [plan()], rows, day(27, 0, 2027))).toMatchObject({ due: 0, state: 'paid' })
    expect(cycle(C, [plan()], rows, day(26, 1, 2027))).toMatchObject({ bill: 3500 })
    expect(progress(C, [plan()], rows, day(26, 1, 2027))).toEqual({ i1: 6 })
  })

  it('JJ-66: new spending eats the credit first; the period is paid only while the credit covers it', () => {
    const C = card({ initial_balance: 6000 })
    const rows = [pay(C, [plan()], [], 20000, 'custom', day(28)), charge(9000, day(5, 0, 2027))] // credit 10,500 - 9,000
    expect(cycle(C, [plan()], rows, day(26, 0, 2027))).toMatchObject({ bill: 2000, due: 2000 })
    expect(progress(C, [plan()], rows, day(26, 0, 2027))).toEqual({ i1: 5 })
  })

  it('JJ-66: a credit-paid bill paid again by hand ticks nothing more; the payment is a credit', () => {
    const C = card({ initial_balance: 6000 })
    const rows = [pay(C, [plan()], [], 20000, 'custom', day(28))]
    rows.push(pay(C, [plan()], rows, 3500, 'custom', day(27, 0, 2027)))
    expect(parts(rows)).toEqual([3500, 0])
    expect(progress(C, [plan()], rows, day(27, 0, 2027))).toEqual({ i1: 6 })
    expect(cycle(C, [plan()], rows, day(27, 0, 2027))).toMatchObject({ due: 0, overpaid: 10500 })
  })

  it('JJ-66: the credit stops at the last period of the plan', () => {
    const C = card({ initial_balance: 6000 })
    const p = plan({ paid_months: 8 }) // 2 left: Dec (paid by the payment) and Jan (by the credit)
    const rows = [pay(C, [p], [], 30000, 'custom', day(28))]
    expect(progress(C, [p], rows, day(26, 3, 2027))).toEqual({ i1: 10 })
    expect(cycle(C, [p], rows, day(26, 3, 2027))).toMatchObject({ bill: 0, billedInstallments: 0 })
    expect(cardView(C, [p], [], rows, day(26, 3, 2027)).normalSigned).toBe(-17000)
  })
})

describe('several plans on one card', () => {
  const A = plan({ id: 'A', monthly_amount: 3500 })
  const B = plan({ id: 'B', monthly_amount: 1000, total_amount: 10000 })
  const Cc = plan({ id: 'C', monthly_amount: 2000, total_amount: 20000, paid_months: 1 })
  const plans = [A, B, Cc]

  it('a partial that covers only some periods, then the rest: each period ticked once, due 0', () => {
    const C = card()
    const rows = [pay(C, plans, [], 4000, 'custom', day(28))]
    expect(rows[0].metadata.payment?.installments).toEqual([{ id: 'A', periods: 1 }])
    const mid = cycle(C, plans, rows, day(2, 0, 2027))
    expect(mid).toMatchObject({ bill: 6500, due: 2500 })
    rows.push(pay(C, plans, rows, mid.due, 'full', day(2, 0, 2027)))
    expect(rows[1].metadata.payment?.installments).toEqual([{ id: 'B', periods: 1 }, { id: 'C', periods: 1 }])
    expect(cycle(C, plans, rows, day(2, 0, 2027))).toMatchObject({ due: 0, state: 'paid', paidToInstallments: 6500 })
    expect(progress(C, plans, rows, day(2, 0, 2027))).toEqual({ A: 5, B: 5, C: 2 })
  })

  it('greedy skip: a small payment ticks the cheap plan, the big one is ticked by the next payment', () => {
    const C = card()
    const rows = [pay(C, [A, B], [], 1200, 'custom', day(28))]
    expect(rows[0].metadata.payment?.installments).toEqual([{ id: 'B', periods: 1 }])
    const mid = cycle(C, [A, B], rows, day(29))
    expect(mid.due).toBe(3300)
    rows.push(pay(C, [A, B], rows, mid.due, 'full', day(29)))
    expect(rows[1].metadata.payment?.installments).toEqual([{ id: 'A', periods: 1 }])
    expect(cycle(C, [A, B], rows, day(29))).toMatchObject({ due: 0, state: 'paid' })
    expect(progress(C, [A, B], rows, day(29))).toEqual({ A: 5, B: 5 })
  })

  it('many small payments (satang) adding up to the bill: every period exactly once, never +2', () => {
    const C = card({ initial_balance: 1234.56 })
    const splits = [[0.01, 999.99, 2500, 4234.56], [1234.56, 6500], [7734.56], [100.1, 200.2, 300.3, 7133.96]]
    for (const split of splits) {
      const rows: Transaction[] = []
      split.forEach((amount, n) => rows.push(pay(C, plans, rows, amount, 'custom', day(26 + n))))
      const v = cycle(C, plans, rows, day(30))
      expect(v).toMatchObject({ bill: 7734.56, due: 0, state: 'paid', paidToInstallments: 6500 })
      expect(progress(C, plans, rows, day(30))).toEqual({ A: 5, B: 5, C: 2 })
      expect(parts(rows).reduce((s, n) => s! + n!, 0)).toBe(6500)
    }
  })

  it('"ผ่อนเดือนนี้แล้ว" on one plan in the cycle, then the bill: the other plans only', () => {
    const C = card()
    const rows = [payMonth(C, A, day(27))]
    const mid = cycle(C, plans, rows, day(28))
    expect(mid).toMatchObject({ bill: 6500, due: 3000 })
    rows.push(pay(C, plans, rows, mid.due, 'full', day(28)))
    expect(rows[1].metadata.payment?.installments).toEqual([{ id: 'B', periods: 1 }, { id: 'C', periods: 1 }])
    expect(cycle(C, plans, rows, day(28))).toMatchObject({ due: 0, state: 'paid' })
    expect(progress(C, plans, rows, day(28))).toEqual({ A: 5, B: 5, C: 2 })
  })

  it('installment_close of one plan: the bill payment never ticks the closed plan', () => {
    const C = card({ initial_balance: 2000 })
    const rows = [closePlan(C, [A, B], [], 'A', day(27))]
    expect(rows[0].amount).toBe(21000)
    rows.push(pay(C, [A, B], rows, 3000, 'full', day(28)))
    expect(rows[1].metadata.payment?.installments).toEqual([{ id: 'B', periods: 1 }])
    expect(progress(C, [A, B], rows, day(28))).toEqual({ A: 10, B: 5 })
    expect(cycle(C, [A, B], rows, day(28)).due).toBe(0)
  })

  // JJ-65: closing plan A early pays A's periods only; it must not count as paying plan B's billed period.
  it('closing plan A early leaves plan B\'s billed period still due', () => {
    const C = card()
    const rows = [closePlan(C, [A, B], [], 'A', day(27))]
    expect(cycle(C, [A, B], rows, day(28))).toMatchObject({ bill: 4500, due: 1000, state: 'partial' })
  })

  it('paying B after closing A: due 0 and B ticked once', () => {
    const C = card()
    const rows = [closePlan(C, [A, B], [], 'A', day(27))]
    rows.push(pay(C, [A, B], rows, cycle(C, [A, B], rows, day(28)).due, 'full', day(28)))
    expect(rows[1].metadata.payment?.installments).toEqual([{ id: 'B', periods: 1 }])
    expect(cycle(C, [A, B], rows, day(28))).toMatchObject({ due: 0, state: 'paid' })
    expect(progress(C, [A, B], rows, day(28)).B).toBe(5)
  })
})

describe('the last period, and plans added later', () => {
  it('a plan whose last period is in this bill: ticked once, closes, later payments skip it', () => {
    const C = card({ initial_balance: 500 })
    const last = plan({ paid_months: 9 })
    const rows = [pay(C, [last], [], 1000, 'custom', day(26))]
    expect(parts(rows)).toEqual([0])
    rows.push(pay(C, [last], rows, cycle(C, [last], rows, day(27)).due, 'full', day(27)))
    expect(parts(rows)).toEqual([0, 3500])
    rows.push(pay(C, [last], rows, 300, 'custom', day(28)))
    expect(parts(rows)).toEqual([0, 3500, 0])
    const v = cycle(C, [last], rows, day(28))
    expect(v).toMatchObject({ bill: 4000, billedInstallments: 3500, due: 0, overpaid: 300 })
    expect(v.card.installments[0]).toMatchObject({ paid: 10, closed: true })
    // Next bill: no period any more.
    expect(cycle(C, [last], rows, day(26, 0, 2027)).billedInstallments).toBe(0)
  })

  it('a plan added after the statement date (JJ-56, today): cycleView and allocatePayment still agree', () => {
    const C = card({ statement_day: 3, due_day: 23, initial_balance: 2000 })
    const late = plan({ id: 'late', monthly_amount: 1000, total_amount: 10000, paid_months: 0, created_at: day(15).toISOString() })
    const v = cycle(C, [late], [], day(20))
    const rows = [pay(C, [late], [], v.due, 'full', day(20))]
    expect(cycle(C, [late], rows, day(20))).toMatchObject({ due: 0, state: 'paid' })
    expect(progress(C, [late], rows, day(20)).late).toBeLessThanOrEqual(1)
  })

  it('JJ-56: paying the bill cut before a new plan was added does not tick that plan', () => {
    const C = card({ statement_day: 3, due_day: 23, initial_balance: 2000 })
    const late = plan({ id: 'late', monthly_amount: 1000, total_amount: 10000, paid_months: 0, created_at: day(15).toISOString() })
    const rows = [pay(C, [late], [], 2000, 'full', day(20))]
    expect(parts(rows)).toEqual([0])
    expect(cycle(C, [late], rows, day(20))).toMatchObject({ bill: 2000, due: 0 })
  })
})

describe('undo (delete the payment)', () => {
  it('deleting the ticking payment restores progress and due; paying again ticks once', () => {
    const C = card({ initial_balance: 6000 })
    const p1 = pay(C, [plan()], [], 9500, 'full', day(28))
    expect(progress(C, [plan()], [p1], day(28)).i1).toBe(5)
    expect(progress(C, [plan()], [], day(28)).i1).toBe(4)
    expect(cycle(C, [plan()], [], day(28))).toMatchObject({ due: 9500, state: 'unpaid' })
    const again = pay(C, [plan()], [], 9500, 'full', day(29))
    expect(parts([again])).toEqual([3500])
    expect(progress(C, [plan()], [again], day(29)).i1).toBe(5)
  })

  it('deleting the second of two payments: the first still ticked, the replacement does not tick again', () => {
    const C = card({ initial_balance: 6000 })
    const p1 = pay(C, [plan()], [], 4000, 'custom', day(28))
    const p2 = pay(C, [plan()], [p1], 5500, 'full', day(29))
    expect(parts([p1, p2])).toEqual([3500, 0])
    const afterUndo = cycle(C, [plan()], [p1], day(30))
    expect(afterUndo).toMatchObject({ due: 5500, state: 'partial' })
    const p3 = pay(C, [plan()], [p1], 5500, 'full', day(30))
    expect(parts([p3])).toEqual([0])
    expect(progress(C, [plan()], [p1, p3], day(30)).i1).toBe(5)
  })

  it('deleting the first (non-ticking) payment of two: the period stays ticked by the second', () => {
    const C = card({ initial_balance: 2000 })
    const p = plan({ monthly_amount: 3000, total_amount: 30000 })
    const p1 = pay(C, [p], [], 2500, 'custom', day(26))
    const p2 = pay(C, [p], [p1], 2500, 'full', day(27))
    expect(parts([p1, p2])).toEqual([0, 3000])
    // Only p2 left: 2,500 paid, period 3,000 ticked → normal part -500; still 2,500 to pay.
    expect(cycle(C, [p], [p2], day(27))).toMatchObject({ bill: 5000, paid: 2500, due: 2500 })
    expect(progress(C, [p], [p2], day(27)).i1).toBe(5)
  })
})

describe('statement day cutoff', () => {
  const C = card({ statement_day: 5, due_day: 25 })
  const p = plan({ monthly_amount: 1000, total_amount: 10000, paid_months: 2 })

  it('payment the day after the statement pays the new bill: due 0 that day', () => {
    const rows = [pay(C, [p], [], 1000, 'full', day(20, 10))] // Nov bill
    rows.push(pay(C, [p], rows, cycle(C, [p], rows, day(6)).due, 'full', day(6)))
    expect(parts(rows)).toEqual([1000, 1000])
    expect(cycle(C, [p], rows, day(6))).toMatchObject({ bill: 1000, due: 0, state: 'paid' })
    expect(progress(C, [p], rows, day(6)).i1).toBe(4)
  })

  // A payment on the statement day pays the new bill, the one cycleView shows that day (JJ-58), so its
  // period is ticked and later bills are not under-billed.
  it('paying the shown due on the statement day itself clears it and ticks the new period once', () => {
    const rows = [pay(C, [p], [], 1000, 'full', day(20, 10))] // Nov bill, paid
    const shown = cycle(C, [p], rows, day(5))
    expect(shown).toMatchObject({ bill: 1000, due: 1000 })
    rows.push(pay(C, [p], rows, shown.due, 'full', day(5)))
    expect(parts(rows)).toEqual([1000, 1000])
    expect(cycle(C, [p], rows, day(5))).toMatchObject({ due: 0, state: 'paid' })
    expect(cycle(C, [p], rows, day(6)).due).toBe(0)
    rows.push(pay(C, [p], rows, 1000, 'custom', day(6)))
    expect(parts(rows)).toEqual([1000, 1000, 0])
    expect(progress(C, [p], rows, day(6)).i1).toBe(4)
    // Every later bill still has its period (not covered by a credit that is never used up).
    for (const m of [0, 1, 5]) expect(cycle(C, [p], rows.slice(0, 2), day(5, m, 2027))).toMatchObject({ bill: 1000, due: 1000 })
  })
})

describe('short months and year rollover', () => {
  const C = card({ statement_day: 31, due_day: 20 })
  const p = plan({ monthly_amount: 1000, total_amount: 10000, paid_months: 2 })

  it('statement day 31 in February: 27 Feb pays the Jan bill, 1 Mar the Feb 28 bill', () => {
    const rows = [pay(C, [p], [], 1000, 'full', day(27, 1, 2027))]
    rows.push(pay(C, [p], rows, 500, 'custom', day(27, 1, 2027))) // same (31 Jan) bill
    rows.push(pay(C, [p], rows, 1000, 'full', day(1, 2, 2027))) // 28 Feb bill
    expect(parts(rows)).toEqual([1000, 0, 1000])
    expect(cardView(C, [p], [], rows, day(1, 2, 2027)).statementDate).toEqual(new Date(2027, 1, 28))
    // The extra 500 on 27 Feb is a credit on the next bill.
    expect(cycle(C, [p], rows, day(1, 2, 2027))).toMatchObject({ bill: 500, due: 0, overpaid: 500 })
    expect(progress(C, [p], rows, day(1, 2, 2027)).i1).toBe(4)
  })

  it('statement day 31 in a leap February: 29 Feb is the statement day, 1 Mar the next cycle', () => {
    const rows = [pay(C, [p], [], 1000, 'full', day(28, 1, 2028))]
    rows.push(pay(C, [p], rows, 1000, 'full', day(1, 2, 2028)))
    expect(cardView(C, [p], [], rows, day(1, 2, 2028)).statementDate).toEqual(new Date(2028, 1, 29))
    expect(parts(rows)).toEqual([1000, 1000])
  })

  it('statement day 31 at year end: 10 Dec pays the Nov 30 bill, 1 Jan the Dec 31 bill', () => {
    const rows = [pay(C, [p], [], 1000, 'full', day(10))]
    rows.push(pay(C, [p], rows, 1000, 'full', day(1, 0, 2027)))
    rows.push(pay(C, [p], rows, 1000, 'full', day(2, 0, 2027)))
    expect(parts(rows)).toEqual([1000, 1000, 0])
    expect(cycle(C, [p], rows, day(2, 0, 2027))).toMatchObject({ due: 0, overpaid: 1000 })
    expect(progress(C, [p], rows, day(2, 0, 2027)).i1).toBe(4)
  })

  // A payment on the statement day pays the new bill (the one shown that day); a later one of the
  // same bill does not tick again.
  it('on the statement day (28 Feb, day 31) a payment pays the Feb bill; the next one ticks nothing', () => {
    const rows = [pay(C, [p], [], 1000, 'full', day(27, 1, 2027))]
    expect(cycle(C, [p], rows, day(28, 1, 2027))).toMatchObject({ bill: 1000, due: 1000 })
    rows.push(pay(C, [p], rows, 1000, 'full', day(28, 1, 2027)))
    rows.push(pay(C, [p], rows, 1000, 'full', day(1, 2, 2027)))
    expect(parts(rows)).toEqual([1000, 1000, 0])
    expect(cycle(C, [p], rows, day(28, 1, 2027))).toMatchObject({ due: 0, state: 'paid' })
  })

  it('same on 31 Dec (year end): 10 Dec pays the Nov bill, 31 Dec the Dec bill, 1 Jan nothing', () => {
    const rows = [pay(C, [p], [], 1000, 'full', day(10))]
    rows.push(pay(C, [p], rows, 1000, 'full', day(31)))
    rows.push(pay(C, [p], rows, 1000, 'full', day(1, 0, 2027)))
    expect(parts(rows)).toEqual([1000, 1000, 0])
    expect(progress(C, [p], rows, day(1, 0, 2027)).i1).toBe(4)
    expect(cycle(C, [p], rows, day(1, 0, 2027))).toMatchObject({ due: 0, overpaid: 1000 })
  })
})

describe('credit and spending after the statement', () => {
  // The credit counts as it stood on the statement date, not hidden by this cycle's charges.
  it('credit on the bill + charges after the statement: paying the full bill ticks the period', () => {
    const C = card({ initial_balance: -2000 })
    const rows = [charge(5000, day(27))]
    const v = cycle(C, [plan()], rows, day(28))
    expect(v).toMatchObject({ bill: 1500, due: 1500 })
    rows.push(pay(C, [plan()], rows, v.due, 'full', day(28)))
    expect(cycle(C, [plan()], rows, day(28)).due).toBe(0)
    expect(parts(rows.slice(1))).toEqual([3500])
  })

  it('same credit, no charges after the statement: the period is ticked', () => {
    const C = card({ initial_balance: -2000 })
    const p1 = pay(C, [plan()], [], 500, 'custom', day(26))
    expect(parts([p1])).toEqual([0])
    const p2 = pay(C, [plan()], [p1], cycle(C, [plan()], [p1], day(27)).due, 'full', day(27))
    expect(parts([p2])).toEqual([3500])
    expect(cycle(C, [plan()], [p1, p2], day(27))).toMatchObject({ due: 0, state: 'paid' })
  })
})

describe('shared limit group', () => {
  it('paying one card never ticks the other card\'s plan; freeLimit counts each period once', () => {
    const X = card({ id: 'x', limit_group: 'g', credit_limit: 50000, initial_balance: 1000 })
    const Y = card({ id: 'y', limit_group: 'g', credit_limit: 50000, initial_balance: 500 })
    const px = plan({ id: 'px', card_id: 'x' })
    const py = plan({ id: 'py', card_id: 'y', monthly_amount: 1000, total_amount: 10000 })
    const insts = [px, py]
    const rows = [pay(X, insts, [], 4500, 'full', day(28))]
    rows.push(pay(X, insts, rows, 4500, 'full', day(29))) // paid twice by mistake on card x
    expect(parts(rows)).toEqual([3500, 0])
    expect(rows.flatMap((t) => t.metadata.payment!.installments.map((i) => i.id))).toEqual(['px'])
    const views = [X, Y].map((c) => cycle(c, insts, rows, day(29)))
    expect(views.map((v) => v.due)).toEqual([0, 1500])
    expect(progress(X, insts, rows, day(29))).toEqual({ px: 5 })
    expect(progress(Y, insts, rows, day(29))).toEqual({ py: 4 })
    const pool = limitPools(views.map((v) => v.card)).get('g')!
    // x: credit -4,500 floors at 0 + 5 periods left (17,500); y: 500 + 6 periods (6,000)
    expect(freeLimit(pool, views)).toEqual({ limit: 50000, used: 24000, free: 26000 })
  })
})

describe('cardView calendar fields stay calendar-month based', () => {
  it('payments / paidThisMonth are calendar month; cyclePayments starts after the statement date', () => {
    const C = card({ initial_balance: 6000 })
    const rows = [pay(C, [plan()], [], 4000, 'custom', day(28))]
    const jan = cardView(C, [plan()], [], rows, day(5, 0, 2027))
    expect(jan.payments).toEqual([])
    expect(jan.paidThisMonth).toBe(0)
    expect(jan.installments[0].paidThisMonth).toBe(false)
    expect(jan.cyclePayments.map((t) => t.id)).toEqual([rows[0].id])
    const dec = cardView(C, [plan()], [], rows, day(28))
    expect(dec.payments.map((t) => t.id)).toEqual([rows[0].id])
    expect(dec.installments[0].paidThisMonth).toBe(true)
    expect(dec.statementDate).toEqual(new Date(2026, 11, 25))
  })

  it('a calendar "paid this month" tick from the previous cycle no longer blocks the new bill\'s period', () => {
    // Statement day 5: the 3 Dec payment paid the Nov bill; on 20 Dec paidThisMonth is true but the
    // 5 Dec bill's period is still unpaid.
    const C = card({ statement_day: 5, due_day: 25 })
    const p = plan({ monthly_amount: 1000, total_amount: 10000, paid_months: 2 })
    const rows = [pay(C, [p], [], 1000, 'full', day(3))]
    const v = cardView(C, [p], [], rows, day(20))
    expect(v.installments[0].paidThisMonth).toBe(true)
    expect(allocatePayment(v, 1000, 'full').installments).toEqual([{ id: 'i1', periods: 1 }])
  })
})
