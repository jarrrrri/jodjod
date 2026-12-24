// JJ-47: queued default switches and wallet deletes, checked against a small model of the server
// (migration 0012: set_default_wallet pins the old default's rows once, archive_wallet moves the
// default first). Every ordering of a few operations, every save outcome. All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, NewTransaction, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/accountService', () => ({
  addAccount: vi.fn(), deleteAccount: vi.fn(), updateAccount: vi.fn(), archiveWallet: vi.fn(), setDefaultWallet: vi.fn(), listAccounts: vi.fn(async () => []),
}))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(), updateTransaction: vi.fn(), deleteTransaction: vi.fn(), listTransactions: vi.fn(async () => []) }))

vi.stubGlobal('window', {
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
  addEventListener: () => {},
  removeEventListener: () => {},
})
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })
const memory = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
})

const { addTransaction, archiveWallet, setDefaultWallet, useData, whenSaved } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { walletBalance, walletsTotal } = await import('../../lib/wallets')
const accountService = await import('../../services/accountService')
const transactionService = await import('../../services/transactionService')

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: false, is_default: false, created_at: '', ...over,
})
// Spending first, then savings, each by sort_order: the next default after main is b, then c, then s.
const WALLETS = [
  wallet({ id: 'main', name: 'หลัก', is_default: true, show_in_chat: true, sort_order: 0, base_amount: 1000 }),
  wallet({ id: 'b', kind: 'ewallet', type: 'e-Wallet', name: 'บี', sort_order: 1, base_amount: 500 }),
  wallet({ id: 'c', kind: 'cash', type: 'เงินสด', name: 'ซี', sort_order: 2, base_amount: 75.25 }),
  wallet({ id: 's', kind: 'save', type: 'ออมทรัพย์', name: 'เก็บ', sort_order: 0, base_amount: 2000 }),
  wallet({ id: 'fund', kind: 'invest', type: 'หุ้น', name: 'พอร์ต', sort_order: 5 }),
]
// JJ-48: the same, with b (the next default) and c already shown in the chat before anything happens.
const SHOWN = WALLETS.map((w) => (w.id === 'b' || w.id === 'c' ? { ...w, show_in_chat: true } : w))
/** The wallets each run starts with: WALLETS, or SHOWN for the sweeps run again with shown non-defaults. */
let start = WALLETS
const tx = (over: Partial<Transaction>): Transaction => ({
  id: 't', user_id: 'u', tx_date: '2026-12-20T10:00:00', type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 300,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false,
  metadata: {}, created_at: '2026-12-20T10:00:00', ...over,
})
// Every kind of row the switch pins, one it never pins (card), and some already pinned.
const ROWS = [
  tx({ id: 'rice', amount: 300 }),
  tx({ id: 'pay', type: 'INCOME', category: 'รายรับ', amount: 1234.5 }),
  tx({ id: 'bill', type: 'CARD_BILL_PAYMENT', amount: 250 }),
  tx({ id: 'move', type: 'TRANSFER', amount: 60, to_account_id: 'b', metadata: { transfer: 'wallet' } }),
  tx({ id: 'dep', type: 'TRANSFER', amount: 100, account_id: 'fund', metadata: { transfer: 'deposit' } }),
  tx({ id: 'wd', type: 'TRANSFER', amount: 30.75, account_id: 'fund', metadata: { transfer: 'withdraw' } }),
  tx({ id: 'card', payment_method: 'CREDIT_CARD', card_id: 'k', amount: 99 }),
  tx({ id: 'inb', amount: 40, account_id: 'b' }),
]

// The server -----------------------------------------------------------------

interface Server {
  accounts: Account[]
  transactions: Transaction[]
}
let server: Server
const clone = <T,>(x: T): T => structuredClone(x)
const isActiveWallet = (a: Account) => a.kind !== 'invest' && !a.archived_at

