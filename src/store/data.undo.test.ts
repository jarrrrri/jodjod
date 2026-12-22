// JJ-33 QA: whatever is edited, saved or lost, once every save has settled
// the rows on screen = the rows as they were + the patches that were saved, in order (= the database).
// All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, CreditCard, Transaction } from '../types/database'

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

const { deleteCard, deleteTransaction, editPayment, editTransaction, refresh, setDirection, useData, whenSaved } = await import('./data')
const transactionService = await import('../services/transactionService')
const cardService = await import('../services/cardService')
const { monthFlowAll, walletBalance } = await import('../lib/wallets')
const { cardView } = await import('../lib/calculators')

const account = (id: string, over: Partial<Account> = {}): Account => ({
  id, user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: id, institution: null, base_amount: 1000, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const accounts = [account('main', { is_default: true, sort_order: 0 }), account('b'), account('save', { kind: 'save' })]
const card = (id: string): CreditCard => ({
  id, user_id: 'u', card_name: `บัตรสมมติ ${id}`, card_color: '#123456', credit_limit: 10000, statement_day: 1, due_day: 20,
  last_four_digits: '0000', is_pinned: true, initial_balance: 0, limit_group: null, sort_order: 1, created_at: '',
}) as unknown as CreditCard
const cards = [card('c1'), { ...card('c2'), limit_group: 'g' }]
const day = new Date('2026-12-31T23:30:00')
const tx = (over: Partial<Transaction> = {}): Transaction => ({
  id: 't', user_id: 'u', tx_date: day.toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 300,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: 'main', to_account_id: null, is_edited: false,
  metadata: {}, created_at: '', ...over,
})
const noAccountKey = () => {
  const { account_id: _, ...row } = tx()
  return row as Transaction
}

const rows = () => useData.getState().transactions

// A database that applies a save only when the test lets it succeed --------------
let db: Transaction[] = []
let waiting: { apply: () => void; resolve: () => void; reject: (e: Error) => void }[] = []
const queue = (apply: () => void) => new Promise<never>((resolve, reject) => void waiting.push({ apply, resolve: resolve as () => void, reject }))
/** Lets every queued microtask run. Much faster than a timeout, over thousands of runs. */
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

function start(list: Transaction[]) {
  db = list.map((r) => ({ ...r }))
  waiting = []
  useData.setState({ user: { id: 'u' } as never, status: 'ready', accounts, cards, installments: [], subscriptions: [], loans: [], categories: [], transactions: list, profile: null })
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  vi.mocked(transactionService.updateTransaction).mockReset().mockImplementation((id, patch) =>
    queue(() => void (db = db.map((r) => (r.id === id ? { ...r, ...patch } : r)))),
  )
  vi.mocked(transactionService.deleteTransaction).mockReset().mockImplementation((id) => queue(() => void (db = db.filter((r) => r.id !== id))))
  vi.mocked(cardService.deleteCard).mockReset().mockImplementation((id) =>
    queue(() => void (db = db.map((r) => (r.card_id === id ? { ...r, card_id: null } : r)))),
  )
})

// The edits, each filled in the way the form does: from the row on screen ----------
type Change = { title?: string; amount?: number; category?: Transaction['category']; date?: Date; cardId?: string | null; walletId?: string | null }
/** `full`: the form also sends the wallet it shows; otherwise only a picked one. */
const form = (change: Change, full: boolean) => (id: string) => {
  const t = rows().find((r) => r.id === id)!
  return editTransaction(id, {
    title: t.item_title,
    amount: t.amount,
    category: t.category,
    category_id: t.category_id,
    date: new Date(t.tx_date),
    cardId: t.payment_method === 'CREDIT_CARD' ? t.card_id : null,
    ...(full && t.payment_method !== 'CREDIT_CARD' && { walletId: t.account_id ?? null }),
    ...change,
  })
}
const CHANGES: Change[] = [
  { amount: 400 },
  { amount: 500.55 },
  { amount: 300 },
  { title: 'ข้าวกล่อง' },
  { cardId: null, walletId: 'b' },
  { cardId: null, walletId: 'main' },
  { cardId: 'c1' },
  { cardId: 'c2' },
  { cardId: null, walletId: null },
  { category: 'รายรับ' },
  { category: 'เดินทาง' },
  { date: new Date('2027-01-01T00:15:00') },
]
type Edit = (id: string) => Promise<boolean>
const payment = (amount: number, title = 'ชำระ'): Edit => (id) => editPayment(id, { title, amount, date: day })
const edits = (full: boolean): Edit[] => [...CHANGES.map((c) => form(c, full)), payment(250), payment(400, 'ข้าว')]

/** Every order of "make the next edit" (true) and "the oldest save gets its answer" (false). */
function orders(n: number, made = 0, answered = 0): boolean[][] {
  if (answered === n) return [[]]
  return [
    ...(made < n ? orders(n, made + 1, answered).map((o) => [true, ...o]) : []),
    ...(answered < made ? orders(n, made, answered + 1).map((o) => [false, ...o]) : []),
  ]
}

/** Runs edits of the given rows; returns what was wrong whenever nothing was waiting, or undefined. */
async function play(list: Transaction[], steps: { id: string; edit: Edit }[], ok: boolean[], order: boolean[]) {
  start(list)
  const results: Promise<boolean>[] = []
  let made = 0
  let answered = 0
  for (const make of order) {
    if (make) {
      const { id, edit } = steps[made++]
      results.push(edit(id))
      continue
    }
    await answer(ok[answered++])
    if (answered === made) {
      try {
        expect(rows()).toStrictEqual(db)
      } catch {
        return { shown: rows(), stored: db, after: answered }
      }
    }
  }
  expect(await Promise.all(results)).toEqual(ok)
}

const outcomes = (n: number) => Array.from({ length: 2 ** n }, (_, m) => Array.from({ length: n }, (_, i) => !(m & (1 << i))))

/** Fixed seed, so a failure can be repeated. */
function random(seed: number) {
  let a = seed
  return (n: number) => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n)
  }
}

