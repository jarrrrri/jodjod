// JJ-67: editing a bill payment splits it again. Fake data only. Months are 0-based: 11 = December.
import { describe, expect, it } from 'vitest'
import type { CreditCard, Installment, PayType, Transaction } from '../types/database'
import { cycleView } from './billingCycle'
import { allocatePayment, cardView, reallocatePayment } from './calculators'

const day = (d: number, m = 11, y = 2026) => new Date(y, m, d, 12)
const jan = (d: number) => day(d, 0, 2027)
const C: CreditCard = {
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 6000, interest_rate: 16, statement_day: 5, due_day: 20, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
}
const plan = (over: Partial<Installment> = {}): Installment => ({
  id: 'i1', user_id: 'u', card_id: 'c', item_name: 'Fake Phone', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4, created_at: '', ...over,
})
let seq = 0
function pay(insts: Installment[], rows: Transaction[], amount: number, on: Date, pay_type: PayType = 'full'): Transaction {
  const payment = allocatePayment(cardView(C, insts, [], rows, on), amount, pay_type)
  return {
    id: `p${++seq}`, user_id: 'u', tx_date: on.toISOString(), type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', category_id: null, item_title: 'x', amount,
    payment_method: 'CASH_TRANSFER', card_id: 'c', card_name_snapshot: 'Fake Card', account_id: null, is_edited: false, metadata: { payment }, created_at: '',
  }
}
/** `rows` after `t` is edited, as `editPayment` saves it. */
function edit(rows: Transaction[], t: Transaction, amount: number, on: Date, insts = [plan()]) {
  const payment = reallocatePayment(t, amount, on, C, insts, rows)
  return rows.map((r) => (r.id === t.id ? { ...r, amount, tx_date: on.toISOString(), metadata: { ...r.metadata, ...(payment && { payment }) } } : r))
}
const cycle = (rows: Transaction[], today: Date, insts = [plan()]) => cycleView(cardView(C, insts, [], rows, today), rows, today)
const paid = (rows: Transaction[], today: Date, insts = [plan()]) => cardView(C, insts, [], rows, today).installments.map((i) => i.paid)
const ticks = (rows: Transaction[]) => rows.map((t) => t.metadata.payment!.installments.map((i) => i.id))

describe('moving the day', () => {
  it('the ticket: a payment of the January bill moved before the statement day leaves that bill unpaid', () => {
    const t = pay([plan()], [], 9500, jan(5))
    expect(cycle([t], jan(6))).toMatchObject({ bill: 9500, due: 0, state: 'paid' })
    const rows = edit([t], t, 9500, day(28))
    // It pays the December bill now: 6,000 + that bill's period. January bills the next period only.
    expect(cycle(rows, jan(4))).toMatchObject({ due: 0, state: 'paid' })
    expect(cycle(rows, jan(6))).toMatchObject({ bill: 3500, due: 3500, state: 'unpaid' })
    expect(paid(rows, jan(6))).toEqual([5])
  })

  it('drops the tick when the bill it moves to has that period ticked already', () => {
    const dec = pay([plan()], [], 9500, day(10))
    const t = pay([plan()], [dec], 3500, jan(5))
    expect(paid([dec, t], jan(6))).toEqual([6])
    const rows = edit([dec, t], t, 3500, day(28))
    expect(ticks(rows)).toEqual([['i1'], []])
    expect(paid(rows, jan(6))).toEqual([5])
  })

  it('on the statement day it pays the bill issued that day, the day before the old one (JJ-58)', () => {
    const dec = pay([plan()], [], 9500, day(10))
    const t = pay([plan()], [dec], 3500, jan(8))
    expect(ticks(edit([dec, t], t, 3500, jan(5)))).toEqual([['i1'], ['i1']])
    expect(ticks(edit([dec, t], t, 3500, jan(4)))).toEqual([['i1'], []])
  })
})

