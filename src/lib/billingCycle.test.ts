import { describe, expect, it } from 'vitest'
import type { Account, CreditCard, Installment, Loan, PayType, Subscription, Transaction } from '../types/database'
import { cycleView, freeLimit, statementDayGap, leftToSpend, monthSpendSplit, stillToPay, type CycleView } from './billingCycle'
import { cardView, limitPools, poolKey } from './calculators'
import { loanView } from './loans'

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

// Worked example of the JJ-50 section, today 20 Dec 2569 -------------------

const A = card({ id: 'A', statement_day: 3, due_day: 23, credit_limit: 80000, initial_balance: 9300 })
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
const wallets = [wallet({ id: 'w1', is_default: true, base_amount: 38000 }), wallet({ id: 'w2', kind: 'save', base_amount: 20000 })]
const subs = [sub({})]
const loans = [loanView(loan(), example, TODAY)]
const views = [A, B, C].map((c) => cycle(c, example))
const [vA, vB, vC] = views

describe('worked example (20 Dec 2569)', () => {
  it('A: ~฿10,000 to pay, an estimate because ฿700 of chat rows are inside the bill', () => {
    expect(vA.bill).toBe(10000)
    expect(vA.due).toBe(10000)
    expect(vA.exact).toBe(false)
    expect(vA.exactSource).toBeNull()
    expect(vA.state).toBe('unpaid')
  })
  it('A: due in 3 days', () => expect(vA.dueIn).toBe(3))
  it('A: minimum ฿800', () => expect(vA.minimum).toBe(800))
  it('A: interest if unpaid ~฿133', () => expect(vA.interestEstimate).toBe(133))
  it('A: this cycle ~฿1,800', () => expect(vA.cycleSpend).toBe(1800))
  it('A: วงเงินว่าง ฿68,200', () => {
    const pools = limitPools(views.map((v) => v.card))
    expect(freeLimit(pools.get(poolKey(A))!, views).free).toBe(68200)
  })
  it('A: bill breakdown adds up', () => {
    expect(vA.breakdown).toEqual({ typed: 9300, carried: 0, spending: 700, subscriptions: 0, installments: 0, payments: 0 })
  })

  it('B: paid in full, ~฿2,500 this cycle, cuts 24 Dec and is due 10 Jan', () => {
    expect(vB).toMatchObject({ bill: 3000, paid: 3000, due: 0, state: 'paid', cycleSpend: 2500, overpaid: 0, interestEstimate: 0 })
    expect(vB.nextStatementDate).toEqual(new Date(2026, 11, 24))
    expect(vB.nextDueDate).toEqual(new Date(2027, 0, 10))
  })

  it('C: no bill yet, first bill on 10 Jan 70, ~฿400 this cycle', () => {
    expect(vC).toMatchObject({ bill: 0, due: 0, state: 'noBill', cycleSpend: 400 })
    expect(vC.nextStatementDate).toEqual(new Date(2027, 0, 10))
  })

  it('เหลือใช้ได้ ~฿25,800 = 50,000 - 10,000 (A) - 8,000 (rent) - 6,200 (loan)', () => {
    expect(leftToSpend(wallets, example, views, subs, loans, TODAY)).toEqual({
      value: 25800, walletsTotal: 50000, cards: 10000, recurring: 14200, subscriptions: 8000, loans: 6200,
    })
  })

  it('cards tab: ฿16,200 still to pay (A 10,000 + loan 6,200), next due 23 Dec', () => {
    const s = stillToPay(views, loans)
    expect(s.cards.total + s.loans.total).toBe(16200)
    expect(s.cards).toMatchObject({ total: 10000, count: 1 })
    expect(s.loans.total).toBe(6200)
    expect(s.cards.nextDue).toEqual(new Date(2026, 11, 23))
    expect(s.cards.lastDue).toEqual(new Date(2026, 11, 23))
  })

  it('monthly summary: cash 5,000 · billed 700 · installments 0 · unbilled ~4,700 · used 10,400', () => {
    expect(monthSpendSplit(example, views, 2026, 11, TODAY)).toEqual({ cash: 5000, billed: 700, installments: 0, unbilled: 4700, total: 10400 })
  })
})

