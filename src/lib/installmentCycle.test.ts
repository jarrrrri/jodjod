// JJ-117: installments move on by billing cycle, not by bill payments. Rewrites the JJ-58 / JJ-66
// scenarios of the old allocatePayment.edge.test.ts against the new model: same bill totals, each
// period counted once, and paying, editing or deleting a payment never moves a plan's periods.
// Fake data only. Months are 0-based: 2 = March.
import { describe, expect, it } from 'vitest'
import type { CreditCard, Installment, PayType, Transaction } from '../types/database'
import { billedInstallmentsAt, cycleView, freeLimit } from './billingCycle'
import { billedSince, cardView, installmentChip, legacyAnchor, limitPools, startAnchor, statementsBetween } from './calculators'

const day = (d: number, m = 2, y = 2026) => new Date(y, m, d, 12)
const card = (over: Partial<CreditCard> = {}): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day: 25, due_day: 10, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
/** Added 10 Mar with 0 paid: billed from the 25 Mar bill on. */
const plan = (over: Partial<Installment> = {}): Installment => ({
  id: 'i1', user_id: 'u', card_id: 'c', item_name: 'Fake Plan', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 0,
  paid_as_of: '2026-03-09', created_at: day(10).toISOString(), ...over,
})
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: day(20).toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const charge = (amount: number, on: Date, cardId = 'c') => tx({ amount, payment_method: 'CREDIT_CARD', card_id: cardId, tx_date: on.toISOString() })
/** Like `payBill`: no split. */
const pay = (amount: number, on: Date, type: PayType = 'custom', cardId = 'c') =>
  tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, tx_date: on.toISOString(), card_id: cardId, metadata: { payment: { pay_type: type, installment_amount: 0, installments: [] } } })
/** Like `closeInstallment`. */
function closePlan(c: CreditCard, insts: Installment[], rows: Transaction[], id: string, on: Date) {
  const v = cardView(c, insts, [], rows, on).installments.find((i) => i.id === id)!
  return tx({ type: 'CARD_BILL_PAYMENT', amount: v.remaining, tx_date: on.toISOString(), card_id: c.id,
    metadata: { payment: { pay_type: 'installment_close', installment_amount: v.remaining, installments: [{ id, periods: v.left }] } } })
}
const view = (c: CreditCard, insts: Installment[], rows: Transaction[], today: Date) => cardView(c, insts, [], rows, today)
const cycle = (c: CreditCard, insts: Installment[], rows: Transaction[], today: Date) => cycleView(view(c, insts, rows, today), rows, today)
const paidOf = (c: CreditCard, insts: Installment[], rows: Transaction[], today: Date) =>
  Object.fromEntries(view(c, insts, rows, today).installments.map((i) => [i.id, i.paid]))

describe('statement dates', () => {
  it('counts statement dates after the anchor up to the day, clamped to month end', () => {
    expect(statementsBetween(25, day(24), day(25))).toBe(1)
    expect(statementsBetween(25, day(25), day(25))).toBe(0)
    expect(statementsBetween(25, day(9), day(24, 3))).toBe(1)
    expect(statementsBetween(25, day(9), day(25, 3))).toBe(2)
    // Day 31 in February: the 28th; in a leap year the 29th.
    expect(statementsBetween(31, day(31, 0), day(28, 1))).toBe(1)
    expect(statementsBetween(31, day(31, 0, 2028), day(28, 1, 2028))).toBe(0)
    expect(statementsBetween(31, day(31, 0, 2028), day(29, 1, 2028))).toBe(1)
    // Year rollover.
    expect(statementsBetween(31, day(30, 10), day(1, 0, 2027))).toBe(1)
  })

  it('startAnchor: 0 paid → the day before it was added; periods paid → that day', () => {
    expect(startAnchor(0, day(10))).toBe('2026-03-09')
    expect(startAnchor(3, day(10))).toBe('2026-03-10')
    expect(startAnchor(0, new Date(2026, 0, 1, 9))).toBe('2025-12-31')
  })

  it('a row saved without paid_as_of falls back on created_at', () => {
    const p = plan({ paid_as_of: null, created_at: day(25).toISOString() })
    expect(billedSince(p, 25, day(25))).toBe(1)
    expect(billedSince({ ...p, paid_months: 2 }, 25, day(25))).toBe(0)
    expect(billedSince({ ...p, created_at: '' }, 25, day(25, 5))).toBe(0)
  })
})