/** set_default_wallet of 0012, written out from the SQL. */
function serverSetDefault(id: string) {
  const w = server.accounts.find((a) => a.id === id)
  if (!w) throw new Error('ไม่พบกระเป๋านี้')
  if (!isActiveWallet(w)) throw new Error('ตั้งเป็นบัญชีหลักไม่ได้')
  if (w.is_default) return
  const old = server.accounts.find((a) => a.is_default)?.id
  if (old) {
    server.transactions = server.transactions.map((t) => {
      if (t.type === 'TRANSFER' && t.metadata.transfer !== 'wallet') return t.to_account_id == null ? { ...t, to_account_id: old } : t
      const pinned = (t.type !== 'TRANSFER' && t.type !== 'CARD_BILL_PAYMENT' && t.payment_method === 'CASH_TRANSFER') || t.type === 'CARD_BILL_PAYMENT' || t.type === 'TRANSFER'
      return t.account_id == null && pinned ? { ...t, account_id: old } : t
    })
  }
  server.accounts = server.accounts.map((a) =>
    a.id === id ? { ...a, is_default: true, show_in_chat: true } : a.id === old ? { ...a, is_default: false } : a,
  )
}

/** archive_wallet of 0012. */
function serverArchive(id: string, archivedAt: string): string | null {
  const w = server.accounts.find((a) => a.id === id)
  if (!w || !isActiveWallet(w)) throw new Error('ไม่พบกระเป๋านี้')
  if (!server.accounts.some((a) => a.id !== id && isActiveWallet(a))) throw new Error('ต้องมีอย่างน้อยหนึ่งบัญชี')
  let next: string | null = null
  if (w.is_default) {
    const order = (a: Account) => [a.kind === 'save' ? 1 : 0, a.sort_order] as const
    const cands = server.accounts.filter((a) => a.id !== id && isActiveWallet(a))
    cands.sort((x, y) => order(x)[0] - order(y)[0] || order(x)[1] - order(y)[1])
    next = cands[0].id
    serverSetDefault(next)
  }
  server.accounts = server.accounts.map((a) => (a.id === id ? { ...a, archived_at: archivedAt } : a))
  return next
}

// Outcomes: each save the store sends takes the next one; true is saved, false is "offline".
let outcomes: boolean[] = []
let checks: (() => void)[] = []
function gate() {
  for (const check of checks) check()
  const ok = outcomes.length ? outcomes.shift()! : true
  if (!ok) throw new Error('offline')
}

// The store ------------------------------------------------------------------

const client = () => useData.getState()
const defaults = (accounts: Account[]) => accounts.filter((a) => a.is_default)
const initial = Object.fromEntries(WALLETS.map((w) => [w.id, walletBalance(w, ROWS)]))

/** Exactly one default, a wallet in use; never a deleted one. */
function oneDefault(accounts: Account[], where: string) {
  const d = defaults(accounts)
  expect(d.map((a) => a.id), where).toHaveLength(1)
  expect(isActiveWallet(d[0]), `${where}: default ${d[0].id} is in use`).toBe(true)
}

/** With no row added, a switch or a delete moves no money: every wallet in use keeps its balance. */
function balancesKept(where: string) {
  const { accounts, transactions } = client()
  for (const a of accounts.filter(isActiveWallet)) expect(walletBalance(a, transactions), `${where}: ${a.id}`).toBe(initial[a.id])
  const total = accounts.filter(isActiveWallet).reduce((n, a) => n + initial[a.id], 0)
  expect(walletsTotal(accounts, transactions), `${where}: total`).toBeCloseTo(total, 2)
}

/** The store shows what the server has once every save has answered. */
function matchesServer(where: string, show: boolean) {
  const { accounts, transactions } = client()
  const view = (list: Account[]) => list.map((a) => ({ id: a.id, is_default: a.is_default, archived: !!a.archived_at, ...(show && { show_in_chat: a.show_in_chat }) }))
  expect(view(accounts), `${where}: accounts`).toEqual(view(server.accounts))
  const pins = (list: Transaction[]) => list.map((t) => [t.id, t.account_id ?? null, t.to_account_id ?? null])
  expect(pins(transactions), `${where}: rows`).toEqual(pins(server.transactions))
  for (const a of accounts.filter(isActiveWallet)) {
    expect(walletBalance(a, transactions), `${where}: balance ${a.id}`).toBe(walletBalance(server.accounts.find((s) => s.id === a.id)!, server.transactions))
  }
}

type Op = { kind: 'switch' | 'delete'; id: string } | { kind: 'add' } | { kind: 'gap' }
const label = (o: Op) => (o.kind === 'add' ? '+row' : o.kind === 'gap' ? '|' : `${o.kind === 'switch' ? '>' : 'x'}${o.id}`)
let added = 0

