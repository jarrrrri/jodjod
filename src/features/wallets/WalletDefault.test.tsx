// JJ-38: deleting the default wallet, and setDefaultWallet, from the store to the sheet. All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Transaction } from '../../types/database'

// Nothing is saved anywhere: the services only record what they were given.
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/accountService', () => ({
  addAccount: vi.fn(), deleteAccount: vi.fn(), updateAccount: vi.fn(), archiveAccount: vi.fn(), archiveWallet: vi.fn(), setDefaultWallet: vi.fn(), listAccounts: vi.fn(async () => []),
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

const { archiveWallet, logMessage, setDefaultWallet, useData } = await import('../../store/data')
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
  vi.mocked(accountService.archiveAccount).mockReset()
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
    expect(accountService.archiveAccount).not.toHaveBeenCalled()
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
