// JJ-38: deleting the default wallet, and setDefaultWallet, from the store to the sheet. All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Transaction } from '../../types/database'

// Nothing is saved anywhere: the services only record what they were given.
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/accountService', () => ({
  addAccount: vi.fn(), deleteAccount: vi.fn(), updateAccount: vi.fn(), archiveWallet: vi.fn(), setDefaultWallet: vi.fn(), listAccounts: vi.fn(async () => []),
}))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(), updateTransaction: vi.fn(), deleteTransaction: vi.fn(), listTransactions: vi.fn(async () => []) }))

const listeners = new Set<(e: { state: unknown }) => void>()
vi.stubGlobal('window', {
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
  addEventListener: (_: string, f: (e: { state: unknown }) => void) => void listeners.add(f),
  removeEventListener: () => {},
})
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })
const memory = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
})

const { archiveWallet, logMessage, setDefaultWallet, updateAccount, useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { monthFlowAll, walletBalance, walletLabel, walletOf, walletsTotal } = await import('../../lib/wallets')
const { chatWallet, loadPickedWallet, savePickedWallet } = await import('../chat-logger/payFrom')
const { deleteWallet } = await import('./WalletDeleteModel')
const { walletRows } = await import('./WalletDetailRows')
const accountService = await import('../../services/accountService')

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 1000 })
const b = wallet({ id: 'b', kind: 'ewallet', type: 'e-Wallet', name: 'ใบบี', base_amount: 500, show_in_chat: false })
const fund = wallet({ id: 'fund', kind: 'invest', type: 'หุ้น', name: 'พอร์ต' })
let n = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`, user_id: 'u', tx_date: '2026-12-20T10:00:00', type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 300,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false,
  metadata: {}, created_at: '2026-12-20T10:00:00', ...over,
})
const today = new Date('2026-12-20T15:00:00')

const get = (id: string) => useData.getState().accounts.find((a) => a.id === id)!
const rows = () => useData.getState().transactions
const balance = (id: string) => walletBalance(get(id), rows())
const total = () => walletsTotal(useData.getState().accounts, rows())

beforeEach(() => {
  vi.mocked(accountService.archiveWallet).mockReset()
  vi.mocked(accountService.setDefaultWallet).mockReset()
  memory.clear()
  useData.setState({ accounts: [main, b, fund], transactions: [], cards: [], categories: [], user: { id: 'u' } as never, status: 'ready' })
  useUi.setState({ tab: 'cards', walletDetailId: null, chatWalletId: null, sheets: [], toast: null, today })
})

describe('deleting the default wallet', () => {
  it('default 1,000, B 500, 200 moved into B: B stays 700, the total goes from 1,500 to 700, B is the default', async () => {
    useData.setState({ transactions: [tx({ type: 'TRANSFER', amount: 200, to_account_id: 'b', metadata: { transfer: 'wallet' } })] })
    expect([balance('main'), balance('b'), total()]).toEqual([800, 700, 1500])
    expect(await deleteWallet('main')).toBe(true)
    expect([balance('b'), total()]).toEqual([700, 700])
    expect(get('b')).toMatchObject({ is_default: true, show_in_chat: true })
    expect(get('main')).toMatchObject({ is_default: false, archived_at: expect.any(String) })
    expect(accountService.archiveWallet).toHaveBeenCalledWith('main', expect.any(String))
    expect(useUi.getState().toast).toBe('ลบ “บัญชีหลัก” แล้ว · “ใบบี” เป็นบัญชีหลักแทน')
  })

  it('keeps B, the monthly flow and the names in the history, for every kind of row', async () => {
    const list = [
      tx({ type: 'INCOME', category: 'รายรับ', amount: 2000 }),
      tx({}),
      tx({ amount: 40, account_id: 'b' }),
      tx({ type: 'CARD_BILL_PAYMENT', amount: 250 }),
      tx({ type: 'TRANSFER', amount: 60, to_account_id: 'b', metadata: { transfer: 'wallet' } }),
      tx({ type: 'TRANSFER', amount: 20, account_id: 'b', to_account_id: 'main', metadata: { transfer: 'wallet' } }),
      tx({ type: 'TRANSFER', amount: 100, account_id: 'fund', metadata: { transfer: 'deposit' } }),
      tx({ type: 'TRANSFER', amount: 30, account_id: 'fund', metadata: { transfer: 'withdraw' } }),
      tx({ type: 'TRANSFER', amount: 9, account_id: null, metadata: { transfer: 'deposit' } }),
    ]
    useData.setState({ transactions: list })
    const before = { b: balance('b'), main: balance('main'), total: total(), flow: monthFlowAll(useData.getState().accounts, rows(), today) }
    const shown = list.map((t) => walletOf(t, useData.getState().accounts)?.id)
    await deleteWallet('main')
    expect(balance('b')).toBe(before.b)
    expect(total()).toBe(before.b)
    expect(monthFlowAll(useData.getState().accounts, rows(), today)).toEqual(before.flow)
    expect(rows().map((t) => walletOf(t, useData.getState().accounts)?.id)).toEqual(shown)
    expect(walletLabel(walletOf(rows()[1], useData.getState().accounts))).toBe('บัญชีหลัก (ลบแล้ว)')
    expect(walletRows(get('b'), rows(), useData.getState().accounts, [], 'all').map((r) => r.title).sort()).toEqual(['ข้าว', 'รับโอนจาก บัญชีหลัก', 'โอนไป บัญชีหลัก'])
  })

  it('counts new rows with no wallet, and the chat, into the new default', async () => {
    await deleteWallet('main')
    expect(chatWallet(useData.getState().accounts, useUi.getState().chatWalletId)?.id).toBe('b')
    await logMessage('ข้าว 40', [{ title: 'ข้าว', amount: 40, category: 'อาหาร' }], null)
    expect(balance('b')).toBe(460)
    expect(balance('main')).toBe(1000)
  })

  it('forgets the new default when it was the wallet picked in the chat, on this device too', async () => {
    useUi.setState({ chatWalletId: 'b' })
    savePickedWallet('b')
    await deleteWallet('main')
    expect(useUi.getState().chatWalletId).toBeNull()
    expect(loadPickedWallet()).toBeNull()
  })

  it('brings everything back when saving fails: rows, flags, the chat', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(accountService.archiveWallet).mockRejectedValueOnce(new Error('offline'))
    const list = [tx({}), tx({ type: 'TRANSFER', amount: 100, account_id: 'fund', metadata: { transfer: 'deposit' } })]
    useData.setState({ transactions: list })
    useUi.setState({ chatWalletId: 'b' })
    savePickedWallet('b')
    expect(await deleteWallet('main')).toBe(false)
    expect(rows()).toEqual(list)
    expect(useData.getState().accounts).toEqual([{ ...main, archived_at: null }, b, fund])
    expect([useUi.getState().chatWalletId, loadPickedWallet()]).toEqual(['b', 'b'])
    expect(useUi.getState().toast).toBe('บันทึกไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่')
  })

  it('is refused for the last wallet, by the store too', async () => {
    useData.setState({ accounts: [main, fund] })
    expect(await archiveWallet('main')).toBe(false)
    expect(useUi.getState().toast).toBe('ต้องมีอย่างน้อยหนึ่งบัญชี')
    expect(accountService.archiveWallet).not.toHaveBeenCalled()
    expect(get('main')).toBe(main)
  })
})

describe('setDefaultWallet', () => {
  it('A 1,000 with 300 spent in the chat, B 500: A 700, B 500, 1,200 in all, the row stays in A', async () => {
    useData.setState({ transactions: [tx({ id: 'rice' })] })
    expect(await setDefaultWallet('b')).toBe(true)
    expect([balance('main'), balance('b'), total()]).toEqual([700, 500, 1200])
    expect(rows()[0].account_id).toBe('main')
    expect(get('b')).toMatchObject({ is_default: true, show_in_chat: true })
    expect(get('main').is_default).toBe(false)
    expect(accountService.setDefaultWallet).toHaveBeenCalledWith('b')
    // What names no wallet from now on is B's.
    expect(walletOf(tx({}), useData.getState().accounts)?.id).toBe('b')
  })

  it('changes nothing for the default wallet', async () => {
    const before = useData.getState()
    expect(await setDefaultWallet('main')).toBe(true)
    expect(useData.getState().accounts).toBe(before.accounts)
    expect(accountService.setDefaultWallet).not.toHaveBeenCalled()
  })

  it('refuses an investment, a deleted wallet and one that is gone', async () => {
    useData.setState({ accounts: [main, b, fund, wallet({ id: 'old', archived_at: '2026-12-01T00:00:00Z' })] })
    for (const [id, toast] of [['fund', 'ตั้งเป็นบัญชีหลักไม่ได้'], ['old', 'ตั้งเป็นบัญชีหลักไม่ได้'], ['gone', 'ไม่พบกระเป๋านี้ อาจถูกลบไปแล้ว']]) {
      expect(await setDefaultWallet(id)).toBe(false)
      expect(useUi.getState().toast).toBe(toast)
    }
    expect(accountService.setDefaultWallet).not.toHaveBeenCalled()
    expect(get('main').is_default).toBe(true)
  })

  it('brings rows and flags back when saving fails', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(accountService.setDefaultWallet).mockRejectedValueOnce(new Error('offline'))
    const list = [tx({}), tx({ type: 'TRANSFER', amount: 100, account_id: 'fund', metadata: { transfer: 'withdraw' } })]
    useData.setState({ transactions: list })
    useUi.setState({ chatWalletId: 'b' })
    expect(await setDefaultWallet('b')).toBe(false)
    expect(rows()).toEqual(list)
    expect(useData.getState().accounts).toEqual([main, b, fund])
    expect(useUi.getState().chatWalletId).toBe('b')
  })

  it('forgets the wallet picked in the chat once it is the default', async () => {
    useUi.setState({ chatWalletId: 'b' })
    savePickedWallet('b')
    await setDefaultWallet('b')
    expect([useUi.getState().chatWalletId, loadPickedWallet()]).toEqual([null, null])
    expect(chatWallet(useData.getState().accounts, null)?.id).toBe('b')
  })
})

describe('JJ-40: a wallet switched out of the chat is forgotten as the pick', () => {
  const shown = { ...b, show_in_chat: true }
  const change = (showInChat: boolean) => updateAccount('b', { kind: 'ewallet', type: 'e-Wallet', name: 'ใบบี', institution: '', color: 0, showInChat })
  const pick = () => {
    useData.setState({ accounts: [main, shown, fund] })
    useUi.setState({ chatWalletId: 'b' })
    savePickedWallet('b')
  }

  it('clears the pick (store and device) once the switch-off is saved; switching on again does not select it', async () => {
    pick()
    expect(await change(false)).toBe(true)
    expect([useUi.getState().chatWalletId, loadPickedWallet()]).toEqual([null, null])
    await change(true)
    expect(chatWallet(useData.getState().accounts, useUi.getState().chatWalletId)?.id).toBe('main')
  })

  it('offline: the switch and the pick come back as before', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(accountService.updateAccount).mockRejectedValueOnce(new Error('offline'))
    pick()
    expect(await change(false)).toBe(false)
    expect(get('b').show_in_chat).toBe(true)
    expect([useUi.getState().chatWalletId, loadPickedWallet()]).toEqual(['b', 'b'])
    expect(chatWallet(useData.getState().accounts, 'b')?.id).toBe('b')
  })

  it('a hidden pick loaded from the device on startup (reload, or switched off on another device) falls back to the default', () => {
    useData.setState({ accounts: [main, b, fund] })
    savePickedWallet('b')
    useUi.setState({ chatWalletId: loadPickedWallet() })
    expect(useUi.getState().chatWalletId).toBe('b')
    expect(chatWallet(useData.getState().accounts, useUi.getState().chatWalletId)?.id).toBe('main')
  })

  it('saving other fields, or switching on, keeps the pick; switching off another wallet keeps it too', async () => {
    pick()
    await updateAccount('b', { kind: 'ewallet', type: 'e-Wallet', name: 'ชื่อใหม่', institution: '', color: 1 })
    expect([useUi.getState().chatWalletId, loadPickedWallet()]).toEqual(['b', 'b'])
    await updateAccount('b', { kind: 'ewallet', type: 'e-Wallet', name: 'ชื่อใหม่', institution: '', color: 1, showInChat: true })
    expect([useUi.getState().chatWalletId, loadPickedWallet()]).toEqual(['b', 'b'])
    useData.setState({ accounts: [main, { ...shown }, { ...fund, id: 'other', kind: 'ewallet', type: 'e-Wallet', show_in_chat: true }] })
    await updateAccount('other', { kind: 'ewallet', type: 'e-Wallet', name: 'อื่น', institution: '', color: 0, showInChat: false })
    expect([useUi.getState().chatWalletId, loadPickedWallet()]).toEqual(['b', 'b'])
  })

  it('hiding changes no balance or row', async () => {
    useData.setState({ transactions: [tx({ account_id: 'b' })] })
    pick()
    const before = [balance('b'), balance('main'), total()]
    await change(false)
    expect([balance('b'), balance('main'), total()]).toEqual(before)
    expect(rows()).toHaveLength(1)
  })
})

// Tester (JJ-38): what the user sees in every wallet, the chat and the investment, through the store.
describe('JJ-38 through the store: nothing the user sees moves', () => {
  const save = wallet({ id: 'save', kind: 'save', type: 'บัญชีเงินเก็บ', name: 'เงินเก็บ', base_amount: 0.5, sort_order: 2, show_in_chat: false })
  const list = () => [
    tx({ id: 'nov', tx_date: '2026-11-30T23:00:00', amount: 0.1, metadata: { message_id: 'm1' } }),
    tx({ id: 'inc', type: 'INCOME', category: 'รายรับ', amount: 2000.05, metadata: { message_id: 'm2' } }),
    tx({ id: 'bill', type: 'CARD_BILL_PAYMENT', amount: 250.25, card_id: 'card' }),
    tx({ id: 'mv', type: 'TRANSFER', amount: 60, to_account_id: 'b', metadata: { transfer: 'wallet' } }),
    tx({ id: 'back', type: 'TRANSFER', amount: 20, account_id: 'b', to_account_id: 'main', metadata: { transfer: 'wallet' } }),
    tx({ id: 'lost', type: 'TRANSFER', amount: 11, account_id: null, to_account_id: null, metadata: { transfer: 'wallet' } }),
    tx({ id: 'dep', type: 'TRANSFER', amount: 100, account_id: 'fund', metadata: { transfer: 'deposit' } }),
    tx({ id: 'wd', type: 'TRANSFER', amount: 30, account_id: 'fund', metadata: { transfer: 'withdraw' } }),
    tx({ id: 'gone', type: 'TRANSFER', amount: 9, account_id: null, metadata: { transfer: 'withdraw' } }),
    tx({ id: 'tosave', type: 'TRANSFER', amount: 5, account_id: 'save', metadata: { transfer: 'deposit' } }),
    tx({ id: 'jan', tx_date: '2027-01-01T00:05:00', amount: 12.34, account_id: 'save' }),
  ]
  const seen = async () => {
    const { accountBalance } = await import('../../lib/accounts')
    const { messageWalletBalances } = await import('../chat-logger/payFrom')
    const { accounts } = useData.getState()
    return {
      balances: Object.fromEntries(accounts.map((a) => [a.id, accountBalance(a, rows())])),
      history: accounts.filter((a) => a.kind !== 'invest').map((w) => [w.id, walletRows(w, rows(), accounts, [], 'all').map((r) => [r.tx.id, r.title, r.amount])]),
      flow: [new Date('2026-11-10'), today, new Date('2027-01-10')].map((d) => monthFlowAll(accounts, rows(), d)),
      chat: [...messageWalletBalances(rows(), accounts)].map(([id, m]) => [id, [...m]]),
      shownIn: rows().map((t) => walletOf(t, accounts)?.id ?? null),
      total: total(),
    }
  }

  beforeEach(() => useData.setState({ accounts: [main, b, save, fund], transactions: list() }))

  it('main -> b -> main -> save -> main: balances, history titles, monthly flow, chat balances and the investment stay', async () => {
    const before = await seen()
    for (const id of ['b', 'main', 'save', 'main']) {
      expect(await setDefaultWallet(id)).toBe(true)
      expect(useData.getState().accounts.filter((a) => a.is_default).map((a) => a.id)).toEqual([id])
      expect(await seen()).toEqual(before)
    }
    expect(accountService.setDefaultWallet).toHaveBeenCalledTimes(4)
  })

  it('a savings wallet made the default is shown in the chat, and the chat falls back to it', async () => {
    await setDefaultWallet('save')
    expect(get('save')).toMatchObject({ is_default: true, show_in_chat: true })
    expect(chatWallet(useData.getState().accounts, null)?.id).toBe('save')
  })

  it('deleting the default when only savings are left: savings becomes the default, the toast names it, balances stay', async () => {
    useData.setState({ accounts: [main, save, fund] })
    const before = await seen()
    expect(await deleteWallet('main')).toBe(true)
    expect(get('save')).toMatchObject({ is_default: true, show_in_chat: true })
    expect(useUi.getState().toast).toBe('ลบ “บัญชีหลัก” แล้ว · “เงินเก็บ” เป็นบัญชีหลักแทน')
    const after = await seen()
    expect(after.balances).toEqual(before.balances)
    expect(after.history).toEqual(before.history)
    expect(after.shownIn).toEqual(before.shownIn)
  })

  it('the wallet named as the next default is the one that becomes it, spending before savings in sort order', async () => {
    const { nextDefaultWallet } = await import('../../lib/wallets')
    const cash = wallet({ id: 'cash', kind: 'cash', type: 'เงินสด', name: 'เงินสด', sort_order: 5 })
    useData.setState({ accounts: [main, { ...save, sort_order: 1 }, cash, { ...b, sort_order: 9 }, fund] })
    const named = nextDefaultWallet(useData.getState().accounts, 'main')
    await deleteWallet('main')
    expect(named?.id).toBe('cash')
    expect(useData.getState().accounts.find((a) => a.is_default)?.id).toBe('cash')
  })

  it('after a failed switch the next switch still keeps every balance', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const before = await seen()
    vi.mocked(accountService.setDefaultWallet).mockRejectedValueOnce(new Error('offline'))
    expect(await setDefaultWallet('b')).toBe(false)
    expect(await seen()).toEqual(before)
    expect(await setDefaultWallet('b')).toBe(true)
    expect(await seen()).toEqual(before)
  })

  it('switching then deleting the old default keeps the new default and every other wallet', async () => {
    const before = await seen()
    await setDefaultWallet('b')
    expect(await deleteWallet('main')).toBe(true)
    // main was not the default any more: nothing moves, but archive_wallet still decides (JJ-47).
    expect(accountService.archiveWallet).toHaveBeenCalledWith('main', expect.any(String))
    expect(useUi.getState().toast).toBe('ลบ “บัญชีหลัก” แล้ว')
    const after = await seen()
    expect(after.balances).toEqual(before.balances)
    expect(after.total).toBe(Math.round((before.total - before.balances.main) * 100) / 100)
  })
})

// Switches sent before the ones before them are answered. The server runs them in order, so the store
// must end as the server does: one default, and rows with no wallet pinned to the default the server
// had when it switched (or left with no wallet if it never switched).
describe('JJ-38 queued switches', () => {
  const c = wallet({ id: 'c', kind: 'cash', type: 'เงินสด', name: 'ใบซี', base_amount: 0, sort_order: 3, show_in_chat: false })
  const defaults = () => useData.getState().accounts.filter((a) => a.is_default).map((a) => a.id)
  const balances = () => ({ main: balance('main'), b: balance('b'), c: balance('c'), total: total() })
  const rice = () => rows().find((t) => t.id === 'rice')!
  const saves = (...ok: boolean[]) => {
    for (const k of ok) {
      if (k) vi.mocked(accountService.setDefaultWallet).mockResolvedValueOnce()
      else vi.mocked(accountService.setDefaultWallet).mockRejectedValueOnce(new Error('offline'))
    }
  }

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    useData.setState({ accounts: [main, b, c, fund], transactions: [tx({ id: 'rice', amount: 300 })] })
  })

  it('main -> b (fails) then b -> c (saved): one default, c, and every balance as before', async () => {
    const before = balances()
    expect(before).toEqual({ main: 700, b: 500, c: 0, total: 1200 })
    saves(false, true)
    const first = setDefaultWallet('b')
    const second = setDefaultWallet('c')
    expect(await first).toBe(false)
    expect(await second).toBe(true)
    expect(defaults()).toEqual(['c'])
    expect(balances()).toEqual(before)
    // set_default_wallet('c') ran with main still the default there, so it pinned the row to main.
    expect(rice().account_id).toBe('main')
    expect(get('b').show_in_chat).toBe(false)
    expect(get('c').show_in_chat).toBe(true)
  })

  it('main -> b (saved) then b -> c (fails): b stays the default, the row stays pinned to main', async () => {
    const before = balances()
    saves(true, false)
    const first = setDefaultWallet('b')
    const second = setDefaultWallet('c')
    expect(await first).toBe(true)
    expect(await second).toBe(false)
    expect(defaults()).toEqual(['b'])
    expect(balances()).toEqual(before)
    expect(rice().account_id).toBe('main')
    expect(get('c').show_in_chat).toBe(false)
  })

  it('main -> b and b -> c both fail: main is the default again and the row names no wallet', async () => {
    const before = balances()
    saves(false, false)
    const first = setDefaultWallet('b')
    const second = setDefaultWallet('c')
    expect([await first, await second]).toEqual([false, false])
    expect(defaults()).toEqual(['main'])
    expect(balances()).toEqual(before)
    expect(rice().account_id).toBeNull()
    expect([get('b').show_in_chat, get('c').show_in_chat]).toEqual([false, false])
  })

  it('main -> b (fails) then b -> main (saved, nothing to do there): main, and the row names no wallet', async () => {
    const before = balances()
    saves(false, true)
    const first = setDefaultWallet('b')
    const second = setDefaultWallet('main')
    expect([await first, await second]).toEqual([false, true])
    expect(defaults()).toEqual(['main'])
    expect(balances()).toEqual(before)
    expect(rice().account_id).toBeNull()
    expect(get('b').show_in_chat).toBe(false)
  })

  it('a failed delete of the default, then a switch (saved): main is back, c is the default, every balance as before', async () => {
    const before = balances()
    vi.mocked(accountService.archiveWallet).mockRejectedValueOnce(new Error('offline'))
    saves(true)
    const removed = archiveWallet('main')
    expect(defaults()).toEqual(['b'])
    const switched = setDefaultWallet('c')
    expect([await removed, await switched]).toEqual([false, true])
    expect(defaults()).toEqual(['c'])
    expect(get('main').archived_at ?? null).toBeNull()
    expect(balances()).toEqual(before)
    expect(rice().account_id).toBe('main')
    expect([get('b').show_in_chat, get('c').show_in_chat]).toEqual([false, true])
  })

  it('a failed delete of the default, then a switch that fails too: main is the default again, nothing pinned', async () => {
    const before = balances()
    vi.mocked(accountService.archiveWallet).mockRejectedValueOnce(new Error('offline'))
    saves(false)
    const removed = archiveWallet('main')
    const switched = setDefaultWallet('c')
    expect([await removed, await switched]).toEqual([false, false])
    expect(defaults()).toEqual(['main'])
    expect(get('main').archived_at ?? null).toBeNull()
    expect(balances()).toEqual(before)
    expect(rice().account_id).toBeNull()
  })

  it('a failed switch, then deleting the wallet it made the default: that wallet just goes, main stays the default', async () => {
    saves(false)
    const switched = setDefaultWallet('b')
    const removed = archiveWallet('b')
    expect([await switched, await removed]).toEqual([false, true])
    expect(defaults()).toEqual(['main'])
    expect(get('b').archived_at).toEqual(expect.any(String))
    expect(rice().account_id).toBeNull()
    expect([balance('main'), balance('c'), total()]).toEqual([700, 0, 700])
  })

  it('archive_wallet picking another next default than the store did: the store follows the server', async () => {
    const before = balances()
    vi.mocked(accountService.archiveWallet).mockResolvedValueOnce('c')
    expect(await archiveWallet('main')).toBe(true)
    expect(defaults()).toEqual(['c'])
    expect(get('main').archived_at).toEqual(expect.any(String))
    expect(rice().account_id).toBe('main')
    expect([get('b').show_in_chat, get('c').show_in_chat]).toEqual([false, true])
    expect([balance('b'), balance('c'), total()]).toEqual([before.b, before.c, before.b + before.c])
  })
})

// JJ-47: follow-ups to JJ-38 found in review. Same wallets as above: main (default), b, c, an investment.
describe('JJ-47 queued switch edges', () => {
  const c = wallet({ id: 'c', kind: 'cash', type: 'เงินสด', name: 'ใบซี', base_amount: 0, sort_order: 3, show_in_chat: false })
  const defaults = () => useData.getState().accounts.filter((a) => a.is_default).map((a) => a.id)
  const active = () => useData.getState().accounts.filter((a) => a.kind !== 'invest' && !a.archived_at).map((a) => a.id)
  const row = (id: string) => rows().find((t) => t.id === id)!
  /** A save that answers only when told to. */
  const later = <T,>() => {
    let answer!: (v: T) => void
    let fail!: (e: Error) => void
    const promise = new Promise<T>((ok, no) => ((answer = ok), (fail = no)))
    return { promise, answer, fail }
  }
  const flush = () => new Promise((r) => setTimeout(r, 0))

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    useData.setState({ accounts: [main, b, c, fund], transactions: [tx({ id: 'rice', amount: 300 })] })
  })

  it('a switch that moved nothing in one replay keeps its rows: a second replay pins them as the server does', async () => {
    // main -> c fails; main is deleted (the store guesses b next); a row is added; c -> b.
    // The server: main stays, archive_wallet picks c (not b) and pins rice to main, then c -> b pins the new row to c.
    vi.mocked(accountService.setDefaultWallet).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce()
    vi.mocked(accountService.archiveWallet).mockResolvedValueOnce('c')
    const first = setDefaultWallet('c')
    const removed = archiveWallet('main')
    useData.setState((d) => ({ transactions: [...d.transactions, tx({ id: 'tea', amount: 40 })] }))
    const before = { b: balance('b'), c: balance('c') }
    const second = setDefaultWallet('b')
    expect([await first, await removed, await second]).toEqual([false, true, true])
    expect(defaults()).toEqual(['b'])
    expect(row('rice').account_id).toBe('main')
    expect(row('tea').account_id).toBe('c')
    expect({ b: balance('b'), c: balance('c') }).toEqual(before)
  })

  it('a save that fails after sign-out drops only that user\'s switches: the new user\'s failed switch is still taken back', async () => {
    const old = later<void>()
    vi.mocked(accountService.setDefaultWallet).mockReturnValueOnce(old.promise).mockRejectedValueOnce(new Error('offline'))
    const first = setDefaultWallet('b')
    const v1 = wallet({ id: 'v1', user_id: 'v', is_default: true, sort_order: 0, base_amount: 100 })
    const v2 = wallet({ id: 'v2', user_id: 'v', sort_order: 1, show_in_chat: false })
    useData.setState({ user: { id: 'v' } as never, accounts: [v1, v2], transactions: [tx({ id: 'mine', user_id: 'v', amount: 30 })] })
    const balances = () => [balance('v1'), balance('v2')]
    const before = balances()
    const second = setDefaultWallet('v2')
    old.fail(new Error('offline'))
    expect([await first, await second]).toEqual([false, false])
    expect(defaults()).toEqual(['v1'])
    expect(get('v2').show_in_chat).toBe(false)
    expect(row('mine').account_id).toBeNull()
    expect(balances()).toEqual(before)
  })

  it('archive_wallet answering after sign-out does not touch the next user\'s default', async () => {
    const answer = later<string | null>()
    vi.mocked(accountService.archiveWallet).mockReturnValueOnce(answer.promise)
    const removed = archiveWallet('main')
    const v1 = wallet({ id: 'v1', user_id: 'v', is_default: true, sort_order: 0 })
    const v2 = wallet({ id: 'v2', user_id: 'v', sort_order: 1 })
    useData.setState({ user: { id: 'v' } as never, accounts: [v1, v2], transactions: [] })
    // The server picked another wallet than the store guessed: the store would follow it, but not for v.
    answer.answer('c')
    expect(await removed).toBe(true)
    expect(defaults()).toEqual(['v1'])
    // The next switch of v starts clean.
    vi.mocked(accountService.setDefaultWallet).mockRejectedValueOnce(new Error('offline'))
    expect(await setDefaultWallet('v2')).toBe(false)
    expect(defaults()).toEqual(['v1'])
  })

  it('deleting the old default while the switch away from it fails goes through archive_wallet: no archived default, one toast', async () => {
    const switching = later<void>()
    const removing = later<string | null>()
    vi.mocked(accountService.setDefaultWallet).mockReturnValueOnce(switching.promise)
    vi.mocked(accountService.archiveWallet).mockReturnValueOnce(removing.promise)
    const before = { b: balance('b'), c: balance('c') }
    const switched = setDefaultWallet('b')
    const removed = archiveWallet('main')
    switching.fail(new Error('offline'))
    expect(await switched).toBe(false)
    // Replayed as the server will run it: main was the default there, so deleting it moves the default.
    expect(defaults()).toEqual(['b'])
    expect(get('main').archived_at).toEqual(expect.any(String))
    expect(row('rice').account_id).toBe('main')
    removing.answer('b')
    expect(await removed).toBe(true)
    await flush()
    expect(accountService.archiveWallet).toHaveBeenCalledWith('main', expect.any(String))
    expect(defaults()).toEqual(['b'])
    expect(get('b').show_in_chat).toBe(true)
    expect({ b: balance('b'), c: balance('c') }).toEqual(before)
    expect(useUi.getState().toast).toBe('บันทึกไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่')
  })

  it('the same, with archive_wallet picking c: the store follows the server', async () => {
    vi.mocked(accountService.setDefaultWallet).mockRejectedValueOnce(new Error('offline'))
    vi.mocked(accountService.archiveWallet).mockResolvedValueOnce('c')
    const before = { b: balance('b'), c: balance('c') }
    expect(await Promise.all([setDefaultWallet('b'), archiveWallet('main')])).toEqual([false, true])
    expect(defaults()).toEqual(['c'])
    expect(row('rice').account_id).toBe('main')
    expect([get('b').show_in_chat, get('c').show_in_chat]).toEqual([false, true])
    expect({ b: balance('b'), c: balance('c') }).toEqual(before)
  })

  // main -> b, then delete main, each saved or not; when main is the default on the server, archive_wallet returns b.
  it.each([
    [true, true],
    [true, false],
    [false, true],
    [false, false],
  ])('switch saved %s, delete saved %s: one default, never a deleted one, every balance as before', async (switchOk, deleteOk) => {
    if (switchOk) vi.mocked(accountService.setDefaultWallet).mockResolvedValueOnce()
    else vi.mocked(accountService.setDefaultWallet).mockRejectedValueOnce(new Error('offline'))
    if (deleteOk) vi.mocked(accountService.archiveWallet).mockResolvedValueOnce(switchOk ? null : 'b')
    else vi.mocked(accountService.archiveWallet).mockRejectedValueOnce(new Error('offline'))
    const before: Record<string, number> = { main: balance('main'), b: balance('b'), c: balance('c') }
    expect(await Promise.all([setDefaultWallet('b'), archiveWallet('main')])).toEqual([switchOk, deleteOk])
    const [one, ...more] = defaults()
    expect(more).toEqual([])
    expect(active()).toContain(one)
    expect(one).toBe(switchOk || deleteOk ? 'b' : 'main')
    expect(active().includes('main')).toBe(!deleteOk)
    for (const id of active()) expect(balance(id)).toBe(before[id])
    expect(row('rice').account_id).toBe(switchOk || deleteOk ? 'main' : null)
  })
})