/** The default is always shown in "จ่ายจาก": set_default_wallet shows it, and nothing here hides it. */
function defaultShown(where: string) {
  const d = defaults(client().accounts)[0]
  expect(d?.show_in_chat, `${where}: default ${d?.id} shown in the chat`).toBe(true)
}

/** `show`: also checks show_in_chat. */
async function run(ops: Op[], saves: boolean[], show = false) {
  const name = `${ops.map(label).join(' ')} saves ${saves.map((s) => (s ? 'ok' : 'fail')).join(',')}`
  outcomes = [...saves]
  const adds = ops.some((o) => o.kind === 'add')
  checks = [
    () => oneDefault(client().accounts, `${name} (mid-save)`),
    ...(adds ? [] : [() => balancesKept(`${name} (mid-save)`)]),
    ...(show ? [() => defaultShown(`${name} (mid-save)`)] : []),
  ]
  const results: Promise<boolean>[] = []
  for (const [i, o] of ops.entries()) {
    if (o.kind === 'gap') {
      await Promise.all(results)
      await whenSaved()
    } else if (o.kind === 'add') {
      results.push(addTransaction({ title: `ชา${++added}`, amount: 12.5, category: 'อาหาร', category_id: null, date: new Date('2026-12-20T12:00:00'), cardId: null, walletId: null }))
    } else {
      results.push(o.kind === 'switch' ? setDefaultWallet(o.id) : archiveWallet(o.id))
    }
    oneDefault(client().accounts, `${name} after step ${i + 1}`)
    if (!adds) balancesKept(`${name} after step ${i + 1}`)
    if (show) defaultShown(`${name} after step ${i + 1}`)
  }
  await Promise.all(results)
  await whenSaved()
  checks = []
  oneDefault(client().accounts, `${name} at the end`)
  oneDefault(server.accounts, `${name} on the server`)
  if (!adds) balancesKept(`${name} at the end`)
  if (show) defaultShown(`${name} at the end`)
  matchesServer(name, show)
}