// States ------------------------------------------------------------------

describe('cycleView states', () => {
  const D = card({ id: 'D', initial_balance: 10000 })

  it('unpaid → partial → paid as ฿4,000 then ฿6,000 is paid after the statement date', () => {
    const p1 = pay('D', 4000, at(11, 10))
    const p2 = pay('D', 6000, at(11, 15))
    expect(cycle(D, [])).toMatchObject({ state: 'unpaid', due: 10000, paid: 0 })
    expect(cycle(D, [p1])).toMatchObject({ state: 'partial', due: 6000, paid: 4000 })
    expect(cycle(D, [p1, p2])).toMatchObject({ state: 'paid', due: 0, paid: 10000, minimum: 0, interestEstimate: 0 })
  })

  it('minimum comes down by what was paid, never below 0', () => {
    expect(cycle(D, [pay('D', 300, at(11, 10))]).minimum).toBe(500)
    expect(cycle(D, [pay('D', 900, at(11, 10))]).minimum).toBe(0)
  })

  it('overdue once the due date has passed with money still due', () => {
    const late = new Date(2026, 11, 24, 12)
    expect(cycle(D, [], late)).toMatchObject({ state: 'overdue', due: 10000, dueIn: -1 })
    expect(cycle(D, [pay('D', 4000, at(11, 10))], late)).toMatchObject({ state: 'overdue', due: 6000 })
    expect(cycle(D, [pay('D', 10000, at(11, 10))], late).state).toBe('paid')
  })

  it('overpaying ฿12,000 on a ฿10,000 bill: paid, ฿2,000 over comes off this cycle, floor 0', () => {
    const over = pay('D', 12000, at(11, 10))
    expect(cycle(D, [over, charge('D', 3000, at(11, 12))])).toMatchObject({ state: 'paid', due: 0, overpaid: 2000, cycleCharges: 3000, cycleSpend: 1000 })
    expect(cycle(D, [over, charge('D', 1500, at(11, 12))])).toMatchObject({ overpaid: 2000, cycleSpend: 0 })
  })

  it('an overpayment lowers the next bill', () => {
    const rows = [pay('D', 12000, at(11, 10)), charge('D', 3000, at(11, 12))]
    expect(cycle(D, rows, new Date(2027, 0, 5, 12))).toMatchObject({ bill: 1000, paid: 0, cycleSpend: 0 })
  })

  it('฿4,000 left unpaid is carried into the next bill and the old bill is gone', () => {
    const rows = [pay('D', 6000, at(11, 10)), charge('D', 1800, at(11, 15))]
    const next = cycle(D, rows, new Date(2027, 0, 5, 12))
    expect(next.statementDate).toEqual(new Date(2027, 0, 3))
    expect(next).toMatchObject({ bill: 5800, paid: 0, due: 5800, cycleSpend: 0, state: 'unpaid' })
    expect(next.breakdown).toEqual({ typed: 10000, carried: 0, spending: 1800, subscriptions: 0, installments: 0, payments: 6000 })
    expect(next.dueDate).toEqual(new Date(2027, 0, 23))
  })

  it('a later cycle carries the earlier one in `carried`', () => {
    const rows = [pay('D', 6000, at(11, 10)), charge('D', 1800, at(11, 15)), charge('D', 200, at(0, 10, 2027)), charge('D', 99, at(1, 4, 2027))]
    const feb = cycle(D, rows, new Date(2027, 1, 5, 12))
    expect(feb.breakdown).toMatchObject({ typed: 10000, carried: -4200, spending: 200, payments: 0 })
    expect(feb.bill).toBe(6000)
    expect(feb.cycleSpend).toBe(99)
  })

  it('new card added after its statement day with balance 0: no bill, first bill next statement date', () => {
    const v = cycle(card({ id: 'N', statement_day: 10 }), [])
    expect(v).toMatchObject({ state: 'noBill', bill: 0, due: 0, minimum: 0, exact: true, exactSource: 'typed' })
    expect(v.nextStatementDate).toEqual(new Date(2027, 0, 10))
  })

  it('new card with a typed balance: that is the latest bill, exact from what was typed', () => {
    expect(cycle(card({ id: 'N', initial_balance: 4321.5 }), [charge('N', 100, at(11, 10))])).toMatchObject({
      bill: 4321.5, exact: true, exactSource: 'typed', cycleSpend: 100,
    })
  })

  it('subscriptions of the billed cycle are shown apart', () => {
    const rows = [charge('D', 419, at(11, 1), { metadata: { subscription_id: 's1' } }), charge('D', 81, at(11, 2))]
    expect(cycle(D, rows).breakdown).toMatchObject({ spending: 81, subscriptions: 419 })
    expect(cycle(D, rows).bill).toBe(10500)
  })
})