describe('fake example (statement day 25, ฿1,000 × 10 added 10 Mar with 0 paid)', () => {
  const C = card()
  const P = [plan()]
  const march = [charge(2000, day(1)), charge(3000, day(20))]

  it('25 Mar bill = 5,000 + 1,000 = ฿6,000, plan 1/10', () => {
    const v = cycle(C, P, march, day(25))
    expect(v).toMatchObject({ bill: 6000, billedInstallments: 1000, due: 6000 })
    expect(paidOf(C, P, march, day(25))).toEqual({ i1: 1 })
    expect(view(C, P, march, day(25)).installments[0]).toMatchObject({ billedThisCycle: true, left: 9, remaining: 9000 })
    expect(installmentChip(view(C, P, march, day(25)).installments[0])?.text).toBe('งวดนี้เข้าบิลแล้ว')
  })

  it('before 25 Mar the plan shows 0/10 and nothing billed', () => {
    const v = view(C, P, march, day(24))
    expect(v.installments[0]).toMatchObject({ paid: 0, billed: 0, billedThisCycle: false })
    expect(v.normalSigned).toBe(5000)
    expect(v.owed).toBe(15000)
  })

  it('pay ฿6,000 on 5 Apr: normalSigned 0, instRemain 9,000, owed ฿9,000; the plan stays 1/10', () => {
    const rows = [...march, pay(6000, day(5, 3), 'full')]
    const v = view(C, P, rows, day(5, 3))
    expect(v).toMatchObject({ normalSigned: 0, instRemain: 9000, owed: 9000 })
    expect(v.installments[0].paid).toBe(1)
    expect(cycle(C, P, rows, day(5, 3))).toMatchObject({ bill: 6000, paid: 6000, due: 0, state: 'paid' })
  })

  it('25 Apr: plan 2/10, bill ฿1,000 of installments + April charges', () => {
    const rows = [...march, pay(6000, day(5, 3), 'full'), charge(700, day(12, 3))]
    const v = cycle(C, P, rows, day(25, 3))
    expect(v).toMatchObject({ bill: 1700, billedInstallments: 1000, due: 1700 })
    expect(v.breakdown).toMatchObject({ carried: 6000, payments: 6000, spending: 700, installments: 1000 })
    expect(paidOf(C, P, rows, day(25, 3))).toEqual({ i1: 2 })
    expect(view(C, P, rows, day(25, 3)).owed).toBe(1700 + 8000)
  })

  it('the same plan added on 26 Mar: first period on the 25 Apr bill', () => {
    const late = [plan({ paid_as_of: startAnchor(0, day(26)), created_at: day(26).toISOString() })]
    expect(cycle(C, late, march, day(26))).toMatchObject({ bill: 5000, billedInstallments: 0 })
    const v = view(C, late, march, day(26)).installments[0]
    expect(v).toMatchObject({ paid: 0, startsNextBill: true })
    expect(installmentChip(v)?.text).toBe('เริ่มในบิลรอบหน้า')
    expect(cycle(C, late, march, day(25, 3))).toMatchObject({ billedInstallments: 1000 })
    expect(paidOf(C, late, march, day(25, 3))).toEqual({ i1: 1 })
  })

  it('a plan added on the statement day itself is on that bill (JJ-56)', () => {
    const same = [plan({ paid_as_of: startAnchor(0, day(25)), created_at: day(25).toISOString() })]
    expect(cycle(C, same, march, day(25))).toMatchObject({ bill: 6000, billedInstallments: 1000 })
  })
})

