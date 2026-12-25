import { describe, expect, it } from 'vitest'
import type { Account, CreditCard, Installment, Loan, PayType, Subscription, Transaction } from '../types/database'
import { cycleView, freeLimit, leftToSpend, monthSpendSplit, stillToPay } from './billingCycle'
import { cardView, limitPools, poolKey } from './calculators'
import { loanView } from './loans'

// Edge cases for JJ-50. Fake data only. Months are 0-based: 11 = December.
const TODAY = new Date(2026, 11, 20, 12)
const at = (m: number, day: number, y = 2026) => new Date(y, m, day, 12).toISOString()
const day = (y: number, m: number, d: number, h = 12) => new Date(y, m, d, h)

const card = (over: Partial<CreditCard>): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day: 3, due_day: 23, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `e${++seq}`, user_id: 'u', tx_date: at(11, 20), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const charge = (cardId: string, amount: number, date: string, over: Partial<Transaction> = {}) =>
  tx({ amount, tx_date: date, payment_method: 'CREDIT_CARD', card_id: cardId, ...over })
const pay = (cardId: string, amount: number, date: string, installment_amount = 0, installments: { id: string; periods: number }[] = [], pay_type: PayType = 'custom') =>
  tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, tx_date: date, card_id: cardId, metadata: { payment: { pay_type, installment_amount, installments } } })
const cycle = (c: CreditCard, rows: Transaction[], today = TODAY, insts: Installment[] = []) => cycleView(cardView(c, insts, [], rows, today), rows, today)

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'ออมทรัพย์', name: 'Fake Wallet', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 0, color: 0, show_in_chat: true, is_default: false, archived_at: null, created_at: '', ...over,
})
const sub = (over: Partial<Subscription>): Subscription => ({
  id: 's', user_id: 'u', kind: 'out', card_id: null, account_id: null, service_name: 'Fake Rent', monthly_amount: 8000, billing_day: 24, cycle_months: 1, anchor_month: null,
  auto_record: true, is_active: true, billed_through: '2026-11-24', category: null, category_id: null, weekend_shift: false, skip_month: null, created_at: '', ...over,
})
const loan = (over: Partial<Loan> = {}): Loan => ({
  id: 'l', user_id: 'u', type: 'car', name: 'Fake Car', lender: null, base_balance: 300000, monthly_amount: 6200, due_day: 28, interest_rate: null,
  total_months: 48, paid_months: 10, sort_order: 0, created_at: '', ...over,
})
const plan = (over: Partial<Installment> = {}): Installment => ({
  id: 'i1', user_id: 'u', card_id: 'c', item_name: 'Fake Phone', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4, created_at: '', ...over,
})
const loanPaid = (amount: number, date: string, loanId = 'l') => tx({ category: 'ผ่อนสินเชื่อ', amount, tx_date: date, metadata: { loan_id: loanId } })

// Today on the statement day and on the due day -----------------------------

