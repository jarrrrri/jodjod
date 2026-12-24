// JJ-67 QA: editing a bill payment in the store re-splits it, saves the split, and takes it back when
// the save fails. The split itself is covered in lib/reallocatePayment.test.ts. All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreditCard, Installment, PayType, Transaction } from '../types/database'

vi.mock('../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../services/transactionService', () => ({ addTransactions: vi.fn(), updateTransaction: vi.fn(), deleteTransaction: vi.fn(), listTransactions: vi.fn(async () => []) }))
vi.mock('../services/accountService', () => ({ listAccounts: vi.fn(async () => []) }))
vi.mock('../services/loanService', () => ({ listLoans: vi.fn(async () => []) }))
vi.mock('../services/categoryService', () => ({ listCategories: vi.fn(async () => []) }))
vi.mock('../services/cardService', () => ({ listCards: vi.fn(async () => []), deleteCard: vi.fn(), sortCards: (c: unknown[]) => c }))
vi.mock('../services/installmentService', () => ({ listInstallments: vi.fn(async () => []) }))
vi.mock('../services/subscriptionService', () => ({ listSubscriptions: vi.fn(async () => []) }))
vi.mock('../services/profileService', () => ({ loadProfile: vi.fn(async () => null), setAiConsent: vi.fn(), setDisplayName: vi.fn(), setPayoffStrategy: vi.fn() }))
vi.stubGlobal('window', globalThis)

const { editPayment, useData } = await import('./data')
const { updateTransaction } = await import('../services/transactionService')
const { allocatePayment, cardView } = await import('../lib/calculators')
const { cycleView } = await import('../lib/billingCycle')

// Statement day 5. The 5 January bill is 6,000 typed + a 3,500 period = 9,500.
const dec = (d: number) => new Date(2026, 11, d, 12)
const jan = (d: number, h = 12) => new Date(2027, 0, d, h)
const CARD: CreditCard = {
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 6000, interest_rate: 16, statement_day: 5, due_day: 20, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
}
const plan = (over: Partial<Installment> = {}): Installment => ({
  id: 'i1', user_id: 'u', card_id: 'c', item_name: 'Fake Phone', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4, created_at: '', ...over,
})
const SLIP = { ref: 'fake:0001' }
function pay(id: string, amount: number, on: Date, others: Transaction[] = [], plans = [plan()], card = CARD, pay_type: PayType = 'full'): Transaction {
  return {
    id, user_id: 'u', tx_date: on.toISOString(), type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', category_id: null, item_title: 'ชำระ', amount,
    payment_method: 'CASH_TRANSFER', card_id: 'c', card_name_snapshot: 'Fake Card', account_id: 'main', is_edited: false, created_at: '',
    metadata: { slip: SLIP, payment: allocatePayment(cardView(card, plans, [], others, on), amount, pay_type) },
  }
}
const TICK = { pay_type: 'full', installment_amount: 3500, installments: [{ id: 'i1', periods: 1 }] }
const NO_TICK = { pay_type: 'full', installment_amount: 0, installments: [] }

let db: Transaction[] = []
let waiting: { apply: () => void; resolve: () => void; reject: (e: Error) => void }[] = []
declare const setImmediate: (done: (value?: unknown) => void) => void
const tick = () => new Promise((r) => setImmediate(r))
/** The oldest save gets its answer. */
async function answer(ok: boolean) {
  await tick()
  const save = waiting.shift()!
  if (ok) {
    save.apply()
    save.resolve()
  } else save.reject(new Error('offline'))
  await tick()
}
/** Every save waiting, and those that follow them, gets its answer: for an edit that saves several rows. */
async function settle(ok = true) {
  await tick()
  while (waiting.length) await answer(ok)
}
function start(transactions: Transaction[], installments = [plan()], cards = [CARD]) {
  db = transactions
  waiting = []
  useData.setState({ user: { id: 'u' } as never, status: 'ready', accounts: [], cards, installments, subscriptions: [], loans: [], categories: [], transactions, profile: null })
}
const rows = () => useData.getState().transactions
const row = (id = 'p') => rows().find((t) => t.id === id)!
const patch = (n = 0) => vi.mocked(updateTransaction).mock.calls[n][1]
type Input = Parameters<typeof editPayment>[1]
/** As the form does it: everything as on screen, but for the change. */
const edit = (change: Partial<Input>, id = 'p') =>
  editPayment(id, { title: row(id).item_title, amount: row(id).amount, date: new Date(row(id).tx_date), ...change })

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(updateTransaction).mockReset().mockImplementation((id, p) =>
    new Promise<never>((resolve, reject) => {
      waiting.push({ apply: () => void (db = db.map((r) => (r.id === id ? { ...r, ...p } : r))), resolve: resolve as () => void, reject })
    }),
  )
})

