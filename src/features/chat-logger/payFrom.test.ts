import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Transaction } from '../../types/database'

// Nothing is saved anywhere: the services only record what they were given.
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/accountService', () => ({ addAccount: vi.fn(async () => {}), deleteAccount: vi.fn(async () => {}), updateAccount: vi.fn(async () => {}), listAccounts: vi.fn(async () => []) }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)

const { useData } = await import('../../store/data')
const { walletBalance } = await import('../../lib/wallets')
const { amountLabel, cashSpent, chatWallet, chatWallets, checkChatSpend, saveChatMessage, signedAmount, walletBalanceAt, walletsOfItems } = await import('./payFrom')

// Made-up wallets and amounts.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 1000 })
const ew = wallet({ id: 'ew', kind: 'ewallet', name: 'วอลเล็ต', sort_order: 4, base_amount: 300 })
const pocket = wallet({ id: 'cash', kind: 'cash', name: 'เงินสด', sort_order: 2, base_amount: 0, show_in_chat: false })
const saved = wallet({ id: 'save', kind: 'save', type: 'ออมทรัพย์', name: 'เงินเก็บ', sort_order: 9, base_amount: 5000, show_in_chat: true })
const fund = wallet({ id: 'fund', kind: 'invest', type: 'กองทุนรวม', name: 'กองทุน', sort_order: 10 })
const accounts = [main, ew, pocket, saved, fund]

const tx = (over: Partial<Transaction>): Transaction => ({
  id: crypto.randomUUID(), user_id: 'u', item_title: 'x', amount: 0, category: 'อาหาร', category_id: null, type: 'EXPENSE', payment_method: 'CASH_TRANSFER',
  card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, tx_date: '2026-12-01T10:00:00.000Z', is_edited: false, metadata: {}, created_at: '', ...over,
} as Transaction)

const food = (amount: number) => ({ title: 'ข้าว', amount, category: 'อาหาร' as const })
const pay = (amount: number) => ({ title: 'เงินเดือน', amount, category: 'รายรับ' as const })

beforeEach(() => {
  useData.setState({ accounts, transactions: [], cards: [{ id: 'c1', card_name: 'บัตร' } as never], user: { id: 'u' } as never, status: 'ready' })
})

describe('picking a wallet', () => {
  it('uses the default wallet at first, and when the wallet picked is gone or is not a wallet', () => {
    expect(chatWallet(accounts, null)?.id).toBe('main')
    expect(chatWallet(accounts, 'ew')?.id).toBe('ew')
    expect(chatWallet(accounts, 'deleted')?.id).toBe('main')
    expect(chatWallet(accounts, 'fund')?.id).toBe('main')
    expect(chatWallet([], null)).toBeUndefined()
  })

  it('shows wallets set to show in the chat, spending first, and the one picked even if hidden', () => {
    expect(chatWallets(accounts, main).map((w) => w.id)).toEqual(['main', 'ew', 'save'])
    expect(chatWallets(accounts, pocket).map((w) => w.id)).toEqual(['main', 'cash', 'ew', 'save'])
  })
})

describe('checking the wallet holds enough', () => {
  it('counts only the money going out', () => {
    expect(cashSpent([food(40), pay(1000), food(65.5)])).toBe(105.5)
    expect(cashSpent([pay(1000)])).toBe(0)
  })

  it('stops a message that spends more than the wallet holds', () => {
    expect(checkChatSpend(ew, [food(200), food(100)], [])).toEqual({ status: 'ok' })
    expect(checkChatSpend(ew, [food(200), food(101)], [])).toEqual({ status: 'short', message: 'ยอดใน วอลเล็ต มีแค่ ฿300 เลือกกระเป๋าอื่น หรือเติมเงินก่อน' })
  })

  it('lets a wallet already below zero spend, with a warning, and never stops income', () => {
    const below = wallet({ id: 'b', name: 'บัญชีหลัก', is_default: true, base_amount: 0 })
    const rows = [tx({ amount: 50 })]
    const check = checkChatSpend(below, [food(10)], rows)
    expect(check.status).toBe('negative')
    expect(check).toMatchObject({ message: expect.stringContaining('ติดลบอยู่ ฿50') })
    expect(checkChatSpend(below, [pay(10)], rows)).toEqual({ status: 'ok' })
    expect(checkChatSpend(wallet({ id: 'z', base_amount: 0 }), [pay(10)], [])).toEqual({ status: 'ok' })
  })
})

