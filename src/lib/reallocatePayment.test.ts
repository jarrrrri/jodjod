// JJ-67: editing a bill payment splits it again. Fake data only. Months are 0-based: 11 = December.
import { describe, expect, it } from 'vitest'
import type { CreditCard, Installment, PayType, Transaction } from '../types/database'
import { cycleView } from './billingCycle'
import { allocatePayment, cardView, lastDate, reallocateBills, reallocatePayment } from './calculators'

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
    // It is a 3,500 credit now, which pays the January bill's period (JJ-66).
    expect(paid(rows, jan(6))).toEqual([6])
    expect(cycle(rows, jan(6))).toMatchObject({ bill: 0, due: 0 })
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

  it('but not of a bill paid in a bank statement, which is split again like a slip (JJ-43)', () => {
    const t = pay([plan()], [], 9500, jan(5))
    const bank = { ...t, metadata: { ...t.metadata, statement: { fp: 'f', line: '0:1', at: '', until: '2027-01-05' } } }
    expect(reallocatePayment(bank, 100, day(28), C, [plan()], [bank])).not.toBeNull()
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

// JJ-74: the other payments of the bills an edited payment leaves and joins are split again.
describe('the other payments of the bill', () => {
  const C3: CreditCard = { ...C, statement_day: 3 }
  const nov = (d: number) => day(d, 10)
  const today = day(12)
  const fresh = plan({ paid_months: 0 })
  let n = 0
  const row = (amount: number, on: Date, payment = allocatePayment(cardView(C3, [fresh], [], [], on), 0, 'full')): Transaction => ({
    ...pay([], [], amount, on), id: `r${++n}`, metadata: { payment },
  })
  /** The payments as if entered one by one in date order, each split when it was made. */
  function enter(list: { amount: number; on: Date }[], insts = [fresh]) {
    const rows: Transaction[] = []
    for (const p of [...list].sort((a, b) => a.on.getTime() - b.on.getTime()))
      rows.push(row(p.amount, p.on, allocatePayment(cardView(C3, insts, [], rows, p.on), p.amount, 'full')))
    return rows
  }
  /** `rows` once `t` is `amount` on `on`, every split `reallocateBills` gives saved. */
  function editAll(rows: Transaction[], t: Transaction, amount: number, on: Date, insts = [fresh]) {
    const splits = reallocateBills(t, amount, on, C3, insts, rows)
    return rows.map((r) => {
      const moved = r.id === t.id ? { ...r, amount, tx_date: on.toISOString() } : r
      const payment = splits.get(r.id)
      return payment ? { ...moved, metadata: { ...moved.metadata, payment } } : moved
    })
  }
  const plan0 = (rows: Transaction[]) => cardView(C3, [fresh], [], rows, today).installments[0]

  describe('the ticket', () => {
    const two = (a: number, b: number) => enter([{ amount: a, on: day(4) }, { amount: b, on: day(5) }])

    it('lowering the 4 Dec payment unticks the period the 5 Dec one ticked with it', () => {
      const rows = two(2000, 2000)
      expect(ticks(rows)).toEqual([[], ['i1']])
      const after = editAll(rows, rows[0], 500, day(4))
      expect(ticks(after)).toEqual([[], []])
      expect(plan0(after)).toMatchObject({ paid: 0, paidThisCycle: false })
    })

    it('the 5 Dec one is split again when it came from a bank statement, not from a card statement', () => {
      const rows = two(2000, 2000)
      const as = (statement: NonNullable<Transaction['metadata']['statement']>) =>
        ticks(editAll([rows[0], { ...rows[1], metadata: { ...rows[1].metadata, statement } }], rows[0], 500, day(4)))
      expect(as({ fp: 'f', line: '0:1', at: '', until: '2026-12-05' })).toEqual([[], []])
      expect(as({ fp: 'f', line: '0:1', at: '', period: '2026-12-03' })).toEqual([[], ['i1']])
    })

    it('moving the 4 Dec payment to 10 Nov leaves 2,000 on 5 Dec, which ticks nothing', () => {
      const rows = two(2000, 2000)
      const after = editAll(rows, rows[0], 2000, nov(10))
      expect(ticks(after)).toEqual([[], []])
      expect(plan0(after).paid).toBe(0)
    })

    it('two payments of 3,500, the 4 Dec one moved to 10 Nov: each bill has one tick', () => {
      const rows = two(3500, 3500)
      expect(ticks(rows)).toEqual([['i1'], []])
      const after = editAll(rows, rows[0], 3500, nov(10))
      expect(ticks(after)).toEqual([['i1'], ['i1']])
      expect(plan0(after)).toMatchObject({ paid: 2, paidThisCycle: true })
    })
  })

  it('a move across the statement day itself (JJ-58): on 3 Dec it pays the December bill', () => {
    const rows = enter([{ amount: 2000, on: day(2) }, { amount: 2000, on: day(5) }])
    expect(ticks(rows)).toEqual([[], []])
    const joined = editAll(rows, rows[0], 2000, day(3))
    expect(ticks(joined)).toEqual([[], ['i1']])
    expect(ticks(editAll(joined, joined[0], 2000, day(2)))).toEqual([[], []])
  })

  it('after any amount or day edit, the ticks are those of the same payments entered one by one', () => {
    // At 9:00, so a payment moved to the day of another one is made before it: no tie in the order.
    const DAYS = [nov(4), nov(20), day(2), day(3), day(4), day(5), day(10)].map((d) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 9))
    const AMOUNTS = [0.01, 500, 1999.99, 2000, 3500, 4000, 7000, 9500.5]
    const start = [{ amount: 2000, on: day(4) }, { amount: 2000, on: day(5) }, { amount: 1500, on: nov(10) }, { amount: 3500, on: day(10) }]
    const key = (rows: Transaction[]) => rows.map((r) => `${r.amount}@${r.tx_date}:${ticks([r])[0].join()}`).sort()
    for (let i = 0; i < start.length; i++)
      for (const on of DAYS)
        for (const amount of AMOUNTS) {
          const rows = enter(start)
          const t = rows.find((r) => r.amount === start[i].amount && r.tx_date === start[i].on.toISOString())!
          const after = editAll(rows, t, amount, on)
          const expected = enter(start.map((p, j) => (j === i ? { amount, on } : p)))
          expect(key(after), `${i} → ${amount} on ${on.toDateString()}`).toEqual(key(expected))
          const totals = (rows: Transaction[]) => {
            const { bill, paid, due, state } = cycle(rows, today, [fresh])
            return { bill, paid, due, state, plan: plan0(rows).paid, owed: cardView(C3, [fresh], [], rows, today).owed }
          }
          expect(totals(after)).toEqual(totals(expected))
        }
  })

  it('no plan is ticked twice in one bill, with several plans', () => {
    const plans = [fresh, plan({ id: 'i2', monthly_amount: 1234.56, paid_months: 0 }), plan({ id: 'i3', monthly_amount: 333.33, paid_months: 0 })]
    const AMOUNTS = [0, 333.33, 1500, 3833.33, 5067.89, 12000]
    const DAYS = [nov(10), day(2), day(3), day(6)]
    const base = enter([{ amount: 3833.33, on: day(4) }, { amount: 5067.89, on: day(6) }, { amount: 1500, on: day(8) }], plans)
    for (const t of base)
      for (const on of DAYS)
        for (const amount of AMOUNTS) {
          const after = editAll(base, t, amount, on, plans)
          const seen = new Set<string>()
          for (const r of after)
            for (const id of ticks([r])[0]) {
              const k = `${lastDate(3, new Date(r.tx_date)).getTime()} ${id}`
              expect(seen, 'ticked twice in one bill').not.toContain(k)
              seen.add(k)
            }
        }
  })

  it('rows that keep their split are not rewritten, and their periods count as ticked', () => {
    const first = row(2000, day(4))
    const month = row(3500, day(5), { pay_type: 'installment', installment_amount: 3500, installments: [{ id: 'i1', periods: 1 }] })
    const stmt = { ...row(1000, day(6)), metadata: { payment: { pay_type: 'full' as const, installment_amount: 0, installments: [] }, statement: { fp: 'f', line: '0:1', at: '', period: '2026-11-03' } } }
    const last = row(5000, day(7))
    const splits = reallocateBills(first, 9000, day(4), C3, [fresh], [first, month, stmt, last])
    expect([...splits.keys()]).toEqual([first.id, last.id])
    expect(splits.get(first.id)!.installments).toEqual([])
    expect(splits.get(last.id)!.installments).toEqual([])
  })

  it('the last period of a plan goes to the older bill when its payment moves to the next one', () => {
    const last = plan({ paid_months: 9 })
    const rows = enter([{ amount: 3500, on: day(4) }, { amount: 3500, on: day(6) }], [last])
    expect(ticks(rows)).toEqual([['i1'], []])
    const after = editAll(rows, rows[0], 3500, jan(5), [last])
    expect(ticks(after)).toEqual([[], ['i1']])
  })

  it('a payment of one plan moved away keeps its split, and the bill it left is split again', () => {
    const month = row(3500, day(4), { pay_type: 'installment', installment_amount: 3500, installments: [{ id: 'i1', periods: 1 }] })
    const s = row(9500, day(6))
    const splits = reallocateBills(month, 3500, nov(10), C3, [fresh], [month, s])
    expect([...splits.keys()]).toEqual([s.id])
    expect(splits.get(s.id)!.installments).toEqual([{ id: 'i1', periods: 1 }])
  })

  it('a title or wallet edit, same amount and day, splits nothing again', () => {
    const rows = enter([{ amount: 2000, on: day(4) }, { amount: 2000, on: day(5) }])
    expect(reallocateBills(rows[0], 2000, new Date(2026, 11, 4, 22), C3, [fresh], rows).size).toBe(0)
  })
})
