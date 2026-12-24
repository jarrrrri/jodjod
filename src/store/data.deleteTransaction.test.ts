// JJ-77: deleting a bill payment splits the other payments of its bill again, in one change that is
// taken back whole when any save fails. All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreditCard, Installment, PayType, Transaction } from '../types/database'

vi.mock('../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../services/transactionService', () => ({ addTransactions: vi.fn(), updateTransaction: vi.fn(), deleteTransaction: vi.fn(), deleteTransactions: vi.fn(), listTransactions: vi.fn(async () => []) }))
vi.mock('../services/accountService', () => ({ listAccounts: vi.fn(async () => []) }))
vi.mock('../services/loanService', () => ({ listLoans: vi.fn(async () => []) }))
vi.mock('../services/categoryService', () => ({ listCategories: vi.fn(async () => []) }))
vi.mock('../services/cardService', () => ({ listCards: vi.fn(async () => []), deleteCard: vi.fn(), sortCards: (c: unknown[]) => c }))
vi.mock('../services/installmentService', () => ({ listInstallments: vi.fn(async () => []) }))
vi.mock('../services/subscriptionService', () => ({ listSubscriptions: vi.fn(async () => []) }))
vi.mock('../services/profileService', () => ({ loadProfile: vi.fn(async () => null), setAiConsent: vi.fn(), setDisplayName: vi.fn(), setPayoffStrategy: vi.fn() }))
vi.stubGlobal('window', globalThis)

const { deleteTransaction, deleteTransactions, useData } = await import('./data')
const service = await import('../services/transactionService')
const { allocatePayment, cardView } = await import('../lib/calculators')

// Statement day 5. The 5 January bill is 6,000 typed + a 3,500 period = 9,500.
const jan = (d: number, h = 12) => new Date(2027, 0, d, h)
const CARD: CreditCard = {
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 6000, interest_rate: 16, statement_day: 5, due_day: 20, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
}
const PLAN: Installment = {
  id: 'i1', user_id: 'u', card_id: 'c', item_name: 'Fake Phone', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4, created_at: '',
}
/** A payment split as the app splits it when it is entered after `others`. */
function pay(id: string, amount: number, on: Date, others: Transaction[] = [], pay_type: PayType = 'full', created_at = ''): Transaction {
  return {
    id, user_id: 'u', tx_date: on.toISOString(), type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', category_id: null, item_title: 'ชำระ', amount,
    payment_method: 'CASH_TRANSFER', card_id: 'c', card_name_snapshot: 'Fake Card', account_id: 'main', is_edited: false, created_at,
    metadata: { payment: pay_type === 'installment' ? { pay_type, installment_amount: amount, installments: [{ id: 'i1', periods: 1 }] } : allocatePayment(cardView(CARD, [PLAN], [], others, on), amount, pay_type) },
  }
}
const TICK = { pay_type: 'full', installment_amount: 3500, installments: [{ id: 'i1', periods: 1 }] }
const NO_TICK = { pay_type: 'full', installment_amount: 0, installments: [] }

let db: Transaction[] = []
let waiting: { apply: () => void; resolve: () => void; reject: (e: Error) => void }[] = []
declare const setImmediate: (done: (value?: unknown) => void) => void
const tick = () => new Promise((r) => setImmediate(r))
/** Every save waiting, and those that follow them, gets its answer; `fail` picks the ones that fail, counted from 0. */
async function settle(fail: (n: number) => boolean = () => false) {
  await tick()
  for (let n = 0; waiting.length; n++) {
    const save = waiting.shift()!
    if (fail(n)) save.reject(new Error('offline'))
    else {
      save.apply()
      save.resolve()
    }
    await tick()
  }
}
function start(transactions: Transaction[]) {
  db = transactions
  waiting = []
  useData.setState({ user: { id: 'u' } as never, status: 'ready', accounts: [], cards: [CARD], installments: [PLAN], subscriptions: [], loans: [], categories: [], transactions, profile: null })
}
const rows = () => useData.getState().transactions
const row = (id: string) => rows().find((t) => t.id === id)
const stored = (id: string) => db.find((t) => t.id === id)
const updates = () => vi.mocked(service.updateTransaction).mock.calls
const deletes = () => vi.mocked(service.deleteTransaction).mock.calls

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const wait = (apply: () => void) =>
    new Promise<never>((resolve, reject) => {
      waiting.push({ apply, resolve: resolve as () => void, reject })
    })
  vi.mocked(service.updateTransaction).mockReset().mockImplementation((id, p) => wait(() => void (db = db.map((r) => (r.id === id ? { ...r, ...p } : r)))))
  vi.mocked(service.deleteTransaction).mockReset().mockImplementation((id) => wait(() => void (db = db.filter((r) => r.id !== id))))
  vi.mocked(service.deleteTransactions).mockReset().mockImplementation((ids) => wait(() => void (db = db.filter((r) => !ids.includes(r.id)))))
})

