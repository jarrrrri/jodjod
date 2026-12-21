import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account } from '../types/database'

// Nothing is saved anywhere: the services only record what they were given.
vi.mock('../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../services/accountService', () => ({ addAccount: vi.fn(async () => {}), deleteAccount: vi.fn(async () => {}), updateAccount: vi.fn(async () => {}), listAccounts: vi.fn(async () => []) }))
vi.mock('../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)

const { addWallet, deleteAccount, logMessage, recordWalletExpense, recordWalletIncome, recordWalletTransfer, useData, whenSaved } = await import('./data')
const { walletBalance } = await import('../lib/wallets')

// Made-up wallets.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0 })
const ew = wallet({ id: 'ew', kind: 'ewallet', name: 'วอลเล็ต', sort_order: 4 })
const saved = wallet({ id: 'save', kind: 'save', type: 'ออมทรัพย์', name: 'เงินเก็บ', sort_order: 9 })

beforeEach(() => {
  useData.setState({ accounts: [main, ew, saved], transactions: [], cards: [], user: { id: 'u' } as never, status: 'ready' })
})

describe('wallet actions', () => {
  it('adds a wallet at the end of its group, with the defaults of its kind', async () => {
    await addWallet({ kind: 'cash', name: ' เงินสด ', base: 500 })
    await addWallet({ kind: 'save', name: 'ฉุกเฉิน', base: 0 })
    const [cash, rainy] = useData.getState().accounts.slice(3)
    expect(cash).toMatchObject({ kind: 'cash', type: 'เงินสด', name: 'เงินสด', base_amount: 500, sort_order: 5, color: 2, show_in_chat: true, is_default: false })
    expect(rainy).toMatchObject({ kind: 'save', type: 'ออมทรัพย์', sort_order: 10, color: 3, show_in_chat: false })
  })

  it('records money in, money out and transfers of today', async () => {
    await recordWalletIncome('ew', 1000, 'เงินคืน')
    await recordWalletExpense('ew', 300, 'ข้าว', { category: 'อาหาร', category_id: null })
    expect(await recordWalletTransfer('ew', 'main', 200)).toBe(true)
    expect(await recordWalletTransfer('ew', 'ew', 200)).toBe(false)
    const { transactions } = useData.getState()
    expect(transactions.map((t) => [t.type, t.account_id, t.to_account_id ?? null, t.metadata.transfer ?? null])).toEqual([
      ['INCOME', 'ew', null, null],
      ['EXPENSE', 'ew', null, null],
      ['TRANSFER', 'ew', 'main', 'wallet'],
    ])
    expect(transactions[2].item_title).toBe('โอนจาก วอลเล็ต ไป บัญชีหลัก')
    expect(new Date(transactions[0].tx_date).toDateString()).toBe(new Date().toDateString())
    expect(walletBalance(ew, transactions)).toBe(500)
    expect(walletBalance(main, transactions)).toBe(200)
  })

  it('logs a chat message into the wallet picked, but not card items', async () => {
    useData.setState({ cards: [{ id: 'c1', card_name: 'บัตร' } as never] })
    await logMessage('ข้าว 40', [{ title: 'ข้าว', amount: 40, category: 'อาหาร' }], null, new Date(), {}, 'ew')
    await logMessage('ข้าว 40', [{ title: 'ข้าว', amount: 40, category: 'อาหาร' }], 'c1', new Date(), {}, 'ew')
    await logMessage('ข้าว 40', [{ title: 'ข้าว', amount: 40, category: 'อาหาร' }], null)
    expect(useData.getState().transactions.map((t) => t.account_id)).toEqual(['ew', null, null])
  })

  it('never deletes the default wallet', async () => {
    expect(await deleteAccount('main')).toBe(false)
    expect(useData.getState().accounts).toContain(main)
  })

  it('unlinks both ends of transfers when a wallet is deleted', async () => {
    await recordWalletTransfer('ew', 'save', 100)
    await recordWalletTransfer('save', 'ew', 50)
    await deleteAccount('save')
    await whenSaved()
    expect(useData.getState().transactions.map((t) => [t.account_id, t.to_account_id])).toEqual([
      ['ew', null],
      [null, 'ew'],
    ])
  })
})