const START: [string, () => Transaction][] = [
  ['a wallet row', () => tx()],
  ['a card row', () => tx({ payment_method: 'CREDIT_CARD', card_id: 'c1', card_name_snapshot: 'บัตรสมมติ c1', account_id: null })],
  ['a row without account_id', noAccountKey],
]

describe.each(START)('every pair of edits of %s', (_, row) => {
  it.each([true, false])('in every order and outcome (form sends the wallet: %s)', async (full) => {
    const all = edits(full)
    const bad: unknown[] = []
    for (const [i, first] of all.entries()) {
      for (const [j, second] of all.entries()) {
        for (const ok of outcomes(2)) {
          for (const order of orders(2)) {
            const wrong = await play([row()], [{ id: 't', edit: first }, { id: 't', edit: second }], ok, order)
            if (wrong) bad.push({ i, j, ok, order, ...wrong })
          }
        }
      }
    }
    expect(bad.slice(0, 3)).toEqual([])
  }, 30_000)
})

describe('seeded random runs', () => {
  it.each([
    [3, 1, 2500],
    [4, 2, 2500],
  ])('%i edits of one row (seed %i)', async (n, seed, runs) => {
    const next = random(seed)
    const all = orders(n)
    const bad: unknown[] = []
    for (let run = 0; run < runs; run++) {
      const full = next(2) === 0
      const pool = edits(full)
      const picked = Array.from({ length: n }, () => next(pool.length))
      const ok = Array.from({ length: n }, () => next(2) === 0)
      const order = all[next(all.length)]
      const wrong = await play([START[next(START.length)][1]()], picked.map((p) => ({ id: 't', edit: pool[p] })), ok, order)
      if (wrong) bad.push({ run, picked, ok, order, ...wrong })
    }
    expect(bad.slice(0, 3)).toEqual([])
  }, 30_000)

  it('edits of three rows mixed together (seed 3)', async () => {
    const next = random(3)
    const all = orders(4)
    const bad: unknown[] = []
    for (let run = 0; run < 1500; run++) {
      const pool = edits(next(2) === 0)
      const steps = Array.from({ length: 4 }, () => ({ id: ['t', 't2', 't3'][next(3)], edit: pool[next(pool.length)] }))
      const ok = Array.from({ length: 4 }, () => next(2) === 0)
      const wrong = await play([tx(), tx({ id: 't2', account_id: 'b' }), { ...noAccountKey(), id: 't3' }], steps, ok, all[next(all.length)])
      if (wrong) bad.push({ run, ok, ...wrong })
    }
    expect(bad.slice(0, 3)).toEqual([])
  }, 30_000)
})