describe('paying never moves periods', () => {
  const C = card()
  const P = [plan()]
  const base = [charge(5000, day(20))]

  it('no payment, partial, full, overpaid, zero, double tap: the plan is 1/10 on 25 Mar → 5 Apr either way', () => {
    for (const rows of [
      base,
      [...base, pay(2000, day(28))],
      [...base, pay(6000, day(28))],
      [...base, pay(9000, day(28))],
      [...base, pay(0, day(28))],
      [...base, pay(6000, day(28)), pay(6000, day(28))],
    ]) {
      expect(paidOf(C, P, rows, day(5, 3))).toEqual({ i1: 1 })
      expect(view(C, P, rows, day(5, 3)).instRemain).toBe(9000)
    }
  })

  it('statement date passing moves exactly one period per open plan, paid or not', () => {
    const two = [plan(), plan({ id: 'i2', monthly_amount: 500, total_months: 6, total_amount: 3000 })]
    expect(paidOf(C, two, base, day(25))).toEqual({ i1: 1, i2: 1 })
    expect(paidOf(C, two, base, day(24, 3))).toEqual({ i1: 1, i2: 1 })
    expect(paidOf(C, two, base, day(25, 3))).toEqual({ i1: 2, i2: 2 })
    expect(paidOf(C, two, base, day(25, 4))).toEqual({ i1: 3, i2: 3 })
    expect(billedInstallmentsAt(view(C, two, base, day(25, 4)), day(25, 4))).toBe(1500)
  })

  it('a missed bill is card debt, not an unpaid period', () => {
    const v = cycle(C, P, base, day(25, 3))
    expect(v).toMatchObject({ bill: 7000, billedInstallments: 1000 })
    expect(v.breakdown.carried).toBe(6000)
    expect(paidOf(C, P, base, day(25, 3))).toEqual({ i1: 2 })
  })

  it('deleting or editing the payment changes the bill, never the periods', () => {
    const paid = [...base, pay(6000, day(28))]
    expect(cycle(C, P, paid, day(5, 3)).due).toBe(0)
    expect(cycle(C, P, base, day(5, 3)).due).toBe(6000)
    const edited = [...base, { ...paid[1], amount: 4000 }]
    expect(cycle(C, P, edited, day(5, 3)).due).toBe(2000)
    for (const rows of [paid, base, edited]) expect(paidOf(C, P, rows, day(5, 3))).toEqual({ i1: 1 })
  })
})

describe('overpaying (old JJ-66 scenarios): the credit pays later bills through normalSigned alone', () => {
  const C = card()
  const P = [plan()]

  it('overpay ฿10,000 on a ฿6,000 bill: the next bills are 0 while the credit lasts, then billed again', () => {
    const rows = [charge(5000, day(20)), pay(10000, day(28))]
    // Credit 4,000 after the March bill.
    expect(view(C, P, rows, day(5, 3)).normalSigned).toBe(-4000)
    const bills = [3, 4, 5, 6, 7].map((m) => cycle(C, P, rows, day(25, m)).bill)
    // Credit 4,000 covers April to July (1,000 each); August is billed.
    expect(bills).toEqual([0, 0, 0, 0, 1000])
    expect(paidOf(C, P, rows, day(25, 7))).toEqual({ i1: 6 })
    // Each period counted once: owed = periods left only.
    expect(view(C, P, rows, day(25, 7)).owed).toBe(1000 + 4000)
  })

  it('a credit smaller than the period lowers the bill; paying the rest clears it', () => {
    const rows = [charge(5000, day(20)), pay(6400, day(28))]
    expect(cycle(C, P, rows, day(25, 3))).toMatchObject({ bill: 600, billedInstallments: 1000 })
    const paid = [...rows, pay(600, day(28, 3))]
    expect(cycle(C, P, paid, day(28, 3))).toMatchObject({ due: 0, state: 'paid' })
    expect(paidOf(C, P, paid, day(28, 3))).toEqual({ i1: 2 })
  })

  it('new spending eats the credit first', () => {
    const rows = [charge(5000, day(20)), pay(7000, day(28)), charge(1500, day(1, 3))]
    // Credit 1,000 − 1,500 spending + 1,000 period = 1,500 billed.
    expect(cycle(C, P, rows, day(25, 3))).toMatchObject({ bill: 1500 })
  })

  it('the credit stops at the last period of the plan', () => {
    const short = [plan({ total_months: 2, total_amount: 2000 })]
    const rows = [charge(5000, day(20)), pay(20000, day(28))]
    expect(paidOf(C, short, rows, day(25, 5))).toEqual({ i1: 2 })
    // Only two periods were ever billed: 20,000 − 5,000 − 2,000.
    expect(view(C, short, rows, day(25, 5)).normalSigned).toBe(-13000)
    expect(view(C, short, rows, day(25, 5)).installments[0]).toMatchObject({ closed: true, billed: 2, remaining: 0 })
  })
})