describe('today on the statement day or the due day', () => {
  const S = card({ id: 'S', initial_balance: 2000, statement_day: 3, due_day: 23 })

  it('on the statement day a charge of that day is in the bill and nothing is spent this cycle yet', () => {
    const v = cycle(S, [charge('S', 450, at(11, 3)), charge('S', 50, at(11, 2))], day(2026, 11, 3, 23))
    expect(v.statementDate).toEqual(new Date(2026, 11, 3))
    expect(v).toMatchObject({ bill: 2500, cycleCharges: 0, cycleSpend: 0, state: 'unpaid', dueIn: 20 })
  })

  it('on the due day it is still unpaid (due in 0 days), the day after it is overdue', () => {
    expect(cycle(S, [], day(2026, 11, 23, 23))).toMatchObject({ state: 'unpaid', dueIn: 0, due: 2000 })
    expect(cycle(S, [], day(2026, 11, 24, 0))).toMatchObject({ state: 'overdue', dueIn: -1 })
  })

  it('overdue lasts until the next statement date, then the unpaid bill is part of the new one', () => {
    expect(cycle(S, [], day(2027, 0, 2))).toMatchObject({ state: 'overdue', due: 2000 })
    const jan = cycle(S, [charge('S', 300, at(11, 28))], day(2027, 0, 3))
    expect(jan.statementDate).toEqual(new Date(2027, 0, 3))
    expect(jan).toMatchObject({ state: 'unpaid', bill: 2300, due: 2300 })
    expect(jan.dueDate).toEqual(new Date(2027, 0, 23))
  })

  // JJ-58: a payment dated on the statement day pays that bill (the one shown that day), so it counts in
  // `paid`, like a payment after it, and `allocatePayment` ticks that bill's periods. Charges of that day
  // are still on the bill. Same `due` as before JJ-58; `bill` and `paid` now show the payment.
  it('a payment dated on the statement day pays that bill', () => {
    const v = cycle(S, [charge('S', 1000, at(11, 1)), pay('S', 1000, at(11, 3))], day(2026, 11, 10))
    expect(v).toMatchObject({ bill: 3000, paid: 1000, due: 2000, state: 'partial' })
    expect(v.breakdown.payments).toBe(0)
  })
})

// Year boundary -------------------------------------------------------------

describe('year boundary (Dec to Jan)', () => {
  const Y = card({ id: 'Y', initial_balance: 5000, statement_day: 24, due_day: 10 })
  const rows = [charge('Y', 1200, at(11, 26)), charge('Y', 300.5, at(0, 1, 2027))]

  it('statement of 24 Dec, due 10 Jan; spending this cycle spans both years', () => {
    const v = cycle(Y, rows, day(2027, 0, 2))
    expect(v.statementDate).toEqual(new Date(2026, 11, 24))
    expect(v.dueDate).toEqual(new Date(2027, 0, 10))
    expect(v.nextStatementDate).toEqual(new Date(2027, 0, 24))
    expect(v.nextDueDate).toEqual(new Date(2027, 1, 10))
    expect(v).toMatchObject({ bill: 5000, cycleSpend: 1500.5, state: 'unpaid', dueIn: 8 })
  })

  it('a December payment made before the 24 Dec statement reduces that bill; a January one counts as paid', () => {
    const v = cycle(Y, [...rows, pay('Y', 1000, at(11, 20)), pay('Y', 4000, at(0, 2, 2027))], day(2027, 0, 2))
    expect(v).toMatchObject({ bill: 4000, paid: 4000, due: 0, state: 'paid' })
  })

  it('unpaid on 11 Jan: overdue', () => {
    expect(cycle(Y, rows, day(2027, 0, 11)).state).toBe('overdue')
  })

  it('monthly split of January (current month): only the January charge is unbilled; the 26 Dec one is not (decision 7)', () => {
    const today = day(2027, 0, 2)
    const v = cycle(Y, rows, today)
    expect(monthSpendSplit(rows, [v], 2027, 0, today)).toEqual({ cash: 0, billed: 0, installments: 0, unbilled: 300.5, total: 300.5 })
    expect(v.cycleSpend).toBe(1500.5)
  })

  it('monthly split of December seen in January (past month): no unbilled, the 26 Dec charge counts as card spending (PO answer c)', () => {
    const today = day(2027, 0, 2)
    const v = cycle(Y, rows, today)
    expect(monthSpendSplit(rows, [v], 2026, 11, today)).toEqual({ cash: 0, billed: 1200, installments: 0, unbilled: 0, total: 1200 })
  })
})

// Statement day 29-31 ---------------------------------------------------------

