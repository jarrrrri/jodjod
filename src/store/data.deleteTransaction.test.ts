// Deleting rows in the store (JJ-117: no re-split). Deleting a bill payment writes no other row and
// never moves plan periods; a failed delete puts the rows back. All data is made up.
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
const { cardView } = await import('../lib/calculators')

// Statement day 5. The 5 January bill is 6,000 typed + a 3,500 period = 9,500.
const jan = (d: number, h = 12) => new Date(2027, 0, d, h)
const CARD: CreditCard = {
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 6000, interest_rate: 16, statement_day: 5, due_day: 20, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
}
const PLAN: Installment = {
  id: 'i1', user_id: 'u', card_id: 'c', item_name: 'Fake Phone', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4, created_at: '',
}
/** A bill payment; `payment`: its stored split (old rows have one, new rows none). */
function pay(id: string, amount: number, on: Date, payment: Record<string, unknown> = NO_TICK, pay_type: PayType = 'full'): Transaction {
  return {
    id, user_id: 'u', tx_date: on.toISOString(), type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', category_id: null, item_title: 'ชำระ', amount,
    payment_method: 'CASH_TRANSFER', card_id: 'c', card_name_snapshot: 'Fake Card', account_id: 'main', is_edited: false, created_at: '',
    metadata: { payment: { ...payment, pay_type } as never },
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

/** 2,000 on 6 Jan (no split), then an old row of 2,000 on 7 Jan that ticked the period. */
const two = () => [pay('a', 2000, jan(6)), pay('b', 2000, jan(7), TICK)]
const expense = (id: string): Transaction => ({ ...two()[0], id, type: 'EXPENSE', category: 'อาหาร', payment_method: 'CREDIT_CARD', metadata: {} })
const paidPeriods = () => cardView(CARD, [PLAN], [], rows(), jan(10)).installments[0].paid

describe('deleting a bill payment', () => {
  it.each(['a', 'b'])('deleting %s writes no other row, the other keeps its split', async (id) => {
    const list = two()
    start(list)
    const before = paidPeriods()
    const done = deleteTransaction(id)
    expect(row(id)).toBeUndefined()
    await settle()
    expect(await done).toBe(true)
    expect(updates()).toEqual([])
    expect(deletes().map((d) => d[0])).toEqual([id])
    const other = list.find((t) => t.id !== id)!
    expect(stored(other.id)).toEqual(other)
    expect(paidPeriods()).toBe(before)
  })

  it('deleting a non-payment writes no other row', async () => {
    start([...two(), expense('x')])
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

  it('the delete fails: the row is back on screen', async () => {
    const list = two()
    start(list)
    const done = deleteTransaction('a')
    await settle(() => true)
    expect(await done).toBe(false)
    expect([...rows()].sort((p, q) => p.id.localeCompare(q.id))).toEqual(list)
    expect(db).toEqual(list)
  })
})

describe('JJ-100: several rows deleted together, all or none', () => {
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

  it('a bill payment among them: no other row is rewritten and periods stay', async () => {
    start([...two(), expense('x')])
    const before = paidPeriods()
    const done = deleteTransactions(['a', 'x'])
    await settle()
    expect(await done).toBe(true)
    expect(updates()).toEqual([])
    expect(db.map((t) => t.id)).toEqual(['b'])
    expect(paidPeriods()).toBe(before)
  })

  it('the delete fails: every row comes back on screen', async () => {
    const list = [...two(), expense('x')]
    start(list)
    const done = deleteTransactions(['a', 'x'])
    await settle(() => true)
    expect(await done).toBe(false)
    expect(sorted()).toEqual(list)
    expect(db).toEqual(list)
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
