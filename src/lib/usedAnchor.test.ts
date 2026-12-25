// JJ-151: "used" (the limit side) stored apart from the latest bill. Fake data only. Months are 0-based: 11 = December.
import { describe, expect, it } from 'vitest'
import type { CreditCard, Installment, Transaction } from '../types/database'
import { cycleView, freeLimit } from './billingCycle'
import { limitBar } from './cycleText'
import { afterUsedAnchor, cardView, debtParts, limitPools, payoffOrder } from './calculators'

// Cuts on the 10th, due on the 28th; today 20 Dec, so the latest bill is 10 Dec.
const today = new Date(2026, 11, 20, 12)
const local = (m: number, d: number, h = 12, min = 0) => new Date(2026, m, d, h, min).toISOString()
const card = (over: Partial<CreditCard> = {}): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000', credit_limit: 50000,
  initial_balance: 5000, interest_rate: 16, statement_day: 10, due_day: 28, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: local(11, 15), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CREDIT_CARD', card_id: 'c', card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: local(11, 15), ...over,
})
const pay = (amount: number, date: string, created = date) =>
  tx({ type: 'CARD_BILL_PAYMENT', amount, tx_date: date, created_at: created, payment_method: 'CASH_TRANSFER', metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } } })
const plan = (over: Partial<Installment> = {}): Installment => ({
  id: 'i1', user_id: 'u', card_id: 'c', item_name: 'Fake TV', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 3, created_at: '', ...over,
})
const cycle = (c: CreditCard, insts: Installment[], rows: Transaction[], d = today) => cycleView(cardView(c, insts, [], rows, d), rows, d)
// "Used" typed at 10:00 on 15 Dec: 8,000 of normal spending.
const anchored = (over: Partial<CreditCard> = {}) => card({ used_anchor: 8000, used_anchor_at: local(11, 15, 10), ...over })

describe('afterUsedAnchor', () => {
  const at = new Date(2026, 11, 15, 10)
  it('a later day counts; an earlier day does not, whenever it was logged', () => {
    expect(afterUsedAnchor({ tx_date: local(11, 16), created_at: local(11, 14) }, at)).toBe(true)
    expect(afterUsedAnchor({ tx_date: local(11, 14), created_at: local(11, 19) }, at)).toBe(false)
  })
  it('same day: only a row saved after "used" was typed counts (same-day trap)', () => {
    expect(afterUsedAnchor({ tx_date: local(11, 15, 8), created_at: local(11, 15, 10, 1) }, at)).toBe(true)
    expect(afterUsedAnchor({ tx_date: local(11, 15, 9), created_at: local(11, 15, 9) }, at)).toBe(false)
  })
})

describe('card without a typed used (legacy)', () => {
  it('limitUsed is the old formula; no conflict; not anchored', () => {
    const P = plan({ paid_as_of: '2026-11-01' })
    const rows = [tx({ amount: 700, tx_date: local(11, 12) }), pay(2000, local(11, 18))]
    const v = cycle(card(), [P], rows)
    expect(v.card.usedAnchored).toBe(false)
    expect(v.card.usedNormal).toBe(v.card.normalSigned)
    expect(v.limitUsed).toBe(Math.max(0, v.card.normalSigned) + v.card.instRemain)
    expect(v.usedConflict).toBe(false)
  })

  it('an anchor without its time is ignored', () => {
    expect(cycle(card({ used_anchor: 1 }), [], []).limitUsed).toBe(cycle(card(), [], []).limitUsed)
  })
})