/** Deterministic random numbers, so a failing ordering can be run again. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  memory.clear()
  start = WALLETS
  server = { accounts: clone(start), transactions: clone(ROWS) }
  outcomes = []
  checks = []
  vi.mocked(accountService.listAccounts).mockReset().mockImplementation(async () => clone(server.accounts))
  vi.mocked(transactionService.listTransactions).mockReset().mockImplementation(async () => clone(server.transactions))
  vi.mocked(accountService.setDefaultWallet).mockReset().mockImplementation(async (id: string) => {
    gate()
    serverSetDefault(id)
  })
  vi.mocked(accountService.archiveWallet).mockReset().mockImplementation(async (id: string, at: string) => {
    gate()
    return serverArchive(id, at)
  })
  vi.mocked(transactionService.addTransactions).mockReset().mockImplementation(async (items: NewTransaction[]) => {
    gate()
    server.transactions.push(...items.map((i) => ({ ...clone(i), user_id: 'u', created_at: '' }) as Transaction))
  })
  useData.setState({ accounts: clone(start), transactions: clone(ROWS), cards: [], categories: [], user: { id: 'u' } as never, status: 'ready' })
  useUi.setState({ chatWalletId: null, sheets: [], toast: null })
})

const bits = (n: number) => Array.from({ length: 2 ** n }, (_, k) => Array.from({ length: n }, (_, i) => !((k >> i) & 1)))

// Every ordering of three of: switch to b / c, delete main / b / c, each save ok or not.
const three: Op[] = [
  { kind: 'switch', id: 'b' },
  { kind: 'switch', id: 'c' },
  { kind: 'switch', id: 'main' },
  { kind: 'delete', id: 'main' },
  { kind: 'delete', id: 'b' },
  { kind: 'delete', id: 'c' },
]
describe('JJ-47 queued switches and deletes against the server model', () => {
  it('the setup: one default, balances as expected', () => {
    oneDefault(client().accounts, 'start')
    expect(initial).toMatchObject({ main: 1000 - 300 + 1234.5 - 250 - 60 - 100 + 30.75, b: 500 + 60 - 40, c: 75.25, s: 2000 })
  })

  // Heavy (1,728 runs of the real store), so it gets its own timeout: the default 5 s is too tight when the whole suite runs in parallel (JJ-68).
  // show = true also checks show_in_chat against the server and that the default is always shown.
  // JJ-48: run once as before, and once with b and c already shown, so a shown non-default that
  // becomes the default (or is deleted) and is put back by a failed save is covered too.
  it.each([
    ['only the default shown', WALLETS],
    ['b and c shown too', SHOWN],
  ])('every ordering of 3 queued operations, every save outcome (%s): one default, balances kept, show_in_chat and the store end as the server', { timeout: 60_000 }, async (_, wallets) => {
    start = wallets
    let runs = 0
    for (const x of three) for (const y of three) for (const z of three) {
      for (const saves of bits(3)) {
        await reset()
        await run([x, y, z], saves, true)
        runs++
      }
    }
    expect(runs).toBe(6 ** 3 * 8)
  })

  it.each([
    ['only the default shown', WALLETS],
    ['b and c shown too', SHOWN],
  ])('400 random sequences of 4 operations (%s), rows added between them, some saves answered before the next', { timeout: 60_000 }, async (_, wallets) => {
    start = wallets
    const pick = random(47)
    const kinds: Op[] = [...three, { kind: 'switch', id: 's' }, { kind: 'delete', id: 's' }, { kind: 'add' }, { kind: 'gap' }]
    for (let r = 0; r < 400; r++) {
      await reset()
      const ops = Array.from({ length: 4 }, () => kinds[Math.floor(pick() * kinds.length)])
      const saves = Array.from({ length: 4 }, () => pick() < 0.5)
      await run(ops, saves)
    }
  })
})

const row = (id: string) => client().transactions.find((t) => t.id === id)!
const get = (id: string) => client().accounts.find((a) => a.id === id)!
const balance = (id: string) => walletBalance(get(id), client().transactions)
const serverBalance = (id: string) => walletBalance(server.accounts.find((a) => a.id === id)!, server.transactions)

// Bugs found by the generator above (tester, JJ-47), fixed in the store.
describe('JJ-47 bugs: show_in_chat after a replay', () => {
  it('switch to c fails, delete main saved (server moves the default to b): b is the default and shown in the chat', async () => {
    // Server: main stays, archive_wallet(main) makes b the default and set_default_wallet shows it.
    // Store: the replay makes b the default but leaves b.show_in_chat false, so the default is not a "จ่ายจาก" chip.
    outcomes = [false, true]
    expect(await Promise.all([setDefaultWallet('c'), archiveWallet('main')])).toEqual([false, true])
    expect(server.accounts.find((a) => a.id === 'b')).toMatchObject({ is_default: true, show_in_chat: true })
    expect(get('b').is_default).toBe(true)
    expect(get('b').show_in_chat).toBe(true)
  })

  it('delete main fails, switch to c saved, delete b fails: c is the default and still shown in the chat', async () => {
    // The failed delete of b (a non-default delete, which shows nothing) puts back c's show_in_chat from before c was the default.
    outcomes = [false, true, false]
    expect(await Promise.all([archiveWallet('main'), setDefaultWallet('c'), archiveWallet('b')])).toEqual([false, true, false])
    expect(server.accounts.find((a) => a.id === 'c')).toMatchObject({ is_default: true, show_in_chat: true })
    expect(get('c').is_default).toBe(true)
    expect(get('c').show_in_chat).toBe(true)
  })

  // "Every ordering of 3" with show_in_chat checked lives in the first describe (run with show = true), not repeated here.

  it('switches to c, b, d, b fail, ok, ok, fail: b stays shown, as the first switch to b showed it on the server', async () => {
    // The second switch to b keeps b's value from before the first one only while the first one moves nothing.
    const d = wallet({ id: 'd', kind: 'cash', type: 'เงินสด', name: 'ดี', sort_order: 3 })
    server.accounts.push(clone(d))
    useData.setState({ accounts: [...clone(WALLETS), d] })
    outcomes = [false, true, true, false]
    expect(await Promise.all([setDefaultWallet('c'), setDefaultWallet('b'), setDefaultWallet('d'), setDefaultWallet('b')])).toEqual([false, true, true, false])
    expect(server.accounts.find((a) => a.id === 'b')).toMatchObject({ is_default: false, show_in_chat: true })
    expect(get('d').is_default).toBe(true)
    expect(get('b').show_in_chat).toBe(true)
    expect(get('c').show_in_chat).toBe(false)
    matchesServer('c b d b', true)
  })

  it.each([
    ['only the default shown', WALLETS],
    ['b and c shown too', SHOWN],
  ])('400 random sequences of 4 operations (%s): show_in_chat as the server has it, the default always shown', { timeout: 60_000 }, async (_, wallets) => {
    start = wallets
    const pick = random(4747)
    const kinds: Op[] = [...three, { kind: 'switch', id: 's' }, { kind: 'delete', id: 's' }, { kind: 'add' }, { kind: 'gap' }]
    for (let r = 0; r < 400; r++) {
      await reset()
      const ops = Array.from({ length: 4 }, () => kinds[Math.floor(pick() * kinds.length)])
      const saves = Array.from({ length: 4 }, () => pick() < 0.5)
      await run(ops, saves, true)
    }
  })
})

describe('JJ-47 bug: a row added before a delete that the replay makes move the default', () => {
  it('switch to b fails, a row is added (saved), delete main saved: the row is pinned to main as on the server', async () => {
    // Server: main is still the default when the row comes, so archive_wallet(main) -> set_default_wallet(b) pins it to main.
    // Store: delete main moved nothing when it was shown (b was the default), so it holds no rows; the replay makes it
    // move the default but the new row stays with no wallet and counts to b.
    outcomes = [false, true, true]
    const switched = setDefaultWallet('b')
    const added = addTransaction({ title: 'ชา', amount: 12.5, category: 'อาหาร', category_id: null, date: new Date('2026-12-20T12:00:00'), cardId: null, walletId: null })
    const removed = archiveWallet('main')
    expect(await Promise.all([switched, added, removed])).toEqual([false, true, true])
    const tea = client().transactions.find((t) => t.item_title === 'ชา')!
    expect(server.transactions.find((t) => t.id === tea.id)!.account_id).toBe('main')
    expect(get('b').is_default).toBe(true)
    expect(balance('b')).toBe(serverBalance('b'))
    expect(tea.account_id).toBe('main')
  })
  it('switch to b fails, a row is added, delete main and switch to c saved: the row is pinned to main, not to b', async () => {
    // Switch to c pins the row to b when shown; the replay has delete main move the default first, and it pins it to main.
    outcomes = [false, true, true, true]
    const switched = setDefaultWallet('b')
    const added = addTransaction({ title: 'ชา', amount: 12.5, category: 'อาหาร', category_id: null, date: new Date('2026-12-20T12:00:00'), cardId: null, walletId: null })
    const removed = archiveWallet('main')
    const toC = setDefaultWallet('c')
    expect(await Promise.all([switched, added, removed, toC])).toEqual([false, true, true, true])
    const tea = client().transactions.find((t) => t.item_title === 'ชา')!
    expect(server.transactions.find((t) => t.id === tea.id)!.account_id).toBe('main')
    expect(tea.account_id).toBe('main')
    expect(get('c').is_default).toBe(true)
    matchesServer('>b +row xmain >c', true)
  })
})

describe('JJ-47 sign-out mid-queue', () => {
  it('the old user\'s delete fails after sign-out: the new user\'s queued switch is saved and nothing of theirs moves', async () => {
    let fail!: (e: Error) => void
    vi.mocked(accountService.archiveWallet).mockReturnValueOnce(new Promise((_, no) => (fail = no)))
    const removed = archiveWallet('b')
    const v1 = wallet({ id: 'v1', user_id: 'v', is_default: true, show_in_chat: true, sort_order: 0, base_amount: 10.5 })
    const v2 = wallet({ id: 'v2', user_id: 'v', kind: 'cash', sort_order: 1, base_amount: 0 })
    useData.setState({ user: { id: 'v' } as never, accounts: [v1, v2], transactions: [tx({ id: 'vrow', user_id: 'v', amount: 3 })] })
    vi.mocked(accountService.setDefaultWallet).mockReset().mockResolvedValueOnce().mockRejectedValueOnce(new Error('offline'))
    const switched = setDefaultWallet('v2')
    fail(new Error('offline'))
    expect([await removed, await switched]).toEqual([false, true])
    // The old user's failure is not shown to the new user.
    expect(useUi.getState().toast).toBeNull()
    expect(client().accounts.map((a) => [a.id, a.is_default, a.show_in_chat, a.archived_at ?? null])).toEqual([
      ['v1', false, true, null],
      ['v2', true, true, null],
    ])
    expect(row('vrow').account_id).toBe('v1')
    expect([balance('v1'), balance('v2')]).toEqual([7.5, 0])
    // A later failed switch of v is taken back from v's own state, not the old user's.
    expect(await setDefaultWallet('v1')).toBe(false)
    expect(client().accounts.filter((a) => a.is_default).map((a) => a.id)).toEqual(['v2'])
    expect(row('vrow').account_id).toBe('v1')
  })
})

describe('JJ-47 deletes go through archive_wallet only', () => {
  it('a non-default delete, a default delete and a refused last delete all go through archive_wallet', async () => {
    expect(await archiveWallet('c')).toBe(true)
    expect(await archiveWallet('main')).toBe(true)
    expect(await archiveWallet('s')).toBe(true)
    expect(await archiveWallet('b')).toBe(false)
    expect(useUi.getState().toast).toBe('ต้องมีอย่างน้อยหนึ่งบัญชี')
    expect(vi.mocked(accountService.archiveWallet).mock.calls.map((c) => c[0])).toEqual(['c', 'main', 's'])
    expect(client().accounts.filter(isActiveWallet).map((a) => [a.id, a.is_default])).toEqual([['b', true]])
    matchesServer('after three deletes', true)
  })
})

describe('JJ-48 a delete answered P0002: the wallet was deleted on another device already', () => {
  /** archive_wallet as the service returns it for P0002: null, no error. */
  const gone = () => vi.mocked(accountService.archiveWallet).mockImplementationOnce(async () => {
    gate()
    return null
  })

  it('the default: the store takes the server default (c, not the guessed b), its pins and balances, without a reload', async () => {
    // Another device deleted main (the server pinned the rows to main and made b the default), then made c the default.
    serverArchive('main', '2026-12-24T09:00:00Z')
    serverSetDefault('c')
    gone()
    useUi.setState({ chatWalletId: 'c' })
    expect(await archiveWallet('main')).toBe(true)
    expect(useUi.getState().toast).toBeNull()
    oneDefault(client().accounts, 'after P0002')
    expect(get('c').is_default).toBe(true)
    expect(get('main').archived_at).toBeTruthy()
    matchesServer('xmain P0002', true)
    expect(row('rice').account_id).toBe('main')
    for (const id of ['b', 'c', 's']) expect(balance(id)).toBe(initial[id])
    // The chat shows the default as null: c picked is forgotten once it turns out to be the default.
    expect(useUi.getState().chatWalletId).toBeNull()
  })

  it('the default, with a switch queued after it: the switch runs on the server state', async () => {
    serverArchive('main', '2026-12-24T09:00:00Z')
    serverSetDefault('c')
    gone()
    expect(await Promise.all([archiveWallet('main'), setDefaultWallet('s')])).toEqual([true, true])
    await whenSaved()
    oneDefault(client().accounts, 'after P0002 and >s')
    expect(get('s').is_default).toBe(true)
    matchesServer('xmain P0002 >s', true)
  })

  it('a non-default wallet: gone, as before; nothing loaded, no toast', async () => {
    serverArchive('c', '2026-12-24T09:00:00Z')
    gone()
    expect(await archiveWallet('c')).toBe(true)
    expect(get('c').archived_at).toBeTruthy()
    expect(get('main').is_default).toBe(true)
    expect(useUi.getState().toast).toBeNull()
    expect(accountService.listAccounts).not.toHaveBeenCalled()
    balancesKept('xc P0002')
  })
})

/** beforeEach again, between runs inside one test. */
async function reset() {
  await whenSaved()
  memory.clear()
  server = { accounts: clone(start), transactions: clone(ROWS) }
  outcomes = []
  checks = []
  useData.setState({ accounts: clone(start), transactions: clone(ROWS), user: { id: 'u' } as never })
  useUi.setState({ chatWalletId: null, sheets: [], toast: null })
}