// Exact -------------------------------------------------------------------

describe('exact', () => {
  const E = card({ id: 'E', initial_balance: 2000 })
  const imported = (period: string) =>
    charge('E', 1234.56, at(11, 1), { metadata: { statement: { fp: 'f', line: '1', at: '2026-12-15T10:00:00.000Z', period } } })

  /** What an import stores of the printed bill (JJ-141). */
  const printed = (bill_date: string, bill_total: number): Partial<CreditCard> => ({ bill_date, bill_total, bill_source: 'statement' })

  it('a statement imported for the latest statement date makes the bill exact, from the statement', () => {
    const v = cycle({ ...E, ...printed('2026-12-03', 3284.56) }, [imported('2026-12-03'), charge('E', 50, at(11, 2))])
    expect(v).toMatchObject({ exact: true, exactSource: 'statement', importedAt: '2026-12-15T10:00:00.000Z', bill: 3284.56 })
  })

  // JJ-57: the card's own record of its last import. TODAY is 20 Dec, E cuts on day 3: latest 3 Dec.
  const chat = [charge('E', 50, at(11, 2))]
  const onCard = (date: string, over: Partial<CreditCard> = {}) =>
    card({ id: 'E', initial_balance: 2000, last_statement_date: date, last_statement_imported_at: '2026-12-18T09:00:00.000Z', ...printed(date, 2050), ...over })

  it('every line already in chat (no imported row): the card record makes the bill exact', () => {
    expect(cycle(onCard('2026-12-03'), chat)).toMatchObject({ exact: true, exactSource: 'statement', importedAt: '2026-12-18T09:00:00.000Z', bill: 2050 })
  })

  it.each(['2026-12-04', '2026-12-05', '2026-12-06', '2026-12-02', '2026-12-01', '2026-11-30'])('printed %s, within 3 days of the 3rd: exact', (date) => {
    expect(cycle(onCard(date), chat)).toMatchObject({ exact: true, exactSource: 'statement' })
  })

  it.each(['2026-12-07', '2026-11-29'])('printed %s, 4 days off: not exact', (date) => {
    expect(cycle(onCard(date), chat)).toMatchObject({ exact: false, exactSource: null, importedAt: null })
  })

  it('only the statement of the cycle before: not exact, or typed by the old rule', () => {
    expect(cycle(onCard('2026-11-03'), chat)).toMatchObject({ exact: false, exactSource: null })
    expect(cycle(onCard('2026-11-03'), [])).toMatchObject({ exact: true, exactSource: 'typed', importedAt: null })
  })

  it('statement day not reached this month: last month is the window, a file of this month before the day is not it', () => {
    const late = (date: string) => onCard(date, { statement_day: 25 })
    expect(cycle(late('2026-11-25'), [charge('E', 50, at(10, 10))])).toMatchObject({ exact: true, exactSource: 'statement' })
    expect(cycle(late('2026-12-10'), [charge('E', 50, at(10, 10))])).toMatchObject({ exact: false, exactSource: null })
  })

  it('statement day 31 in February: the cut is the 28th, ±3 days around it', () => {
    const feb = (date: string) => onCard(date, { statement_day: 31 })
    const march = new Date(2027, 2, 10, 12)
    const rows = [charge('E', 50, at(1, 10, 2027))]
    expect(cycle(feb('2027-02-28'), rows, march)).toMatchObject({ exact: true, exactSource: 'statement' })
    expect(cycle(feb('2027-03-03'), rows, march)).toMatchObject({ exact: true, exactSource: 'statement' })
    expect(cycle(feb('2027-03-04'), rows, march)).toMatchObject({ exact: false })
    expect(cycle(feb('2027-01-31'), rows, march)).toMatchObject({ exact: false })
  })

  it('no import on the card: the import time comes from the imported row', () => {
    expect(cycle(onCard('2026-11-03', printed('2026-12-03', 3284.56)), [imported('2026-12-03'), ...chat])).toMatchObject({ exactSource: 'statement', importedAt: '2026-12-15T10:00:00.000Z' })
  })

  it('statementDayGap: days to the nearest statement day, for the import hint (more than 3 shows it)', () => {
    expect(statementDayGap(3, '2027-01-05')).toBe(2)
    expect(statementDayGap(3, '2027-01-02')).toBe(1)
    expect(statementDayGap(3, '2027-01-07')).toBe(4)
    expect(statementDayGap(28, '2027-01-02')).toBe(5)
    expect(statementDayGap(31, '2027-02-28')).toBe(0)
    expect(statementDayGap(10, '2026-12-25')).toBe(15)
  })

  // JJ-141
  it('an import from before 0019 has no printed total: no badge', () => {
    const c = onCard('2026-12-03', { bill_date: null, bill_total: null, bill_source: null })
    expect(cycle(c, chat)).toMatchObject({ exact: false, exactSource: null })
  })

  it('a bill that differs from the printed total is an estimate, not "from the statement"', () => {
    expect(cycle(onCard('2026-12-03', { bill_total: 2050.01 }), chat)).toMatchObject({ exact: false, exactSource: null, bill: 2050 })
    expect(cycle(onCard('2026-12-03', { bill_total: 1999 }), [])).toMatchObject({ exact: false, exactSource: null, bill: 2000 })
  })

  it('a bill the user typed is "edited"', () => {
    expect(cycle(onCard('2026-12-03', { bill_source: 'user' }), chat)).toMatchObject({ exact: true, exactSource: 'edited' })
  })

  it('the stored minimum replaces the 8% estimate for its own bill only, less what is paid', () => {
    const c = onCard('2026-12-03', { bill_minimum: 321.5 })
    expect(cycle(c, chat)).toMatchObject({ minimum: 321.5, minimumStored: true })
    expect(cycle(c, [...chat, pay('E', 300, at(11, 10))])).toMatchObject({ minimum: 21.5, due: 1750 })
    expect(cycle(c, chat, new Date(2027, 0, 10, 12))).toMatchObject({ minimum: 500, minimumStored: false, exactSource: null })
  })

  it('chat rows in the billed cycle and no import: not exact', () => {
    expect(cycle(E, [charge('E', 50, at(11, 2))])).toMatchObject({ exact: false, exactSource: null })
  })

  it('an import of an older statement does not make the latest bill exact when chat rows are in it', () => {
    expect(cycle(E, [imported('2026-11-03'), charge('E', 50, at(11, 2))])).toMatchObject({ exact: false, exactSource: null })
  })

  it('chat rows only after the statement date leave the typed bill exact', () => {
    expect(cycle(E, [charge('E', 50, at(11, 10))])).toMatchObject({ exact: true, exactSource: 'typed', bill: 2000 })
  })
})