describe('card with a typed used', () => {
  it('only rows after the anchor move it, payments by their normal part', () => {
    const rows = [
      tx({ amount: 300, tx_date: local(11, 14), created_at: local(11, 19) }), // dated before: in the bank figure
      tx({ amount: 400, tx_date: local(11, 15, 9), created_at: local(11, 15, 9) }), // same day, before the save
      tx({ amount: 500, tx_date: local(11, 15, 9), created_at: local(11, 15, 11) }), // same day, after the save
      tx({ amount: 600, tx_date: local(11, 17), created_at: local(11, 17) }),
      pay(1000, local(11, 18)),
      pay(9000, local(11, 15, 8), local(11, 15, 9)), // logged before the save
      tx({ amount: 999, card_id: 'other', tx_date: local(11, 17) }),
    ]
    const v = cycle(anchored(), [], rows)
    expect(v.card.usedAnchored).toBe(true)
    expect(v.card.usedNormal).toBe(8000 + 500 + 600 - 1000)
    expect(v.limitUsed).toBe(8100)
  })

  it('a spend logged after the save on the same day moves limitUsed', () => {
    const c = anchored()
    const before = cycle(c, [], []).limitUsed
    const after = cycle(c, [], [tx({ amount: 250, tx_date: local(11, 15, 18), created_at: local(11, 15, 18) })]).limitUsed
    expect(after - before).toBe(250)
  })

  it('a new bill (initial_balance) moves the bill but not limitUsed', () => {
    const rows = [tx({ amount: 600, tx_date: local(11, 17), created_at: local(11, 17) })]
    const a = cycle(anchored(), [], rows)
    const b = cycle(anchored({ initial_balance: 6500 }), [], rows)
    expect(b.bill - a.bill).toBe(1500)
    expect(b.due - a.due).toBe(1500)
    expect(b.limitUsed).toBe(a.limitUsed)
    // The legacy card still moves one for one, as before.
    expect(cycle(card({ initial_balance: 6500 }), [], rows).limitUsed - cycle(card(), [], rows).limitUsed).toBe(1500)
  })

  it('installment hold: instRemain unchanged and counted once', () => {
    const P = plan({ paid_as_of: '2026-11-01' })
    const legacy = cycle(card(), [P], [])
    const v = cycle(anchored(), [P], [])
    expect(v.card.instRemain).toBe(legacy.card.instRemain)
    expect(v.limitUsed).toBe(8000 + v.card.instRemain)
  })

  it('a period billed after the anchor moves from the hold into normal spending: limitUsed stays', () => {
    // Anchor 5 Dec; the plan bills a period on 10 Dec.
    const P = plan({ paid_as_of: '2026-11-01' })
    const c = anchored({ used_anchor_at: local(11, 5, 10) })
    const beforeCut = cycle(c, [P], [], new Date(2026, 11, 9, 12))
    const afterCut = cycle(c, [P], [], today)
    expect(afterCut.card.instRemain).toBe(beforeCut.card.instRemain - 1000)
    expect(afterCut.card.usedNormal).toBe(beforeCut.card.usedNormal + 1000)
    expect(afterCut.limitUsed).toBe(beforeCut.limitUsed)
  })

  it('breakdown: unpaid bill + spending after the statement + installment hold = limitUsed', () => {
    const P = plan({ paid_as_of: '2026-12-15' })
    const v = cycle(anchored({ used_anchor: 9000 }), [P], [])
    expect(v.due).toBe(5000)
    expect(v.limitParts).toEqual({ bill: 5000, spending: 4000, installments: v.card.instRemain })
    expect(v.limitParts.bill + v.limitParts.spending + v.limitParts.installments).toBe(v.limitUsed)
    expect(v.usedConflict).toBe(false)
  })

  it('used less than the unpaid bill + installments left: conflict, spending 0', () => {
    const v = cycle(anchored({ used_anchor: 1000 }), [], [])
    expect(v.due).toBe(5000)
    expect(v.usedConflict).toBe(true)
    expect(v.limitParts.spending).toBe(0)
    expect(v.limitUsed).toBe(1000)
  })

  it('used under the installments left (negative normal part) is a conflict, limitUsed the hold only', () => {
    const P = plan({ paid_as_of: '2026-12-15' })
    const v = cycle(anchored({ used_anchor: -500, initial_balance: 0 }), [P], [])
    expect(v.usedConflict).toBe(true)
    expect(v.limitUsed).toBe(v.card.instRemain)
  })

  it('used exactly the unpaid bill: no conflict', () => {
    expect(cycle(anchored({ used_anchor: 5000 }), [], []).usedConflict).toBe(false)
  })
})

describe('debt side does not follow used', () => {
  it('editing used leaves normalSigned, debt totals and the payoff order identical', () => {
    const P = plan({ paid_as_of: '2026-11-01' })
    const rows = [tx({ amount: 700, tx_date: local(11, 17) })]
    const a = cardView(card(), [P], [], rows, today)
    const b = cardView(anchored({ used_anchor: 20000 }), [P], [], rows, today)
    expect(b.normalSigned).toBe(a.normalSigned)
    expect(b.owed).toBe(a.owed)
    expect(b.remaining).toBe(a.remaining)
    expect(b.minimumDue).toBe(a.minimumDue)
    expect(debtParts([b], [])).toEqual(debtParts([a], []))
    const order = (c: typeof a) => payoffOrder([c], [], 'AVALANCHE').map((i) => [i.id, i.balance])
    expect(order(b)).toEqual(order(a))
  })
})

describe('shared limit pool', () => {
  it('a pool of an anchored and a legacy card sums each card\'s limitUsed', () => {
    const A = anchored({ id: 'a', limit_group: 'g' })
    const B = card({ id: 'b', limit_group: 'g', initial_balance: 3000 })
    const rows = [tx({ card_id: 'a', amount: 400, tx_date: local(11, 17) }), tx({ card_id: 'b', amount: 200, tx_date: local(11, 17) })]
    const views = [A, B].map((c) => cardView(c, [], [], rows, today))
    const cycles = views.map((v) => cycleView(v, rows, today))
    expect(cycles.map((v) => v.limitUsed)).toEqual([8400, 3200])
    const [pool] = [...limitPools(views).values()]
    expect(freeLimit(pool, cycles)).toEqual({ limit: 50000, used: 11600, free: 38400 })
  })
})

describe('limit bar', () => {
  it('an anchored card\'s bar and row use the typed used, so they agree with วงเงินว่าง', () => {
    const v = cycle(anchored({ used_anchor: 20000, initial_balance: 10000 }), [], [])
    const b = limitBar(v.card, undefined, [v])
    expect(b.normal).toBe(20000)
    expect(b.free).toBe(30000)
    expect(b.limit - b.normal - b.installments).toBe(b.free)
  })
})