describe('changing the amount', () => {
  it('unticks a period it no longer covers, and ticks it once when raised again', () => {
    const t = pay([plan()], [], 9500, jan(5))
    const low = edit([t], t, 3000, jan(5))
    expect(low[0].metadata.payment).toEqual({ pay_type: 'full', installment_amount: 0, installments: [] })
    expect(paid(low, jan(6))).toEqual([4])
    expect(cycle(low, jan(6))).toMatchObject({ due: 6500, state: 'partial' })
    const high = edit(low, low[0], 9500, jan(5))
    expect(high[0].metadata.payment).toEqual(t.metadata.payment)
    expect(cycle(high, jan(6))).toMatchObject({ due: 0, state: 'paid' })
  })

  it('ticks the last period of a plan again, though the payment itself had closed it', () => {
    const last = plan({ paid_months: 9 })
    const t = pay([last], [], 9500, jan(5))
    expect(paid(edit([t], t, 9600, jan(5), [last]), jan(6), [last])).toEqual([10])
  })
})

describe('keeps the split', () => {
  it('when neither the amount nor the day changed', () => {
    const t = pay([plan()], [], 9500, jan(5))
    expect(reallocatePayment(t, 9500, new Date(2027, 0, 5, 20, 30), C, [plan()], [t])).toBeNull()
  })

  it('of a payment of one plan, and of one imported from a statement', () => {
    const t = pay([plan()], [], 9500, jan(5))
    const as = (metadata: Transaction['metadata']) => reallocatePayment({ ...t, metadata }, 100, day(28), C, [plan()], [t])
    const payment = t.metadata.payment!
    expect(as({ payment: { ...payment, pay_type: 'installment' } })).toBeNull()
    expect(as({ payment: { ...payment, pay_type: 'installment_close' } })).toBeNull()
    expect(as({ payment, statement: { fp: 'f', line: '0:1', at: '', period: '2027-01-05' } })).toBeNull()
  })

  it('of a deleted plan while the money covers it, so normal debt does not move', () => {
    const t = pay([plan()], [], 9500, jan(5))
    expect(reallocatePayment(t, 9000, jan(5), C, [], [t])).toEqual({ pay_type: 'full', installment_amount: 3500, installments: [{ id: 'i1', periods: 1 }] })
    expect(reallocatePayment(t, 3000, jan(5), C, [], [t])).toEqual({ pay_type: 'full', installment_amount: 0, installments: [] })
  })

  it('and never ticks a plan added after the payment was recorded', () => {
    const t = { ...pay([], [], 6000, jan(5)), created_at: '2027-01-05T05:00:00Z' }
    const late = plan({ created_at: '2027-01-09T05:00:00Z' })
    expect(reallocatePayment(t, 9500, jan(5), C, [late], [t])?.installments).toEqual([])
  })
})