describe('several plans and closing early', () => {
  const C = card()
  const A = plan({ id: 'a', monthly_amount: 3500, total_amount: 35000 })
  const B = plan({ id: 'b', monthly_amount: 800, total_amount: 8000 })
  const base = [charge(5000, day(20))]

  it('bill = spending + one period of each plan; a partial payment leaves the rest due', () => {
    const rows = [...base, pay(4000, day(28))]
    expect(cycle(C, [A, B], rows, day(28))).toMatchObject({ bill: 9300, billedInstallments: 4300, paid: 4000, due: 5300, state: 'partial' })
    expect(paidOf(C, [A, B], rows, day(28))).toEqual({ a: 1, b: 1 })
  })

  it('"ปิดยอด" closes the plan with the remaining amount and leaves normal spending as it was', () => {
    const before = view(C, [A, B], base, day(28))
    const close = closePlan(C, [A, B], base, 'a', day(28))
    expect(close.amount).toBe(9 * 3500)
    const rows = [...base, close]
    const after = view(C, [A, B], rows, day(28))
    expect(after.normalSigned).toBe(before.normalSigned)
    expect(after.installments.find((i) => i.id === 'a')).toMatchObject({ paid: 10, closed: true, remaining: 0, closePeriods: 9 })
    expect(installmentChip(after.installments.find((i) => i.id === 'a')!)?.text).toBe('ปิดยอดแล้ว')
    // B's billed period is still due on the bill.
    expect(cycle(C, [A, B], rows, day(28))).toMatchObject({ bill: 9300, paid: 0, due: 9300 })
    expect(after.owed).toBe(round(before.owed - 9 * 3500))
    // Next statement: A bills nothing more.
    expect(billedInstallmentsAt(view(C, [A, B], rows, day(25, 3)), day(25, 3))).toBe(800)
    expect(paidOf(C, [A, B], rows, day(25, 3))).toEqual({ a: 10, b: 2 })
  })
})

describe('shared limit group', () => {
  it('paying one card never moves the other card\'s plan; freeLimit counts each period once', () => {
    const c1 = card({ id: 'c1', limit_group: 'g', credit_limit: 50000 })
    const c2 = card({ id: 'c2', limit_group: 'g', credit_limit: 50000 })
    const insts = [plan({ id: 'p1', card_id: 'c1' }), plan({ id: 'p2', card_id: 'c2' })]
    const rows = [charge(2000, day(20), 'c1'), charge(3000, day(20), 'c2'), pay(3000, day(28), 'full', 'c1')]
    const views = [c1, c2].map((c) => cardView(c, insts, [], rows, day(28)))
    expect(views.map((v) => v.installments[0].paid)).toEqual([1, 1])
    const cycles = views.map((v) => cycleView(v, rows, day(28)))
    const pool = [...limitPools(views).values()][0]
    // c1: 0 normal + 9,000 left; c2: 4,000 normal + 9,000 left.
    expect(freeLimit(pool, cycles)).toMatchObject({ used: 22000 })
  })
})

