import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ParsedItem } from '../lib/multiParser'
import type { Account } from '../types/database'

// Nothing is saved anywhere: the services only record what they were given.
vi.mock('../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../services/accountService', () => ({ addAccount: vi.fn(async () => {}), deleteAccount: vi.fn(async () => {}), updateAccount: vi.fn(async () => {}), listAccounts: vi.fn(async () => []) }))
vi.mock('../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)

const accountService = await import('../services/accountService')
const { addWallet, deleteAccount, logMessage, recordWalletExpense, recordWalletIncome, recordWalletTransfer, startSession, useData, whenSaved } = await import('./data')
const { useUi } = await import('./ui')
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

  it('does not move money into or out of an investment', async () => {
    useData.setState({ accounts: [main, ew, wallet({ id: 'fund', kind: 'invest', type: 'หุ้น', name: 'พอร์ต' })] })
    expect(await recordWalletTransfer('ew', 'fund', 100)).toBe(false)
    expect(await recordWalletTransfer('fund', 'ew', 100)).toBe(false)
    expect(useData.getState().transactions).toEqual([])
  })

  it('still deletes the last investment: the one-wallet rule (JJ-37) is for wallets only', async () => {
    useData.setState({ accounts: [main, wallet({ id: 'fund', kind: 'invest', type: 'หุ้น', name: 'พอร์ต' })] })
    expect(await deleteAccount('fund')).toBe(true)
    // JJ-82: hidden, not removed.
    expect(useData.getState().accounts.map((a) => [a.id, a.archived_at != null])).toEqual([['main', false], ['fund', true]])
  })

  it('never deletes the default wallet', async () => {
    expect(await deleteAccount('main')).toBe(false)
    expect(useData.getState().accounts).toContain(main)
  })

  it('keeps both ends of transfers when an account is deleted (JJ-82)', async () => {
    await recordWalletTransfer('ew', 'save', 100)
    await recordWalletTransfer('save', 'ew', 50)
    await deleteAccount('save')
    await whenSaved()
    expect(useData.getState().transactions.map((t) => [t.account_id, t.to_account_id])).toEqual([
      ['ew', 'save'],
      ['save', 'ew'],
    ])
    expect(useData.getState().accounts.find((a) => a.id === 'save')?.archived_at).toBeTruthy()
    expect(accountService.deleteAccount).toHaveBeenCalledWith('save', expect.any(String))
  })
})

// ---- Edge cases (tester) ---------------------------------------------------------------------------------

describe('logMessage and wallets, edges', () => {
  const food: ParsedItem = { title: 'ข้าว', amount: 40.5, category: 'อาหาร' }
  const cardFor = () => useData.setState({ cards: [{ id: 'c1', card_name: 'บัตร' } as never] })

  it('puts the wallet on every cash or transfer item of a message, and only those', async () => {
    await logMessage('หลายอย่าง', [food, { ...food, title: 'น้ำ', amount: 15 }], null, new Date(), {}, 'ew')
    expect(useData.getState().transactions.map((t) => [t.payment_method, t.account_id])).toEqual([
      ['CASH_TRANSFER', 'ew'],
      ['CASH_TRANSFER', 'ew'],
    ])
  })
  it('leaves account_id null on card items even with a wallet picked', async () => {
    cardFor()
    await logMessage('บัตร', [food], 'c1', new Date(), {}, 'ew')
    const [t] = useData.getState().transactions
    expect(t).toMatchObject({ payment_method: 'CREDIT_CARD', card_id: 'c1', account_id: null })
  })
  it('puts income in the wallet picked, even when a card is picked: income is never on a card', async () => {
    cardFor()
    await logMessage('เงินเดือน', [{ title: 'เงินเดือน', amount: 100, category: 'รายรับ' } as ParsedItem], 'c1', new Date(), {}, 'ew')
    const [t] = useData.getState().transactions
    expect(t).toMatchObject({ type: 'INCOME', payment_method: 'CASH_TRANSFER', card_id: null, account_id: 'ew' })
  })
  it('is the default wallet’s (null) without a walletId, with null, and the rows count for main', async () => {
    await logMessage('a', [food], null)
    await logMessage('b', [food], null, new Date(), {}, null)
    const { transactions } = useData.getState()
    expect(transactions.map((t) => t.account_id)).toEqual([null, null])
    expect(walletBalance(main, transactions)).toBe(-81)
    expect(walletBalance(ew, transactions)).toBe(0)
  })
  it('does not write to_account_id for a plain message', async () => {
    await logMessage('a', [food], null, new Date(), {}, 'ew')
    expect(useData.getState().transactions[0].to_account_id ?? null).toBeNull()
  })
  it('keeps the voice and ai flags next to the wallet', async () => {
    await logMessage('a', [food], null, new Date(), { voice: true }, 'ew')
    expect(useData.getState().transactions[0]).toMatchObject({ account_id: 'ew', metadata: { voice: true } })
  })
})