// JJ-75: a statement import set `paid_months` of the plans it reconciled; an older payment edited
// afterwards must not tick their periods again, nor lose a tick the import counted on.
describe('after a statement import', () => {
  const C3: CreditCard = { ...C, statement_day: 3 }
  const nov = (d: number) => day(d, 10)
  const today = day(12)
  const before = plan({ paid_months: 1 })
  const imported = (period: string): Transaction => ({
    id: `imp${period}`, user_id: 'u', tx_date: nov(20).toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
    payment_method: 'CREDIT_CARD', card_id: 'c', card_name_snapshot: null, account_id: null, is_edited: false, created_at: '',
    metadata: { statement: { fp: 'f', line: '0:1', at: '', period } },
  })
  const pay3 = (insts: Installment[], rows: Transaction[], amount: number, on: Date): Transaction => {
    const payment = allocatePayment(cardView(C3, insts, [], rows, on), amount, 'full')
    return { ...pay([], [], amount, on), metadata: { payment } }
  }
  const edit3 = (rows: Transaction[], t: Transaction, amount: number, on: Date, insts: Installment[]) => {
    const payment = reallocatePayment(t, amount, on, C3, insts, rows)
    return rows.map((r) => (r.id === t.id ? { ...r, amount, tx_date: on.toISOString(), metadata: { ...r.metadata, ...(payment && { payment }) } } : r))
  }
  const paid3 = (rows: Transaction[], insts: Installment[]) => cardView(C3, insts, [], rows, today).installments[0].paid
  /** The 3 Dec statement printed period 3/10: the import moved `paid_months` so the plan shows 2/10. */
  const reconciled = (paid_months: number) => plan({ paid_months, statement_ref: 'fake-key' })
  const dec3 = imported('2026-12-03')

  it('the ticket: an older payment raised after the import ticks nothing', () => {
    const t = pay3([before], [], 1000, nov(10))
    expect(t.metadata.payment!.installments).toEqual([])
    const plans = [reconciled(2)]
    expect(paid3([t, dec3], plans)).toBe(2)
    expect(paid3(edit3([t, dec3], t, 5000, nov(10), plans), plans)).toBe(2)
  })

  it('(a) a payment moved from after the statement to before it and raised ticks nothing', () => {
    const t = pay3([before], [], 1000, day(4))
    const plans = [reconciled(2)]
    expect(paid3(edit3([t, dec3], t, 5000, nov(10), plans), plans)).toBe(2)
  })

  it('a payment that ticked on or after the statement drops its tick when moved before it', () => {
    const plans = [reconciled(2)]
    const t = pay3(plans, [dec3], 5000, day(4))
    expect(paid3([t, dec3], plans)).toBe(3)
    const moved = edit3([t, dec3], t, 5000, nov(10), plans)
    expect(moved[0].metadata.payment).toMatchObject({ installment_amount: 0, installments: [] })
    expect(paid3(moved, plans)).toBe(2)
  })

  it('(b) an older payment that had ticked keeps its tick when lowered or moved within the old bill', () => {
    const t = pay3([before], [], 9500, nov(10))
    expect(t.metadata.payment!.installments).toEqual([{ id: 'i1', periods: 1 }])
    // The tick counts already: the import left paid_months at 1, so the plan shows 2/10.
    const plans = [reconciled(1)]
    const low = edit3([t, dec3], t, 1000, nov(10), plans)
    expect(low[0].metadata.payment).toEqual({ pay_type: 'full', installment_amount: 3500, installments: [{ id: 'i1', periods: 1 }] })
    expect(paid3(low, plans)).toBe(2)
    // The payment went down by 8,500: so does what it paid off.
    const owed = (rows: Transaction[]) => cardView(C3, plans, [], rows, today).owed
    expect(owed(low) - owed([t, dec3])).toBe(8500)
    expect(paid3(edit3([t, dec3], t, 9500, nov(12), plans), plans)).toBe(2)
  })

  it('a payment dated on the statement day or later follows its amount as in JJ-67', () => {
    const plans = [reconciled(2)]
    const t = pay3(plans, [dec3], 1000, day(4))
    const onS = edit3([t, dec3], t, 5000, day(3), plans)
    expect(paid3(onS, plans)).toBe(3)
    expect(paid3(edit3(onS, onS[0], 1000, day(3), plans), plans)).toBe(2)
    expect(paid3(edit3([t, dec3], t, 5000, day(5), plans), plans)).toBe(3)
  })

  it('the latest of two imports counts', () => {
    const t = pay3([before], [], 1000, nov(10))
    const plans = [reconciled(2)]
    expect(paid3(edit3([t, imported('2026-11-03')], t, 5000, nov(10), plans), plans)).toBe(3)
    const both = [t, imported('2026-11-03'), dec3]
    expect(paid3(edit3(both, t, 5000, nov(10), plans), plans)).toBe(2)
  })

  it('a plan without statement_ref, or a card with no imported row, behaves as before', () => {
    const t = pay3([before], [], 1000, nov(10))
    const plain = [plan({ paid_months: 2 })]
    expect(paid3(edit3([t, dec3], t, 5000, nov(10), plain), plain)).toBe(3)
    const plans = [reconciled(2)]
    expect(paid3(edit3([t], t, 5000, nov(10), plans), plans)).toBe(3)
  })
})
