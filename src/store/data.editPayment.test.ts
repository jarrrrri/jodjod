// Editing a bill payment in the store (JJ-117: no re-split). The stored split of an old row stays as
// it is, plan periods never move, and a failed save takes the edit back. All data is made up.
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
const { cardView } = await import('../lib/calculators')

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
const TICK = { pay_type: 'full', installment_amount: 3500, installments: [{ id: 'i1', periods: 1 }] }
const NO_TICK = { pay_type: 'full', installment_amount: 0, installments: [] }
function pay(id: string, amount: number, on: Date, payment: Record<string, unknown> = NO_TICK, pay_type: PayType = 'full'): Transaction {
  return {
    id, user_id: 'u', tx_date: on.toISOString(), type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', category_id: null, item_title: 'ชำระ', amount,
    payment_method: 'CASH_TRANSFER', card_id: 'c', card_name_snapshot: 'Fake Card', account_id: 'main', is_edited: false, created_at: '',
    metadata: { slip: SLIP, payment: { ...payment, pay_type } as never },
  }
}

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

describe('an edit saves the fields, never a new split', () => {
  it.each<[string, Partial<Input>]>([
    ['amount', { amount: 3499.99 }],
    ['date', { date: dec(28) }],
    ['title', { title: 'ชื่อใหม่' }],
    ['wallet', { walletId: 'b' }],
    ['amount and date', { amount: 100.5, date: dec(28) }],
  ])('%s: no metadata is sent and the old split stays', async (_, change) => {
    const p = pay('p', 9500, jan(5), TICK)
    start([p])
    const saved = edit(change)
    await answer(true)
    expect(await saved).toBe(true)
    expect(patch()).not.toHaveProperty('metadata')
    expect(patch()).toMatchObject({ is_edited: true })
    expect(row().metadata).toEqual(p.metadata)
    expect(rows()).toEqual(db)
  })

  it('only the edited row is saved', async () => {
    start([pay('a', 9500, jan(5), TICK), pay('b', 3000, jan(6))])
    void edit({ amount: 500 }, 'a')
    await settle()
    expect(vi.mocked(updateTransaction)).toHaveBeenCalledTimes(1)
    expect(vi.mocked(updateTransaction).mock.calls[0][0]).toBe('a')
  })

  it('a payment that is gone: nothing is saved', async () => {
    start([])
    expect(await editPayment('nope', { title: 'x', amount: 1, date: jan(5) })).toBe(false)
    expect(updateTransaction).not.toHaveBeenCalled()
  })
})

describe('plan periods never move when a payment is edited', () => {
  it.each<[string, Partial<Input>]>([
    ['lowered to 0.01', { amount: 0.01 }],
    ['raised', { amount: 50000 }],
    ['moved to an earlier bill', { date: dec(1) }],
  ])('%s', async (_, change) => {
    start([pay('p', 9500, jan(5))])
    const before = cardView(CARD, [plan()], [], rows(), jan(10)).installments[0].paid
    void edit(change)
    await answer(true)
    expect(cardView(CARD, [plan()], [], rows(), jan(10)).installments[0].paid).toBe(before)
  })
})

describe('a save that fails', () => {
  it('takes back the amount and date together', async () => {
    const p = pay('p', 9500, jan(5), TICK)
    start([p])
    const saved = edit({ amount: 3000, date: dec(28) })
    expect(row()).toMatchObject({ amount: 3000, metadata: p.metadata })
    await answer(false)
    expect(await saved).toBe(false)
    expect(row()).toEqual(p)
  })
})