describe('wallet actions, edges', () => {
  it('moves satang between wallets and the two balances add to zero', async () => {
    await recordWalletTransfer('ew', 'save', 10.05)
    const { transactions } = useData.getState()
    expect(walletBalance(ew, transactions) + walletBalance(saved, transactions)).toBe(0)
    expect(transactions[0].amount).toBe(10.05)
  })
  it('refuses a wallet that is not there, on either side', async () => {
    expect(await recordWalletTransfer('gone', 'main', 10)).toBe(false)
    expect(await recordWalletTransfer('main', 'gone', 10)).toBe(false)
    expect(useData.getState().transactions).toEqual([])
  })
  it('records income and expense with the wallet and the trimmed title', async () => {
    await recordWalletIncome('save', 0.01, '  ดอกเบี้ย ')
    await recordWalletExpense('main', 99.99, ' กาแฟ ', { category: 'อาหาร', category_id: null })
    const [i, e] = useData.getState().transactions
    expect(i).toMatchObject({ type: 'INCOME', item_title: 'ดอกเบี้ย', amount: 0.01, account_id: 'save', payment_method: 'CASH_TRANSFER' })
    expect(e).toMatchObject({ type: 'EXPENSE', item_title: 'กาแฟ', amount: 99.99, account_id: 'main', card_id: null })
  })
  it('adds a wallet to the end of the right group, and never as the default', async () => {
    await addWallet({ kind: 'bank', name: 'ธนาคาร', base: -50.5 })
    const added = useData.getState().accounts.at(-1)!
    expect(added).toMatchObject({ kind: 'bank', is_default: false, base_amount: -50.5, sort_order: 5, color: 0, show_in_chat: true })
    expect(useData.getState().accounts.filter((a) => a.is_default)).toHaveLength(1)
  })
  it('adds the first wallet of a group with sort_order 1 when the group is empty', async () => {
    useData.setState({ accounts: [main] })
    await addWallet({ kind: 'save', name: 'ออม', base: 0 })
    expect(useData.getState().accounts.at(-1)!.sort_order).toBe(1)
  })
  it('lets a typed color and showInChat win over the defaults of the kind', async () => {
    await addWallet({ kind: 'save', name: 'ออม2', base: 0, color: 5, showInChat: true })
    expect(useData.getState().accounts.at(-1)).toMatchObject({ color: 5, show_in_chat: true })
  })
})

describe('deleteAccount, edges', () => {
  it('refuses the default wallet and leaves rows and accounts alone', async () => {
    useData.setState({ transactions: [{ id: 't1', account_id: 'main', to_account_id: 'ew' } as never] })
    vi.mocked(accountService.deleteAccount).mockClear()
    expect(await deleteAccount('main')).toBe(false)
    expect(accountService.deleteAccount).not.toHaveBeenCalled()
    expect(useData.getState().accounts.map((a) => a.id)).toEqual(['main', 'ew', 'save'])
    expect(useData.getState().transactions[0]).toMatchObject({ account_id: 'main', to_account_id: 'ew' })
  })
  it('refuses an account that is not there', async () => {
    expect(await deleteAccount('gone')).toBe(false)
  })
  it('keeps the money of the other side: a wallet deleted from the middle of a chain', async () => {
    await recordWalletTransfer('main', 'ew', 100)
    await recordWalletTransfer('ew', 'save', 40)
    await deleteAccount('ew')
    await whenSaved()
    const { transactions, accounts } = useData.getState()
    expect(transactions.map((t) => [t.account_id, t.to_account_id])).toEqual([
      ['main', 'ew'],
      ['ew', 'save'],
    ])
    expect(accounts.map((a) => [a.id, a.archived_at != null])).toEqual([['main', false], ['ew', true], ['save', false]])
  })
  it('puts both ends back when saving fails', async () => {
    await recordWalletTransfer('ew', 'save', 100)
    await recordWalletTransfer('save', 'ew', 30)
    vi.mocked(accountService.deleteAccount).mockRejectedValueOnce(new Error('offline'))
    await deleteAccount('save')
    await whenSaved()
    expect(useData.getState().accounts.find((a) => a.id === 'save')?.archived_at ?? null).toBeNull()
    expect(useData.getState().transactions.map((t) => [t.account_id, t.to_account_id])).toEqual([
      ['ew', 'save'],
      ['save', 'ew'],
    ])
  })
  it('a transfer from a wallet to itself keeps both ends (JJ-82)', async () => {
    useData.setState({ transactions: [{ id: 't1', account_id: 'ew', to_account_id: 'ew' } as never] })
    await deleteAccount('ew')
    expect(useData.getState().transactions[0]).toMatchObject({ account_id: 'ew', to_account_id: 'ew' })
  })
})

describe('startSession', () => {
  it('clears the picked and shown wallets when another user signs in without logging out', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    useUi.setState({ tab: 'cards', walletDetailId: 'ew', chatWalletId: 'ew' })
    // Loading B fails here (no storage in the test); the wallets of A are gone either way.
    await startSession({ id: 'b' } as never)
    expect(useUi.getState()).toMatchObject({ walletDetailId: null, chatWalletId: null, tab: 'cards' })
  })
  it('resets the accounts tab to the wallet list on logout', async () => {
    useUi.setState({ accountTab: 'invest', walletDetailId: 'ew', chatWalletId: 'ew' })
    await startSession(null)
    expect(useUi.getState()).toMatchObject({ accountTab: 'wallets', walletDetailId: null, chatWalletId: null })
  })
})