/** 2,000 on 6 Jan, then 2,000 on 7 Jan: the second ticks the period (repro of the ticket). */
const two = () => {
  const a = pay('a', 2000, jan(6))
  return [a, pay('b', 2000, jan(7), [a])]
}

describe('the other payments of the bill are split again', () => {
  it('the repro is as the ticket says', () => {
    const [a, b] = two()
    expect(a.metadata.payment).toEqual(NO_TICK)
    expect(b.metadata.payment).toEqual(TICK)
  })

  it('deleting the first of two unticks the period the second ticked, on screen and in the database', async () => {
    start(two())
    const done = deleteTransaction('a')
    expect(row('a')).toBeUndefined()
    expect(row('b')!.metadata.payment).toEqual(NO_TICK)
    await settle()
    expect(await done).toBe(true)
    expect(stored('a')).toBeUndefined()
    expect(stored('b')!.metadata.payment).toEqual(NO_TICK)
    expect(updates().map((c) => c[0])).toEqual(['b'])
    expect(deletes().map((c) => c[0])).toEqual(['a'])
  })

  it('deleting the last of two writes no other row', async () => {
    start(two())
    const done = deleteTransaction('b')
    await settle()
    expect(await done).toBe(true)
    expect(updates()).toEqual([])
    expect(row('a')!.metadata.payment).toEqual(NO_TICK)
    expect(stored('b')).toBeUndefined()
  })

  it('the ticks left are those of the remaining payments entered one by one', async () => {
    const [a, b] = two()
    const c = pay('c', 4000, jan(8), [a, b])
    expect(c.metadata.payment).toEqual(NO_TICK)
    start([a, b, c])
    const done = deleteTransaction('b')
    await settle()
    expect(await done).toBe(true)
    expect(row('a')!.metadata.payment).toEqual(pay('a', 2000, jan(6)).metadata.payment)
    expect(row('c')!.metadata.payment).toEqual(pay('c', 4000, jan(8), [a]).metadata.payment)
    expect(row('c')!.metadata.payment).toEqual(TICK)
    expect(updates().map((u) => u[0])).toEqual(['c'])
  })

  it('same day: the one entered first goes first (created_at)', async () => {
    const a = pay('a', 2000, jan(6), [], 'full', '2027-01-06T01:00:00Z')
    const b = pay('b', 2000, jan(6), [a], 'full', '2027-01-06T02:00:00Z')
    const c = pay('c', 2000, jan(6), [a, b], 'full', '2027-01-06T03:00:00Z')
    expect(b.metadata.payment).toEqual(TICK)
    start([c, b, a])
    void deleteTransaction('a')
    expect(row('b')!.metadata.payment).toEqual(NO_TICK)
    expect(row('c')!.metadata.payment).toEqual(TICK)
    await settle()
  })

  it('across the statement day (JJ-58): a payment of the other bill is not touched', async () => {
    const early = pay('early', 2000, jan(4)) // pays the 5 December bill
    const a = pay('a', 2000, jan(5)) // on the statement day: pays the 5 January bill
    const b = pay('b', 2000, jan(6), [early, a])
    expect(b.metadata.payment).toEqual(TICK)
    start([early, a, b])
    void deleteTransaction('early')
    expect(row('b')!.metadata.payment).toEqual(TICK)
    await settle()
    expect(updates()).toEqual([])
    start([early, a, b])
    vi.mocked(service.updateTransaction).mockClear()
    void deleteTransaction('a')
    expect(row('b')!.metadata.payment).toEqual(NO_TICK)
    await settle()
    expect(updates().map((u) => u[0])).toEqual(['b'])
  })
})

describe('rows that keep their split, and rows that are not payments', () => {
  it('deleting "ผ่อนเดือนนี้แล้ว" (the cycle undo) lets a later full payment tick the period', async () => {
    const inst = pay('inst', 3500, jan(6), [], 'installment')
    const p = pay('p', 6000, jan(7), [inst])
    expect(p.metadata.payment).toEqual(NO_TICK)
    start([inst, p])
    const done = deleteTransaction('inst')
    expect(row('p')!.metadata.payment).toEqual(TICK)
    await settle()
    expect(await done).toBe(true)
    expect(stored('p')!.metadata.payment).toEqual(TICK)
  })

  it('a row that keeps its split is not rewritten', async () => {
    const [a, b] = two()
    const inst = pay('inst', 3500, jan(8), [a, b], 'installment')
    start([a, b, inst])
    void deleteTransaction('a')
    expect(row('inst')).toEqual(inst)
    await settle()
    expect(updates().map((u) => u[0])).toEqual(['b'])
  })

  it('deleting a non-payment writes no other row', async () => {
    const expense: Transaction = { ...two()[0], id: 'x', type: 'EXPENSE', category: 'อาหาร', payment_method: 'CREDIT_CARD', metadata: {} }
    start([...two(), expense])
    const done = deleteTransaction('x')
    await settle()
    expect(await done).toBe(true)
    expect(updates()).toEqual([])
    expect(deletes().map((d) => d[0])).toEqual(['x'])
  })

  it('a row that is gone: nothing is sent', async () => {
    start(two())
    expect(await deleteTransaction('nope')).toBe(false)
    expect(updates()).toEqual([])
    expect(deletes()).toEqual([])
  })
})