// Installments and the free limit -------------------------------------------

describe('installments and freeLimit', () => {
  const I = card({ id: 'c', initial_balance: 6000, credit_limit: 80000 })
  // JJ-117: billed in the app from the 3 Dec statement on, so that bill holds period 5/10.
  const onBill = plan({ paid_as_of: '2026-12-02' })

  it('the billed installment period is in the bill and the minimum', () => {
    const v = cycle(I, [], TODAY, [onBill])
    expect(v).toMatchObject({ bill: 9500, billedInstallments: 3500, due: 9500, minimum: 4000 })
    expect(v.breakdown.installments).toBe(3500)
  })

  it('freeLimit counts the billed period once: 80,000 - 9,500 - 17,500 = 53,000', () => {
    const v = cycle(I, [], TODAY, [onBill])
    expect(v.card.instRemain).toBe(17500)
    const pool = limitPools([v.card]).get('c')!
    expect(freeLimit(pool, [v]).free).toBe(53000)
    // JJ-117: the billed period left instRemain, so bill + instRemain counts it once.
    expect(freeLimit(pool, [v]).free).toBe(80000 - v.bill - v.card.instRemain)
  })

  it('paying the period after the statement date: paid, the period leaves the limit used', () => {
    const p = pay('c', 9500, at(11, 10), 0, [], 'full')
    const v = cycle(I, [p], TODAY, [onBill])
    expect(v).toMatchObject({ bill: 9500, paid: 9500, due: 0, state: 'paid' })
    expect(v.card.installments[0].paid).toBe(5)
    expect(freeLimit(limitPools([v.card]).get('c')!, [v]).free).toBe(62500)
  })

  it('a plan paid off before the statement date is not billed', () => {
    const p = pay('c', 3500, at(10, 20), 3500, [{ id: 'i1', periods: 1 }], 'installment')
    expect(cycle(I, [p], TODAY, [plan({ paid_months: 9 })])).toMatchObject({ billedInstallments: 0, bill: 6000 })
  })

  it('two cards in one limit_group show the same วงเงินว่าง', () => {
    const G1 = card({ id: 'G1', credit_limit: 50000, initial_balance: 7000, limit_group: 'g' })
    const G2 = card({ id: 'G2', credit_limit: 50000, initial_balance: 3000, statement_day: 20, limit_group: 'g' })
    const rows = [charge('G1', 500, at(11, 10)), charge('G2', 250, at(11, 20))]
    const vs = [cycle(G1, rows), cycle(G2, rows)]
    const pools = limitPools(vs.map((v) => v.card))
    const f1 = freeLimit(pools.get(poolKey(G1))!, vs)
    const f2 = freeLimit(pools.get(poolKey(G2))!, vs)
    expect(f1).toEqual(f2)
    expect(f1).toEqual({ limit: 50000, used: 10750, free: 39250 })
  })

  it('over the limit: free is negative', () => {
    const v = cycle(card({ id: 'O', credit_limit: 1000, initial_balance: 1500 }), [])
    expect(freeLimit(limitPools([v.card]).get('O')!, [v]).free).toBe(-500)
  })
})