describe('the new split is shown and saved', () => {
  const decPaid = () => pay('d', 9500, dec(10))
  it.each([
    ['moved to a bill whose period is ticked already', () => [decPaid(), pay('p', 3500, jan(5), [decPaid()])], { date: dec(28) }, TICK, NO_TICK],
    ['lowered below the period', () => [pay('p', 9500, jan(5))], { amount: 3499.99 }, TICK, NO_TICK],
    ['raised to exactly the period', () => [pay('p', 3000, jan(5))], { amount: 3500 }, NO_TICK, TICK],
  ])('%s', async (_, list, change, before, after) => {
    start(list())
    expect(row().metadata.payment).toEqual(before)
    const saved = edit(change)
    expect(row().metadata).toEqual({ slip: SLIP, payment: after })
    await answer(true)
    expect(await saved).toBe(true)
    expect(patch().metadata).toEqual({ slip: SLIP, payment: after })
    expect(rows()).toEqual(db)
  })

  it.each<[string, Partial<Input>]>([
    ['title', { title: 'ชื่อใหม่' }],
    ['wallet', { walletId: 'b' }],
    ['time', { date: jan(5, 23) }],
  ])('an edit of the %s only sends no metadata', async (_, change) => {
    const p = pay('p', 9500, jan(5))
    start([p])
    void edit(change)
    await answer(true)
    expect(patch()).not.toHaveProperty('metadata')
    expect(row().metadata).toEqual(p.metadata)
  })
})

describe('a save that fails', () => {
  it('takes back the split, amount and date together', async () => {
    const p = pay('p', 9500, jan(5))
    start([p])
    const saved = edit({ amount: 3000, date: dec(28) })
    expect(row()).toMatchObject({ amount: 3000, metadata: { payment: NO_TICK } })
    await answer(false)
    expect(await saved).toBe(false)
    expect(row()).toEqual(p)
  })

  const CHANGES: [string, Partial<Input>][] = [['3,000', { amount: 3000 }], ['4,000', { amount: 4000 }], ['28 Dec', { date: dec(28) }], ['3,000 on 28 Dec', { amount: 3000, date: dec(28) }]]
  // Only pairs where the second edit changes something too; the others are below.
  const same = (a: Partial<Input>, b: Partial<Input>) => Object.entries(b).every(([k, v]) => String(a[k as keyof Input]) === String(v))
  const pairs = CHANGES.flatMap(([a, first]) => CHANGES.filter(([, second]) => !same(first, second)).map(([b, second]) => [a, b, first, second] as const))
  it.each(pairs)('two quick edits, %s then %s: the split fits the amount whichever fails', async (_a, _b, first, second) => {
    for (const [ok1, ok2] of [[true, false], [false, true], [false, false]]) {
      start([pay('p', 9500, jan(5))])
      void edit(first)
      void edit(second)
      await answer(ok1)
      await answer(ok2)
      expect(rows()).toEqual(db)
      expect(row().metadata.payment).toEqual(row().amount >= 3500 ? TICK : NO_TICK)
    }
  })

  // The second edit sends the amount and date of the first, so it must send their split as well.
  it.each<[string, Partial<Input>]>([
    ['title', { title: 'ชื่อใหม่' }],
    ['time', { date: jan(5, 23) }],
    ['same amount again', { amount: 3000 }],
  ])('lowered to 3,000 (fails), then an edit of the %s (saved): 3,000 without a tick', async (_, second) => {
    start([pay('p', 9500, jan(5))])
    void edit({ amount: 3000 })
    void edit(second)
    await answer(false)
    await answer(true)
    for (const t of [row(), db[0]]) expect(t).toMatchObject({ amount: 3000, metadata: { slip: SLIP, payment: NO_TICK } })
    expect(rows()).toEqual(db)
  })

  it('moved to a bill ticked already (fails), then renamed (saved): the period is not ticked twice', async () => {
    const d = pay('d', 9500, dec(10))
    start([d, pay('p', 3500, jan(5), [d])])
    void edit({ date: dec(28) })
    void edit({ title: 'ชื่อใหม่' })
    await answer(false)
    await answer(true)
    expect(row()).toMatchObject({ tx_date: dec(28).toISOString(), metadata: { slip: SLIP, payment: NO_TICK } })
    expect(rows()).toEqual(db)
  })

  it('three quick edits, in every mix of saved and failed: the split fits the amount', async () => {
    for (let mix = 0; mix < 8; mix++) {
      start([pay('p', 9500, jan(5))])
      void edit({ amount: 3000 })
      void edit({ title: 'ชื่อใหม่' })
      void edit({ date: jan(5, 23) })
      for (const bit of [1, 2, 4]) await answer(!!(mix & bit))
      expect(rows()).toEqual(db)
      expect(row().metadata, `mix ${mix}`).toEqual({ slip: SLIP, payment: row().amount >= 3500 ? TICK : NO_TICK })
    }
  })

  it('once nothing is waiting, a rename sends no metadata again', async () => {
    start([pay('p', 9500, jan(5))])
    void edit({ amount: 3000 })
    await answer(true)
    void edit({ title: 'ชื่อใหม่' })
    await answer(true)
    expect(patch(1)).not.toHaveProperty('metadata')
    expect(row().metadata.payment).toEqual(NO_TICK)
  })
})