describe('a save that fails puts every row back as it was', () => {
  it('the re-split save fails: the row is not deleted, both rows are back on screen', async () => {
    const list = two()
    start(list)
    const done = deleteTransaction('a')
    await settle(() => true)
    expect(await done).toBe(false)
    expect(deletes()).toEqual([])
    expect(rows().find((t) => t.id === 'a')).toEqual(list[0])
    expect(rows().find((t) => t.id === 'b')).toEqual(list[1])
    expect(db).toEqual(list)
  })

  it('the delete fails after the re-split was saved: the re-split row is put back in the database too', async () => {
    const list = two()
    start(list)
    const done = deleteTransaction('a')
    await settle((n) => n === 1)
    expect(await done).toBe(false)
    expect([...rows()].sort((x, y) => x.id.localeCompare(y.id))).toEqual(list)
    expect(stored('a')).toEqual(list[0])
    expect(stored('b')!.metadata.payment).toEqual(TICK)
    expect(stored('b')!.is_edited).toBe(false)
  })
})

describe('JJ-100: several rows deleted together, all or none', () => {
  const expense = (id: string): Transaction => ({ ...two()[0], id, type: 'EXPENSE', category: 'อาหาร', payment_method: 'CREDIT_CARD', metadata: {} })
  const batches = () => vi.mocked(service.deleteTransactions).mock.calls
  const sorted = () => [...rows()].sort((p, q) => p.id.localeCompare(q.id))

  it('deletes exactly the ticked rows in one request', async () => {
    start([...two(), expense('x'), expense('y')])
    const done = deleteTransactions(['x', 'y'])
    expect(rows().map((t) => t.id)).toEqual(['a', 'b'])
    await settle()
    expect(await done).toBe(true)
    expect(batches()).toEqual([[['x', 'y']]])
    expect(deletes()).toEqual([])
    expect(updates()).toEqual([])
    expect(db.map((t) => t.id)).toEqual(['a', 'b'])
  })

  it('a bill payment among them: the payments left are split again in the same change', async () => {
    start([...two(), expense('x')])
    const done = deleteTransactions(['a', 'x'])
    expect(row('b')!.metadata.payment).toEqual(NO_TICK)
    await settle()
    expect(await done).toBe(true)
    expect(updates().map((u) => u[0])).toEqual(['b'])
    expect(batches()).toEqual([[['a', 'x']]])
    expect(stored('b')!.metadata.payment).toEqual(NO_TICK)
  })

  it('payments on two bills: the ones left get the ticks of being entered one by one', async () => {
    const feb = (d: number) => new Date(2027, 1, d, 12)
    const [a, b] = two()
    const c = pay('c', 2000, feb(6), [a, b])
    const d = pay('d', 5000, feb(7), [a, b, c])
    start([a, b, c, d])
    const done = deleteTransactions(['a', 'c'])
    const b2 = { ...b, metadata: { payment: pay('b', 2000, jan(7)).metadata.payment } }
    expect(row('b')!.metadata.payment).toEqual(b2.metadata.payment)
    expect(row('d')!.metadata.payment).toEqual(pay('d', 5000, feb(7), [b2]).metadata.payment)
    await settle()
    expect(await done).toBe(true)
    expect(batches()).toEqual([[['a', 'c']]])
    expect(stored('d')!.metadata.payment).toEqual(row('d')!.metadata.payment)
  })

  it('every payment of the bill deleted: no row is rewritten', async () => {
    start(two())
    const done = deleteTransactions(['a', 'b'])
    await settle()
    expect(await done).toBe(true)
    expect(updates()).toEqual([])
    expect(db).toEqual([])
  })

  it('the delete fails: every row comes back on screen and the re-split is taken back in the database', async () => {
    const list = [...two(), expense('x')]
    start(list)
    const done = deleteTransactions(['a', 'x'])
    await settle((n) => n === 1)
    expect(await done).toBe(false)
    expect(sorted()).toEqual(list)
    expect(stored('a')).toEqual(list[0])
    expect(stored('x')).toEqual(list[2])
    expect(stored('b')!.metadata.payment).toEqual(TICK)
  })

  it('the re-split save fails: nothing is deleted', async () => {
    const list = [...two(), expense('x')]
    start(list)
    const done = deleteTransactions(['a', 'x'])
    await settle(() => true)
    expect(await done).toBe(false)
    expect(batches()).toEqual([])
    expect(db).toEqual(list)
    expect(sorted()).toEqual(list)
  })

  it('unknown and repeated ids are dropped; one row left goes as a single delete', async () => {
    start([...two(), expense('x')])
    expect(await deleteTransactions(['nope'])).toBe(false)
    const done = deleteTransactions(['x', 'x', 'nope'])
    await settle()
    expect(await done).toBe(true)
    expect(batches()).toEqual([])
    expect(deletes().map((d) => d[0])).toEqual(['x'])
  })
})