describe('statement day 29-31 in February', () => {
  it('day 31 in Feb 2027 cuts on 28 Feb: Jan 31 is carried, 1-28 Feb billed, 1 Mar is this cycle', () => {
    const F = card({ id: 'F', statement_day: 31, due_day: 15 })
    const rows = [charge('F', 100, at(0, 31, 2027)), charge('F', 200, at(1, 1, 2027)), charge('F', 300, at(1, 28, 2027)), charge('F', 400, at(2, 1, 2027))]
    const v = cycle(F, rows, day(2027, 2, 10))
    expect(v.statementDate).toEqual(new Date(2027, 1, 28))
    expect(v.previousStatementDate).toEqual(new Date(2027, 0, 31))
    expect(v.dueDate).toEqual(new Date(2027, 2, 15))
    expect(v.breakdown).toMatchObject({ carried: 100, spending: 500 })
    expect(v).toMatchObject({ bill: 600, cycleSpend: 400 })
  })

  it('day 30 in a leap year (2028) cuts on 29 Feb: a 29 Feb charge is billed', () => {
    const F = card({ id: 'F', statement_day: 30, due_day: 15 })
    const rows = [charge('F', 250, at(1, 29, 2028)), charge('F', 75, at(2, 1, 2028))]
    const v = cycle(F, rows.slice(0, 1), day(2028, 1, 29))
    expect(v.statementDate).toEqual(new Date(2028, 1, 29))
    expect(v).toMatchObject({ bill: 250, cycleSpend: 0 })
    expect(cycle(F, rows, day(2028, 2, 5))).toMatchObject({ bill: 250, cycleSpend: 75 })
  })

  it('day 29 on 28 Feb 2028 (leap): not reached, the whole of February is unbilled', () => {
    const F = card({ id: 'F', statement_day: 29, due_day: 15 })
    const rows = [charge('F', 120, at(1, 1, 2028)), charge('F', 80, at(1, 28, 2028))]
    const today = day(2028, 1, 28)
    const v = cycle(F, rows, today)
    expect(v.statementDate).toEqual(new Date(2028, 0, 29))
    expect(monthSpendSplit(rows, [v], 2028, 1, today)).toMatchObject({ billed: 0, unbilled: 200 })
  })

  it('an import for a 28 Feb statement of a day-31 card makes the bill exact', () => {
    const F = card({ id: 'F', statement_day: 31, bill_date: '2027-02-28', bill_total: 1000.99, bill_source: 'statement' })
    const imp = charge('F', 999.99, at(1, 10, 2027), { metadata: { statement: { fp: 'f', line: '1', at: '2027-03-02T00:00:00.000Z', period: '2027-02-28' } } })
    expect(cycle(F, [imp, charge('F', 1, at(1, 11, 2027))], day(2027, 2, 5))).toMatchObject({ exact: true, exactSource: 'statement', bill: 1000.99 })
  })
})

// Zero, decimals, rounding --------------------------------------------------