/** Balances of the wallets and cards, and the month's totals, as they would be with `list`. */
const totals = (list: Transaction[]) => ({
  wallets: accounts.map((a) => walletBalance(a, list)),
  cards: cards.map((c) => cardView(c, [], [], list, day).remaining),
  month: monthFlowAll(accounts, list, day),
})

describe('the same value twice, and back again', () => {
  const both = [
    [false, true],
    [true, false],
    [false, false],
    [true, true],
  ]
  it.each(both)('400 then 400, saved as %s, %s', async (...ok) => {
    start([tx()])
    void form({ amount: 400 }, true)('t')
    void form({ amount: 400 }, true)('t')
    for (const o of ok) await answer(o)
    expect(rows()[0].amount).toBe(ok.includes(true) ? 400 : 300)
    expect(rows()).toStrictEqual(db)
  })

  it.each(both)('300 to 400 and back to 300, saved as %s, %s', async (...ok) => {
    start([tx()])
    void form({ amount: 400 }, true)('t')
    void form({ amount: 300 }, true)('t')
    for (const o of ok) await answer(o)
    expect(rows()[0].amount).toBe(ok[1] ? 300 : ok[0] ? 400 : 300)
    expect(rows()).toStrictEqual(db)
    expect(totals(rows())).toEqual(totals(db))
  })

  it.each(both)('wallet, then card, then nothing but the month: totals, saved as %s, %s', async (...ok) => {
    start([tx()])
    void form({ cardId: 'c2' }, true)('t')
    void form({ category: 'รายรับ', date: new Date('2027-01-01T00:15:00') }, true)('t')
    for (const o of ok) await answer(o)
    expect(totals(rows())).toEqual(totals(db))
  })
})

describe('after every save has settled', () => {
  const failingEditGivesBack = async (amount: number) => {
    void form({ amount: 999 }, true)('t')
    await answer(false)
    expect(rows()[0].amount).toBe(amount)
  }

  it.each([
    [false, false],
    [true, false],
    [false, true],
  ])('a refresh wins over what was before it, saved as %s, %s', async (...ok) => {
    start([tx()])
    void form({ amount: 400 }, true)('t')
    void form({ amount: 500 }, true)('t')
    for (const o of ok) await answer(o)
    await whenSaved()
    vi.mocked(transactionService.listTransactions).mockResolvedValueOnce([tx({ amount: 777 })])
    await refresh()
    expect(rows()[0].amount).toBe(777)
    await failingEditGivesBack(777)
  })

  it('a delete that was saved leaves no edit that could bring the row back', async () => {
    start([tx()])
    void form({ amount: 400 }, true)('t')
    void deleteTransaction('t')
    await answer(false)
    await answer(true)
    expect(rows()).toEqual([])
    useData.setState({ transactions: [tx({ amount: 50 })] })
    await failingEditGivesBack(50)
  })

  it('logging out while edits wait: nothing comes back', async () => {
    start([tx()])
    void form({ amount: 400 }, true)('t')
    void form({ amount: 500 }, true)('t')
    useData.setState({ user: null, transactions: [] })
    await answer(false)
    await answer(false)
    expect(rows()).toEqual([])
    start([tx({ amount: 80 })])
    await failingEditGivesBack(80)
  })

  it('another user, with a row of the same id, is not touched by the first user', async () => {
    start([tx({ item_title: 'ของคนแรก' })])
    void form({ amount: 400 }, true)('t')
    const theirs = tx({ user_id: 'u2', item_title: 'ของคนที่สอง', amount: 400 })
    useData.setState({ user: { id: 'u2' } as never, transactions: [theirs] })
    void form({ amount: 400 }, true)('t')
    await answer(false)
    expect(rows()[0]).toMatchObject({ item_title: 'ของคนที่สอง', amount: 400 })
    await answer(false)
    expect(rows()).toStrictEqual([theirs])
  })

  // Needs: two edits waiting, another account signed in while the first fails, then back to the
  // first account before the second answers. The second still holds the first one's unsaved value
  // and hands it to an edit made after signing back in. main ends with 300 here.
  it.fails('switching away and back while edits wait does not revive an unsaved value', async () => {
    start([tx()])
    void form({ amount: 400 }, true)('t')
    void form({ amount: 500 }, true)('t')
    useData.setState({ user: { id: 'u2' } as never, transactions: [] })
    await answer(false)
    useData.setState({ user: { id: 'u' } as never, transactions: [tx()] })
    void form({ amount: 600 }, true)('t')
    await answer(false)
    await answer(false)
    expect(rows()).toStrictEqual(db)
  })
})