describe('payments that have no split to redo', () => {
  const base = pay('p', 9500, jan(5))
  it.each<[string, Transaction]>([
    ['a transfer', { ...base, type: 'TRANSFER', card_id: null, card_name_snapshot: null, to_account_id: 'b', metadata: {} }],
    ['a loan payment', { ...base, type: 'EXPENSE', card_id: null, card_name_snapshot: null, metadata: { loan_id: 'l' } }],
    ['a payment of a deleted card', { ...base, card_id: null }],
    ['a payment whose card is not loaded', { ...base, card_id: 'missing' }],
    ['a payment without a recorded split', { ...base, metadata: {} }],
  ])('%s: saved without metadata', async (_, t) => {
    start([t])
    const saved = edit({ amount: 100.5, date: dec(28) })
    await answer(true)
    expect(await saved).toBe(true)
    expect(patch()).not.toHaveProperty('metadata')
    expect(row()).toEqual({ ...t, amount: 100.5, tx_date: dec(28).toISOString(), is_edited: true })
  })

  it('a payment that is gone: nothing is saved', async () => {
    start([])
    expect(await editPayment('p', { title: 'x', amount: 1, date: jan(5) })).toBe(false)
    expect(updateTransaction).not.toHaveBeenCalled()
  })
})

describe('several plans and payments, with satang', () => {
  const card = { ...CARD, initial_balance: 1000.1 }
  const plans = [plan({ monthly_amount: 1234.56 }), plan({ id: 'i2', monthly_amount: 789.45 }), plan({ id: 'i3', monthly_amount: 333.33, paid_months: 0 })]
  const DAYS = [dec(6), dec(28), jan(4), jan(5), jan(20)]
  const AMOUNTS = [0.01, 333.33, 789.45, 1234.56, 2024.01, 2357.34, 3357.44, 5000.05]
  const cycleOf = (t: Transaction) => (new Date(t.tx_date) < jan(5, 0) ? 'dec' : 'jan')
  const monthly = new Map(plans.map((p) => [p.id, p.monthly_amount]))

  function check() {
    const seen = new Set<string>()
    for (const t of rows()) {
      const split = t.metadata.payment!
      expect(split.installment_amount).toBeCloseTo(split.installments.reduce((sum, i) => sum + monthly.get(i.id)! * i.periods, 0), 6)
      for (const i of split.installments) {
        const key = `${cycleOf(t)} ${i.id}`
        expect(i.periods).toBe(1)
        expect(seen, 'ticked twice in one cycle').not.toContain(key)
        seen.add(key)
      }
    }
    const today = jan(25)
    const cycle = cycleView(cardView(card, plans, [], rows(), today), rows(), today)
    const inJan = rows().filter((t) => cycleOf(t) === 'jan').reduce((sum, t) => sum + t.amount, 0)
    expect(cycle.paid).toBeCloseTo(inJan, 6)
    expect(cycle.due).toBeCloseTo(Math.max(0, cycle.bill - inJan), 6)
  }

  it('one edit at a time, to every day and amount', async () => {
    const a = pay('a', 3357.44, dec(10), [], plans, card)
    const b = pay('b', 1234.56, jan(5), [a], plans, card)
    const c = pay('c', 1122.78, jan(8), [a, b], plans, card)
    for (const id of ['a', 'b', 'c'])
      for (const date of DAYS)
        for (const amount of AMOUNTS) {
          start([a, b, c], plans, [card])
          void edit({ date, amount }, id)
          await settle()
          check()
        }
  })

  it('a long run of edits, one after the other', async () => {
    const a = pay('a', 3357.44, dec(10), [], plans, card)
    const b = pay('b', 1234.56, jan(5), [a], plans, card)
    start([a, b, pay('c', 1122.78, jan(8), [a, b], plans, card)], plans, [card])
    let seed = 7
    const next = (n: number) => (seed = (seed * 1103515245 + 12345) % 2147483648) % 65536 % n
    for (let n = 0; n < 300; n++) {
      void edit({ date: DAYS[next(DAYS.length)], amount: AMOUNTS[next(AMOUNTS.length)] }, 'abc'[next(3)])
      await settle()
      check()
    }
  })

  it('lowering one of two payments leaves the other plan ticked by the other payment', async () => {
    const two = [plan({ monthly_amount: 1234.56 }), plan({ id: 'i2', monthly_amount: 789.45 })]
    const a = pay('a', 1234.56, jan(5), [], two, card)
    const b = pay('b', 1789.55, jan(8), [a], two, card)
    start([a, b], two, [card])
    const view = () => cycleView(cardView(card, two, [], rows(), jan(10)), rows(), jan(10))
    expect(view()).toMatchObject({ bill: 3024.11, paid: 3024.11, due: 0, state: 'paid' })
    void edit({ amount: 200 }, 'a')
    await settle()
    expect(row('a').metadata.payment!.installments).toEqual([])
    expect(row('b').metadata.payment!.installments).toEqual([{ id: 'i2', periods: 1 }])
    expect(view()).toMatchObject({ bill: 3024.11, paid: 1989.55, due: 1034.56, state: 'partial' })
  })
})