describe('zero and decimal amounts', () => {
  it('satang add up without float drift', () => {
    const v = cycle(card({ id: 'Z', initial_balance: 0.1 }), [charge('Z', 0.2, at(11, 1)), charge('Z', 0.7, at(11, 2)), pay('Z', 0.3, at(11, 10)), charge('Z', 0.1, at(11, 11)), charge('Z', 0.2, at(11, 12))])
    expect(v).toMatchObject({ bill: 1, paid: 0.3, due: 0.7, cycleSpend: 0.3 })
  })

  it('a bill under ฿500 has the whole bill as minimum, satang kept', () => {
    expect(cycle(card({ id: 'Z', initial_balance: 333.33 }), []).minimum).toBe(333.33)
  })

  it('minimum is a whole 8% above ฿6,250', () => {
    expect(cycle(card({ id: 'Z', initial_balance: 12345.67 }), []).minimum).toBe(988)
  })

  it('a ฿0 charge changes nothing', () => {
    expect(cycle(card({ id: 'Z' }), [charge('Z', 0, at(11, 10))])).toMatchObject({ bill: 0, cycleSpend: 0, state: 'noBill' })
  })

  it('interest: rate 0 gives 0, ฿0.01 due rounds to 0, results are integers', () => {
    expect(cycle(card({ id: 'Z', initial_balance: 50000, interest_rate: 0 }), []).interestEstimate).toBe(0)
    expect(cycle(card({ id: 'Z', initial_balance: 0.01 }), []).interestEstimate).toBe(0)
    for (const bal of [1, 99.99, 1234.56, 7777.77, 100000.01]) {
      const v = cycle(card({ id: 'Z', initial_balance: bal, interest_rate: 15.99 }), [])
      expect(Number.isInteger(v.interestEstimate)).toBe(true)
      expect(v.due).toBe(bal)
    }
  })

  it('interest is never in still-to-pay or left-to-spend', () => {
    const v = cycle(card({ id: 'Z', initial_balance: 10000 }), [])
    expect(v.interestEstimate).toBe(133)
    expect(stillToPay([v], []).cards.total).toBe(10000)
    expect(leftToSpend([wallet({ is_default: true, base_amount: 20000 })], [], [v], [], [], TODAY)).toMatchObject({ value: 10000, cards: 10000 })
  })

  it('credit limit 0: free is minus what is used', () => {
    const v = cycle(card({ id: 'Z', credit_limit: 0, initial_balance: 10 }), [])
    expect(freeLimit(limitPools([v.card]).get('Z')!, [v])).toEqual({ limit: 0, used: 10, free: -10 })
  })
})

// Earlier overpayment (decision 4) ------------------------------------------

describe('earlier overpayment', () => {
  it('overpaid before the statement date: raw bill negative → bill 0, noBill, the credit lowers spending this cycle', () => {
    const O = card({ id: 'O', initial_balance: 1000 })
    const rows = [pay('O', 1500, at(10, 20)), charge('O', 800, at(11, 10))]
    const v = cycle(O, rows)
    expect(v).toMatchObject({ bill: 0, due: 0, paid: 0, overpaid: 500, cycleCharges: 800, cycleSpend: 300, state: 'noBill', minimum: 0, interestEstimate: 0 })
    expect(v.limitUsed).toBe(300)
  })

  it('credit bigger than this cycle: spending floors at 0, limit used 0', () => {
    const O = card({ id: 'O', initial_balance: 1000 })
    const v = cycle(O, [pay('O', 3000, at(10, 20)), charge('O', 800, at(11, 10))])
    expect(v).toMatchObject({ bill: 0, cycleSpend: 0, limitUsed: 0 })
  })

  it('bill 0 and a payment in the cycle: state paid (decision 2), all of it comes off spending', () => {
    const v = cycle(card({ id: 'O' }), [pay('O', 200, at(11, 10)), charge('O', 500, at(11, 12))])
    expect(v).toMatchObject({ bill: 0, paid: 200, overpaid: 200, state: 'paid', cycleSpend: 300 })
  })
})

// Installments ----------------------------------------------------------------

describe('installments', () => {
  const I = card({ id: 'c', initial_balance: 6000 })
  // JJ-117: billed in the app from the 3 Dec statement on, so that bill holds period 5/10.
  const onBill = plan({ paid_as_of: '2026-12-02' })

  it('paying the period\'s amount after the statement date: partial, the rest still due, periods unchanged', () => {
    const p = pay('c', 3500, at(11, 10))
    const v = cycle(I, [p], TODAY, [onBill])
    expect(v).toMatchObject({ bill: 9500, paid: 3500, due: 6000, state: 'partial', overpaid: 0 })
    expect(v.card.installments[0].paid).toBe(5)
  })

  it('limit used counts the billed period once while unpaid (decision 5): 6,000 + 1,000 + 5 periods × 3,500', () => {
    const v = cycle(I, [charge('c', 1000, at(11, 10))], TODAY, [onBill])
    expect(v.limitUsed).toBe(6000 + 1000 + 17500 + 3500)
    expect(v.bill + v.cycleSpend + v.card.instRemain).toBe(v.limitUsed)
  })

  it('a closed plan bills nothing and holds no limit', () => {
    const v = cycle(I, [], TODAY, [plan({ paid_months: 10 })])
    expect(v).toMatchObject({ billedInstallments: 0, bill: 6000, limitUsed: 6000 })
  })

  // Closing a plan early pays the periods not billed yet (JJ-117): the bill, its billed period included, stays due.
  it('closing a plan early does not pay the bill', () => {
    const close = pay('c', 17500, at(11, 10), 17500, [{ id: 'i1', periods: 5 }], 'installment_close')
    const v = cycle(I, [close, charge('c', 2000, at(11, 12))], TODAY, [onBill])
    expect(v).toMatchObject({ bill: 9500, due: 9500, overpaid: 0, cycleSpend: 2000 })
    expect(v.card).toMatchObject({ instRemain: 0, normalSigned: 11500 })
    expect(v.card.installments[0].closed).toBe(true)
  })
})