// Interest ----------------------------------------------------------------

describe('interestEstimate', () => {
  it('is a whole number and never part of bill, due, owed or still-to-pay', () => {
    const c = card({ id: 'R', initial_balance: 1234.56, interest_rate: 16.5 })
    const v = cycle(c, [])
    expect(Number.isInteger(v.interestEstimate)).toBe(true)
    expect(v.interestEstimate).toBe(17)
    expect(v).toMatchObject({ bill: 1234.56, due: 1234.56 })
    expect(v.card.owed).toBe(1234.56)
    expect(stillToPay([v], []).cards.total).toBe(1234.56)
  })

  it('is 0 once nothing is due', () => {
    const c = card({ id: 'R', initial_balance: 1000 })
    expect(cycle(c, [pay('R', 1000, at(11, 10))]).interestEstimate).toBe(0)
  })
})

// Left to spend and still to pay --------------------------------------------

describe('leftToSpend and stillToPay', () => {
  it('no wallets, no recurring payments or loans', () => {
    expect(leftToSpend([], [], [vA], [], [], TODAY)).toEqual({ value: -10000, walletsTotal: 0, cards: 10000, recurring: 0, subscriptions: 0, loans: 0 })
  })

  it('leaves out recurring payments on a card, handled ones, money in, inactive ones and months not billed', () => {
    const list = [
      sub({ id: 's1', card_id: 'A' }),
      sub({ id: 's2', billed_through: '2026-12-01' }),
      sub({ id: 's3', kind: 'in' }),
      sub({ id: 's4', is_active: false }),
      sub({ id: 's5', cycle_months: 12, anchor_month: '2026-06-01' }),
      sub({ id: 's6', monthly_amount: 500 }),
    ]
    expect(leftToSpend([wallet({ is_default: true, base_amount: 1000 })], [], [], list, [], TODAY)).toMatchObject({ value: 500, subscriptions: 500 })
  })

  it('a loan paid this month is not deducted', () => {
    const paid = tx({ category: 'ผ่อนสินเชื่อ', amount: 6200, tx_date: at(11, 15), metadata: { loan_id: 'l' } })
    expect(stillToPay([], [loanView(loan(), [paid], TODAY)]).loans.total).toBe(0)
  })

  it('no card owing: no next due date', () => {
    expect(stillToPay([vB, vC], []).cards).toEqual({ total: 0, count: 0, nextDue: null, lastDue: null })
  })

  it('spending this cycle is not deducted', () => {
    expect(leftToSpend([wallet({ is_default: true, base_amount: 1000 })], [], [vB, vC], [], [], TODAY).value).toBe(1000)
  })
})