describe('legacyAnchor (pure mirror of the 0021 backfill)', () => {
  // Statement day 25, migration on 5 Apr: L = 25 Mar.
  const today = day(5, 3)
  const old = (over: Partial<Installment> = {}) => ({ id: 'p', total_months: 10, paid_months: 2, statement_ref: null, created_at: day(1, 0).toISOString(), ...over })
  const tick = (on: Date, periods = 1, type: PayType = 'custom', id = 'p') =>
    tx({ type: 'CARD_BILL_PAYMENT', amount: 1000 * periods, tx_date: on.toISOString(), card_id: 'c',
      metadata: { payment: { pay_type: type, installment_amount: 1000 * periods, installments: [{ id, periods }] } } })

  it('latest bill already ticked (payment from L on): paid_months takes every tick, anchor L', () => {
    expect(legacyAnchor(old(), 25, [tick(day(5, 2)), tick(day(28))], today)).toEqual({ paid_months: 4, paid_as_of: '2026-03-25' })
  })

  it('latest bill not ticked yet: anchor L − 1, so its period counts once', () => {
    expect(legacyAnchor(old(), 25, [tick(day(5, 2))], today)).toEqual({ paid_months: 3, paid_as_of: '2026-03-24' })
  })

  it('plan created after the cut with 0 paid: not on bill L, anchor L', () => {
    expect(legacyAnchor(old({ paid_months: 0, created_at: day(1, 3).toISOString() }), 25, [], today)).toEqual({ paid_months: 0, paid_as_of: '2026-03-25' })
  })

  it('plan created after the cut with periods typed: on bill L, anchor L − 1', () => {
    expect(legacyAnchor(old({ paid_months: 3, created_at: day(1, 3).toISOString() }), 25, [], today)).toEqual({ paid_months: 3, paid_as_of: '2026-03-24' })
  })

  it('statement plan (statement_ref) created after the cut: on bill L', () => {
    expect(legacyAnchor(old({ paid_months: 0, statement_ref: 'fake:ref', created_at: day(1, 3).toISOString() }), 25, [], today)).toEqual({ paid_months: 0, paid_as_of: '2026-03-24' })
  })

  it('closed plan: close rows keep their periods, the plan stays closed', () => {
    const close = tick(day(28), 8, 'installment_close')
    const r = legacyAnchor(old(), 25, [close], today)
    expect(r).toEqual({ paid_months: 2, paid_as_of: '2026-03-24' })
    const P = plan({ id: 'p', monthly_amount: 1000, ...r, created_at: day(1, 0).toISOString() })
    const v = view(card(), [P], [close], today).installments[0]
    expect(v).toMatchObject({ paid: 10, closed: true, billed: 0 })
  })

  it('ticks of other plans and the paid_months cap', () => {
    expect(legacyAnchor(old({ paid_months: 9 }), 25, [tick(day(28), 1, 'custom', 'other'), tick(day(5, 2), 3)], today)).toEqual({ paid_months: 10, paid_as_of: '2026-03-24' })
  })

  it('after the backfill an old full payment keeps normal spending where it was', () => {
    // Before: 25 Mar bill 5,000 + 1,000, paid in full on 28 Mar with a split of 1,000 to the plan.
    const rows = [charge(5000, day(20)), tick(day(28)), { ...pay(5000, day(28)) }]
    const r = legacyAnchor(old({ paid_months: 0, created_at: day(1, 2).toISOString() }), 25, rows, today)
    expect(r).toEqual({ paid_months: 1, paid_as_of: '2026-03-25' })
    const P = plan({ id: 'p', ...r })
    const v = view(card(), [P], rows, today)
    expect(v).toMatchObject({ normalSigned: 0, instRemain: 9000 })
    expect(v.installments[0].paid).toBe(1)
    // The next statement moves it on once.
    expect(paidOf(card(), [P], rows, day(25, 3))).toEqual({ p: 2 })
  })
})

const round = (n: number) => Math.round(n * 100) / 100