// Shared limit and deleted cards ----------------------------------------------

describe('shared limit and deleted cards', () => {
  it('pool with an installment on one card and an overpaid card: credit is not shared (each card floors at 0)', () => {
    const G1 = card({ id: 'c', credit_limit: 100000, initial_balance: 5000, limit_group: 'g' })
    const G2 = card({ id: 'G2', credit_limit: 100000, initial_balance: 1000, statement_day: 15, due_day: 5, limit_group: 'g' })
    const rows = [pay('G2', 1500, at(11, 16)), charge('c', 250.25, at(11, 10))]
    const vs = [cycle(G1, rows, TODAY, [plan()]), cycle(G2, rows)]
    expect(vs[1]).toMatchObject({ overpaid: 500, limitUsed: 0 })
    const pools = limitPools(vs.map((v) => v.card))
    const f = freeLimit(pools.get(poolKey(G1))!, vs)
    expect(f).toEqual(freeLimit(pools.get(poolKey(G2))!, vs))
    expect(f).toEqual({ limit: 100000, used: 26250.25, free: 73749.75 })
  })

  it('a card in another pool does not use this pool', () => {
    const a = cycle(card({ id: 'a', credit_limit: 10000, initial_balance: 1000 }), [])
    const b = cycle(card({ id: 'b', credit_limit: 10000, initial_balance: 4000 }), [])
    expect(freeLimit(limitPools([a.card, b.card]).get('a')!, [a, b]).free).toBe(9000)
  })

  it('a deleted card (its rows and view gone) leaves every total', () => {
    const keep = card({ id: 'k', initial_balance: 3000 })
    const gone = card({ id: 'g', initial_balance: 7000 })
    const rows = [charge('k', 100, at(11, 10)), charge('g', 900, at(11, 10))]
    const before = [cycle(keep, rows), cycle(gone, rows)]
    expect(stillToPay(before, []).cards.total).toBe(10000)
    const left = rows.filter((t) => t.card_id !== 'g')
    const after = [cycle(keep, left)]
    expect(stillToPay(after, []).cards).toMatchObject({ total: 3000, count: 1 })
    expect(leftToSpend([wallet({ is_default: true, base_amount: 5000 })], left, after, [], [], TODAY).value).toBe(2000)
    expect(monthSpendSplit(left, after, 2026, 11, TODAY)).toMatchObject({ unbilled: 100, total: 100 })
  })
})

// Still to pay, loans, wallets, recurring -------------------------------------