// Monthly split -----------------------------------------------------------

describe('monthSpendSplit', () => {
  it('leaves loan payments out of cash', () => {
    const rows = [tx({ amount: 500 }), tx({ category: 'ผ่อนสินเชื่อ', amount: 6200, metadata: { loan_id: 'l' } })]
    expect(monthSpendSplit(rows, [], 2026, 11, TODAY)).toMatchObject({ cash: 500, total: 500 })
  })

  it('a past month shows no unbilled and counts installments billed on its statement', () => {
    const I = card({ id: 'c', initial_balance: 6000 })
    const rows = [charge('c', 700, at(10, 26))]
    const v = cycle(I, rows, TODAY, [plan({ paid_months: 3, paid_as_of: '2026-11-02' })])
    expect(monthSpendSplit(rows, [v], 2026, 10, TODAY)).toEqual({ cash: 0, billed: 700, installments: 3500, unbilled: 0, total: 4200 })
    expect(monthSpendSplit(rows, [v], 2026, 11, TODAY)).toEqual({ cash: 0, billed: 0, installments: 3500, unbilled: 0, total: 3500 })
  })

  it('a statement of this month not reached yet bills no installments', () => {
    const v = cycle(card({ id: 'c', statement_day: 24 }), [], TODAY, [plan()])
    expect(monthSpendSplit([], [v], 2026, 11, TODAY).installments).toBe(0)
  })

  it('property: total is the sum of the four, and unbilled is the sum of cycleSpend (random data, no overpayment)', () => {
    let seed = 42
    const rand = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31)
    const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1))
    for (let run = 0; run < 200; run++) {
      const today = new Date(2026, 11, int(1, 31), 12)
      const cards = Array.from({ length: int(1, 4) }, (_, i) =>
        card({ id: `r${i}`, statement_day: int(1, 31), due_day: int(1, 28), initial_balance: int(0, 20000) }),
      )
      const rows: Transaction[] = []
      for (let k = int(0, 30); k > 0; k--) {
        const date = at(11, int(1, today.getDate()))
        const amount = int(1, 500000) / 100
        const pick = int(0, cards.length + 1)
        if (pick < cards.length) rows.push(charge(cards[pick].id, amount, date))
        else if (pick === cards.length) rows.push(tx({ amount, tx_date: date }))
        else rows.push(tx({ category: 'ผ่อนสินเชื่อ', amount, tx_date: date, metadata: { loan_id: 'l' } }))
      }
      const vs: CycleView[] = cards.map((c) => cycle(c, rows, today))
      const s = monthSpendSplit(rows, vs, 2026, 11, today)
      expect(s.total).toBeCloseTo(s.cash + s.billed + s.installments + s.unbilled, 2)
      expect(s.unbilled).toBeCloseTo(vs.reduce((n, v) => n + v.cycleSpend, 0), 2)
      const notLoan = rows.filter((t) => !t.metadata.loan_id).reduce((n, t) => n + t.amount, 0)
      expect(s.total).toBeCloseTo(notLoan, 2)
    }
  })
})