// JJ-74: the other payments of the bill are split again and saved with the edited one, or not at all.
describe('the other payments of the bill', () => {
  // 2,000 on 6 Jan, then 2,000 on 7 Jan: the second ticks the January period (4,000 >= 3,500).
  const two = () => {
    const a = pay('a', 2000, jan(6))
    return [a, pay('b', 2000, jan(7), [a])]
  }
  const view = () => cardView(CARD, [plan()], [], rows(), jan(10)).installments[0]

  it('lowering the first unticks the period the second ticked with it, and both are saved', async () => {
    start(two())
    expect(row('b').metadata.payment).toEqual(TICK)
    void edit({ amount: 500 }, 'a')
    expect(row('b').metadata.payment).toEqual(NO_TICK)
    await settle()
    expect(vi.mocked(updateTransaction).mock.calls.map((c) => c[0])).toEqual(['a', 'b'])
    expect(patch(1)).toEqual({ metadata: { slip: SLIP, payment: NO_TICK } })
    expect(db.map((t) => t.metadata.payment)).toEqual([NO_TICK, NO_TICK])
    expect(view()).toMatchObject({ paid: 4, paidThisCycle: false })
  })

  it('a title or wallet edit saves the edited row only', async () => {
    start(two())
    void editPayment('a', { title: 'ชื่อใหม่', amount: 2000, date: jan(6), walletId: 'other' })
    await settle()
    expect(vi.mocked(updateTransaction).mock.calls.map((c) => c[0])).toEqual(['a'])
  })

  it('a row whose split stays the same is not saved', async () => {
    start(two())
    void edit({ amount: 2500 }, 'a')
    await settle()
    expect(vi.mocked(updateTransaction).mock.calls.map((c) => c[0])).toEqual(['a'])
    expect(row('b').metadata.payment).toEqual(TICK)
  })

  it('the first save fails: nothing else is sent, both rows are back on screen', async () => {
    const list = two()
    start(list)
    const saved = edit({ amount: 500 }, 'a')
    await answer(false)
    expect(await saved).toBe(false)
    expect(vi.mocked(updateTransaction).mock.calls.map((c) => c[0])).toEqual(['a'])
    expect(rows()).toEqual(list)
  })

  it('a later save fails: the rows saved already are put back, in the database and on screen', async () => {
    const list = two()
    start(list)
    const saved = edit({ amount: 500 }, 'a')
    await answer(true)
    await answer(false)
    await settle()
    expect(await saved).toBe(false)
    expect(vi.mocked(updateTransaction).mock.calls.map((c) => c[0])).toEqual(['a', 'b', 'a'])
    expect(db).toEqual(list)
    expect(rows()).toEqual(list)
  })
})