describe('stillToPay and leftToSpend', () => {
  it('next and last due across cards, an overdue one included', () => {
    const late = cycle(card({ id: 'x', initial_balance: 100, statement_day: 24, due_day: 10 }), [])
    const soon = cycle(card({ id: 'y', initial_balance: 200, statement_day: 3, due_day: 23 }), [])
    const later = cycle(card({ id: 'z', initial_balance: 300, statement_day: 15, due_day: 5 }), [])
    expect(late.state).toBe('overdue')
    expect(stillToPay([soon, later, late], []).cards).toEqual({ total: 600, count: 3, nextDue: new Date(2026, 11, 10), lastDue: new Date(2027, 0, 5) })
  })

  it('loans: paid this month 0, paid only last month still due, closed loan 0', () => {
    const rows = [loanPaid(6200, at(11, 5), 'l1'), loanPaid(3000, at(10, 28), 'l2')]
    const views = [
      loanView(loan({ id: 'l1' }), rows, TODAY),
      loanView(loan({ id: 'l2', monthly_amount: 3000 }), rows, TODAY),
      loanView(loan({ id: 'l3', total_months: 12, paid_months: 12 }), rows, TODAY),
    ]
    expect(stillToPay([], views).loans.total).toBe(3000)
  })

  it('savings wallet counts; archived wallets and investments do not', () => {
    const ws = [
      wallet({ id: 'w1', is_default: true, base_amount: 1000.5 }),
      wallet({ id: 'w2', kind: 'save', base_amount: 20000 }),
      wallet({ id: 'w3', base_amount: 9999, archived_at: '2026-12-01T00:00:00.000Z' }),
      wallet({ id: 'w4', kind: 'invest', base_amount: 50000 }),
    ]
    expect(leftToSpend(ws, [], [], [], [], TODAY)).toMatchObject({ value: 21000.5, walletsTotal: 21000.5 })
  })

  it('recurring: a card subscription is in the bill not in recurring; a skipped month is left out; loan unpaid is added', () => {
    const subs = [sub({ id: 'card', card_id: 'c', monthly_amount: 419 }), sub({ id: 'skip', skip_month: '2026-12-01' }), sub({ id: 'gym', monthly_amount: 990.5 })]
    const v = cycle(card({ id: 'c' }), [charge('c', 419, at(11, 1), { metadata: { subscription_id: 'card' } })])
    expect(v.bill).toBe(419)
    expect(leftToSpend([wallet({ is_default: true, base_amount: 10000 })], [], [v], subs, [loanView(loan(), [], TODAY)], TODAY)).toEqual({
      value: 2390.5, walletsTotal: 10000, cards: 419, recurring: 7190.5, subscriptions: 990.5, loans: 6200,
    })
  })

  it('a paid card bill and a paid wallet leave left-to-spend as wallets minus nothing', () => {
    const c = card({ id: 'p', initial_balance: 4000 })
    const rows = [pay('p', 4000, at(11, 10))]
    const v = cycle(c, rows)
    // The payment came out of the default wallet.
    expect(leftToSpend([wallet({ is_default: true, base_amount: 10000 })], rows, [v], [], [], TODAY)).toMatchObject({ value: 6000, walletsTotal: 6000, cards: 0 })
  })
})

// Exact (decision 1) ------------------------------------------------------------

describe('exact source', () => {
  it('a chat charge from an older cycle (now in carried) keeps the bill an estimate', () => {
    const v = cycle(card({ id: 'X', initial_balance: 500 }), [charge('X', 40, at(9, 10))])
    expect(v.breakdown.carried).toBe(40)
    expect(v).toMatchObject({ exact: false, exactSource: null })
  })

  it('a typed balance with only payments in the billed cycle stays exact (typed)', () => {
    const v = cycle(card({ id: 'X', initial_balance: 500 }), [pay('X', 200, at(11, 1))])
    expect(v).toMatchObject({ bill: 300, exact: true, exactSource: 'typed' })
  })

  it('imported rows only (no chat rows) but for an older period: exact as typed, importedAt null', () => {
    const imp = charge('X', 70, at(10, 1), { metadata: { statement: { fp: 'f', line: '1', at: '2026-11-05T00:00:00.000Z', period: '2026-11-03' } } })
    expect(cycle(card({ id: 'X' }), [imp])).toMatchObject({ bill: 70, exact: true, exactSource: 'typed', importedAt: null })
  })
})