describe('saving a chat message', () => {
  it('takes it out of wallet B only', async () => {
    const { saved: ok, check } = await saveChatMessage('ข้าว 40, กาแฟ 60', [food(40), { title: 'กาแฟ', amount: 60, category: 'อาหาร' }], { cardId: null, walletId: 'ew' }, new Date(), {})
    expect(ok).toBe(true)
    expect(check).toEqual({ status: 'ok' })
    const { transactions } = useData.getState()
    expect(transactions.map((t) => [t.payment_method, t.account_id])).toEqual([
      ['CASH_TRANSFER', 'ew'],
      ['CASH_TRANSFER', 'ew'],
    ])
    expect(walletBalance(ew, transactions)).toBe(200)
    expect(walletBalance(main, transactions)).toBe(1000)
  })

  it('puts income into the wallet picked', async () => {
    await saveChatMessage('เงินเดือน 500', [pay(500)], { cardId: null, walletId: 'ew' }, new Date(), {})
    const [row] = useData.getState().transactions
    expect([row.type, row.account_id]).toEqual(['INCOME', 'ew'])
  })

  it('saves into the default wallet when none was picked', async () => {
    await saveChatMessage('ข้าว 40', [food(40)], { cardId: null, walletId: null }, new Date(), {})
    const { transactions } = useData.getState()
    expect(transactions[0].account_id).toBe('main')
    expect(walletBalance(main, transactions)).toBe(960)
  })

  it('does not save when the wallet is short, and says how much it holds', async () => {
    const { saved: ok, check } = await saveChatMessage('ข้าว 301', [food(301)], { cardId: null, walletId: 'ew' }, new Date(), {})
    expect(ok).toBe(false)
    expect(check).toEqual({ status: 'short', message: 'ยอดใน วอลเล็ต มีแค่ ฿300 เลือกกระเป๋าอื่น หรือเติมเงินก่อน' })
    expect(useData.getState().transactions).toEqual([])
  })

  it('charges a card as before, whatever wallet was picked, without checking the wallet', async () => {
    const { saved: ok } = await saveChatMessage('ทีวี 9000', [{ title: 'ทีวี', amount: 9000, category: 'ช้อปปิ้ง' }], { cardId: 'c1', walletId: 'ew' }, new Date(), {})
    expect(ok).toBe(true)
    const [row] = useData.getState().transactions
    expect([row.payment_method, row.card_id, row.account_id]).toEqual(['CREDIT_CARD', 'c1', null])
  })
})

describe('showing a message', () => {
  it('shows a move between wallets as the amount moved, not +฿0', () => {
    const move = tx({ type: 'TRANSFER', amount: 1500, account_id: 'main', to_account_id: 'ew', metadata: { transfer: 'wallet' } })
    expect(amountLabel(move)).toBe('฿1,500')
    expect(signedAmount(move)).toBe(0)
    expect(Object.is(signedAmount(move), -0)).toBe(false)
  })

  it('keeps the signs of everything else', () => {
    expect(amountLabel(tx({ amount: 40 }))).toBe('−฿40')
    expect(amountLabel(tx({ type: 'INCOME', amount: 40 }))).toBe('+฿40')
    expect(amountLabel(tx({ type: 'TRANSFER', amount: 40, account_id: 'save', metadata: { transfer: 'deposit' } }))).toBe('−฿40')
    expect(amountLabel(tx({ type: 'TRANSFER', amount: 40, account_id: 'save', metadata: { transfer: 'withdraw' } }))).toBe('+฿40')
  })

  it('names each wallet a message was paid from once, and none for card items', () => {
    const items = [tx({ account_id: 'ew' }), tx({ account_id: 'ew' }), tx({ account_id: null }), tx({ payment_method: 'CREDIT_CARD', card_id: 'c1' })]
    expect(walletsOfItems(items, accounts).map((w) => w.id)).toEqual(['ew', 'main'])
    expect(walletsOfItems([tx({ payment_method: 'CREDIT_CARD', card_id: 'c1' })], accounts)).toEqual([])
  })

  it('shows what the wallet held just after the message', () => {
    const rows = [tx({ account_id: 'ew', amount: 100, tx_date: '2026-12-01T10:00:00.000Z' }), tx({ account_id: 'ew', amount: 50, tx_date: '2026-12-02T10:00:00.000Z' })]
    expect(walletBalanceAt(ew, rows, new Date('2026-12-01T10:00:00.000Z'))).toBe(200)
    expect(walletBalanceAt(ew, rows, new Date('2026-12-02T10:00:00.000Z'))).toBe(150)
  })
})