describe('plans added after the statement date (JJ-56)', () => {
  // Card: ฿10,000 typed bill on the 3 Dec statement; a ฿1,000/month plan added later.
  const C = card({ initial_balance: 10000 })
  const fresh = (over: Partial<Installment> = {}) =>
    plan({ id: 'n', monthly_amount: 1000, total_amount: 10000, total_months: 10, paid_months: 0, created_at: at(11, 15), ...over })
  const JAN4 = new Date(2027, 0, 4, 12)

  it('a new hand-typed plan is not on the bill already cut, and is on the next one', () => {
    const v = cycle(C, [], TODAY, [fresh()])
    expect(v).toMatchObject({ bill: 10000, billedInstallments: 0, due: 10000 })
    expect(v.breakdown.installments).toBe(0)
    expect(cycle(C, [], JAN4, [fresh()]).billedInstallments).toBe(1000)
  })

  it('one fixture: due, stillToPay, leftToSpend, monthSpendSplit and freeLimit agree', () => {
    const vs = [cycle(C, [], TODAY, [fresh()])]
    expect(stillToPay(vs, []).cards.total).toBe(10000)
    expect(leftToSpend([], [], vs, [], [], TODAY)).toMatchObject({ cards: 10000, value: -10000 })
    expect(monthSpendSplit([], vs, 2026, 11, TODAY).installments).toBe(0)
    // The plan holds its whole remaining amount once, whichever bill it starts on.
    expect(freeLimit(limitPools(vs.map((v) => v.card)).get('c')!, vs).free).toBe(80000 - 10000 - 10000)
    const jan = [cycle(C, [], JAN4, [fresh()])]
    expect(monthSpendSplit([], jan, 2027, 0, JAN4).installments).toBe(1000)
  })

  it.each([
    ['the day before the statement', at(11, 2), 1000],
    ['the statement day itself', at(11, 3), 1000],
    ['the statement day, late evening', new Date(2026, 11, 3, 23, 59).toISOString(), 1000],
    ['the day after the statement', at(11, 4), 0],
  ])('created %s', (_label, created_at, billed) => {
    expect(cycle(C, [], TODAY, [fresh({ created_at })]).billedInstallments).toBe(billed)
  })

  it('a plan from a statement import counts on that statement, though added after it', () => {
    // The import anchors it the day before the statement it was read from (JJ-117).
    expect(cycle(C, [], TODAY, [fresh({ statement_ref: 'fake-ref', paid_as_of: '2026-12-02' })]).billedInstallments).toBe(1000)
  })

  it('a hand-typed plan with periods already paid: the typed count holds the latest bill, the next one moves it on (JJ-117)', () => {
    expect(cycle(C, [], TODAY, [fresh({ paid_months: 3 })])).toMatchObject({ billedInstallments: 0, bill: 10000 })
    const jan = cycle(C, [], JAN4, [fresh({ paid_months: 3 })])
    expect(jan.billedInstallments).toBe(1000)
    expect(jan.card.installments[0].paid).toBe(4)
  })

  it('old rows without created_at or paid_as_of are not billed in the app (migration 0021 sets paid_as_of)', () => {
    expect(cycle(C, [], TODAY, [fresh({ created_at: '' })]).billedInstallments).toBe(0)
  })

  it('a plan whose last period is billed still counts; a finished plan does not', () => {
    expect(cycle(C, [], TODAY, [fresh({ paid_months: 9, paid_as_of: '2026-12-02' })]).billedInstallments).toBe(1000)
    expect(cycle(C, [], TODAY, [fresh({ paid_months: 10, paid_as_of: '2026-12-02' })]).billedInstallments).toBe(0)
  })

  it('statement day not reached yet this month: a plan added this month counts from the next cut', () => {
    const late = card({ initial_balance: 10000, statement_day: 25 })
    const p = fresh({ created_at: at(11, 10) })
    expect(cycle(late, [], TODAY, [p]).billedInstallments).toBe(0)
    expect(cycle(late, [], new Date(2026, 11, 26, 12), [p]).billedInstallments).toBe(1000)
  })

  it('a card with no bill yet: nothing added', () => {
    expect(cycle(card({}), [], TODAY, [fresh()])).toMatchObject({ bill: 0, billedInstallments: 0, due: 0 })
  })
})