describe('deleting while edits wait', () => {
  it.each(outcomes(3).filter((o) => o[2]))('a saved delete: the row stays gone, edits saved as %s, %s', async (...ok) => {
    const other = tx({ id: 't2' })
    start([tx(), other])
    void form({ amount: 400 }, true)('t')
    void form({ amount: 500 }, true)('t')
    void deleteTransaction('t')
    for (const o of ok) await answer(o)
    expect(rows()).toStrictEqual([other])
    expect(rows()).toStrictEqual(db)
  })

  it('a lost delete gives back the row with the edit that was saved', async () => {
    start([tx()])
    void form({ amount: 400 }, true)('t')
    void deleteTransaction('t')
    await answer(true)
    await answer(false)
    expect(rows()).toStrictEqual(db)
  })

  // Known, also on main: the lost delete puts back the row as it was on screen, unsaved edit included.
  it.fails('a lost delete after a lost edit gives back the stored row', async () => {
    start([tx()])
    void form({ amount: 400 }, true)('t')
    void deleteTransaction('t')
    await answer(false)
    await answer(false)
    expect(rows()).toStrictEqual(db)
  })

  // New with JJ-33: the second edit stays on screen (rightly) while it waits, so the delete takes a
  // copy of it, and gives that unsaved copy back. main shows the stored row here.
  it.fails('a lost delete between the answers of two lost edits gives back the stored row', async () => {
    start([tx()])
    void form({ amount: 400 }, true)('t')
    void form({ amount: 500 }, true)('t')
    await answer(false)
    void deleteTransaction('t')
    await answer(false)
    await answer(false)
    expect(rows()).toStrictEqual(db)
  })

  // New with JJ-33, same cause as the deleted card below: the first edit hands its type to the second
  // one, over the switch to income saved in between. main shows income here.
  it.fails('keeps a saved switch to income made between two lost edits', async () => {
    start([tx()])
    void form({ amount: 400 }, true)('t')
    void setDirection(rows(), true)
    void form({ amount: 500 }, true)('t')
    for (const o of [false, true, false]) await answer(o)
    expect(db[0].type).toBe('INCOME')
    expect(rows()[0]).toMatchObject({ type: db[0].type, category: db[0].category })
  })

  const onCard = () => tx({ payment_method: 'CREDIT_CARD', card_id: 'c1', card_name_snapshot: 'บัตรสมมติ c1', account_id: null })
  const cardBetween = async (a: boolean, b: boolean, c: boolean) => {
    start([onCard()])
    void form({ amount: 400 }, true)('t')
    void deleteCard('c1')
    void form({ title: 'ข้าวกล่อง' }, true)('t')
    for (const o of [a, b, c]) await answer(o)
    expect(rows()).toStrictEqual(db)
  }

  // Delete saved: the third edit was filled in after the card left the row.
  it.each([
    [true, true, true],
    [false, true, true],
    [true, true, false],
    [true, false, false],
    [false, false, false],
    [true, false, true],
  ].filter(([, deleted, last]) => deleted || !last))('a card deleted between two edits: %s, delete %s, %s', cardBetween)

  // Known, also on main: a lost delete puts the card back on a row that a later edit moved to cash.
  it.fails.each([
    [true, false, true],
    [false, false, true],
  ])('a lost card delete leaves a row moved to cash off the card: %s, delete %s, %s', cardBetween)

  // New with JJ-33: the first edit hands its card to the third one, over the deletion in between,
  // and the third one's undo puts the deleted card back on the row. main keeps card_id null.
  it.fails('does not put a deleted card back when both edits around the deletion are lost', async () => {
    start([onCard()])
    void form({ amount: 400 }, true)('t')
    void deleteCard('c1')
    void form({ title: 'ข้าวกล่อง' }, true)('t')
    for (const o of [false, true, false]) await answer(o)
    expect(rows()[0].card_id).toBeNull()
  })
})
