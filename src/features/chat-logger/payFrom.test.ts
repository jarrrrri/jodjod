import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Transaction } from '../../types/database'

// Nothing is saved anywhere: the services only record what they were given.
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/accountService', () => ({ addAccount: vi.fn(async () => {}), deleteAccount: vi.fn(async () => {}), updateAccount: vi.fn(async () => {}), listAccounts: vi.fn(async () => []) }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)

const { useData } = await import('../../store/data')
const { walletBalance } = await import('../../lib/wallets')
const { amountLabel, cashSpent, chatWallet, chatWallets, checkChatSpend, messageWalletBalances, saveChatMessage, signedAmount, walletBalanceAt, walletsOfItems } = await import('./payFrom')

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

  it('JJ-40: a picked wallet set to not show in the chat counts as not picked; the default wallet stays even when hidden', () => {
    expect(chatWallet(accounts, 'cash')?.id).toBe('main')
    const hiddenMain = accounts.map((a) => (a.id === 'main' ? { ...a, show_in_chat: false } : a))
    expect(chatWallet(hiddenMain, 'main')?.id).toBe('main')
    expect(chatWallets(hiddenMain, chatWallet(hiddenMain, null)).map((w) => w.id)).toEqual(['main', 'ew', 'save'])
  })

  it('JJ-40: the next message is saved to the default wallet, not the hidden one picked', async () => {
    const { addTransactions } = await import('../../services/transactionService')
    vi.mocked(addTransactions).mockClear()
    await saveChatMessage('ข้าว 40', [food(40)], { cardId: null, walletId: 'cash' }, new Date(), {})
    expect(vi.mocked(addTransactions).mock.calls[0][0][0].account_id).toBe('main')
  })

  it('saves to a wallet hidden from the chat when it was picked for this one save', async () => {
    const { addTransactions } = await import('../../services/transactionService')
    vi.mocked(addTransactions).mockClear()
    await saveChatMessage('ข้าว 40', [food(40)], { cardId: null, walletId: 'cash', exact: true }, new Date(), {})
    expect(vi.mocked(addTransactions).mock.calls[0][0][0].account_id).toBe('cash')
  })

  it('JJ-40: a card picked as the payer stays picked: no wallet is used, even if the wallet remembered is hidden', async () => {
    const { addTransactions } = await import('../../services/transactionService')
    vi.mocked(addTransactions).mockClear()
    await saveChatMessage('ข้าว 40', [food(40)], { cardId: 'c1', walletId: 'cash' }, new Date(), {})
    const row = vi.mocked(addTransactions).mock.calls[0][0][0]
    expect([row.card_id, row.account_id]).toEqual(['c1', null])
  })

  it('JJ-40: the default wallet hidden and picked keeps being used and saved to', async () => {
    const hiddenMain = accounts.map((a) => (a.id === 'main' ? { ...a, show_in_chat: false } : a))
    useData.setState({ accounts: hiddenMain })
    const { addTransactions } = await import('../../services/transactionService')
    vi.mocked(addTransactions).mockClear()
    await saveChatMessage('ข้าว 40', [food(40)], { cardId: null, walletId: 'main' }, new Date(), {})
    expect(vi.mocked(addTransactions).mock.calls[0][0][0].account_id).toBe('main')
    expect(chatWallet(hiddenMain, null)?.id).toBe('main')
  })

  it('JJ-40: a hidden wallet that is archived or an investment still falls back to the default', () => {
    expect(chatWallet(accounts.map((a) => (a.id === 'cash' ? { ...a, archived_at: '2026-12-01' } : a)), 'cash')?.id).toBe('main')
    expect(chatWallet(accounts, 'fund')?.id).toBe('main')
  })

  it('shows wallets set to show in the chat, spending first, and the one given even if hidden', () => {
    expect(chatWallets(accounts, main).map((w) => w.id)).toEqual(['main', 'ew', 'save'])
    expect(chatWallets(accounts, pocket).map((w) => w.id)).toEqual(['main', 'cash', 'ew', 'save'])
  })

  it('JJ-39: the default wallet is first of the whole row, even a savings one', () => {
    const swapped = accounts.map((a) => ({ ...a, is_default: a.id === 'save' }))
    expect(chatWallets(swapped, undefined).map((w) => w.id)).toEqual(['save', 'main', 'ew'])
  })
})

describe('checking the wallet holds enough', () => {
  it('counts only the money going out', () => {
    expect(cashSpent([food(40), pay(1000), food(65.5)])).toBe(105.5)
    expect(cashSpent([pay(1000)])).toBe(0)
  })

  it('warns about a message that spends more than the wallet holds, with the balance after it', () => {
    expect(checkChatSpend(ew, [food(200), food(100)], [])).toEqual({ status: 'ok' })
    expect(checkChatSpend(ew, [food(200), food(101)], [])).toEqual({ status: 'short', message: 'ยอดใน วอลเล็ต ติดลบ ฿1 ลองแก้ยอดยกมาให้ตรงกับยอดจริง' })
  })

  it('lets a wallet already below zero spend, with a warning, and never stops income', () => {
    const below = wallet({ id: 'b', name: 'บัญชีหลัก', is_default: true, base_amount: 0 })
    const rows = [tx({ amount: 50 })]
    const check = checkChatSpend(below, [food(10)], rows)
    expect(check.status).toBe('negative')
    expect(check).toMatchObject({ message: 'ยอดใน บัญชีหลัก ติดลบ ฿60 ลองแก้ยอดยกมาให้ตรงกับยอดจริง' })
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

  it('saves when the wallet is short, and warns how far below zero it went', async () => {
    const { saved: ok, check } = await saveChatMessage('ข้าว 301', [food(301)], { cardId: null, walletId: 'ew' }, new Date(), {})
    expect(ok).toBe(true)
    expect(check).toEqual({ status: 'short', message: 'ยอดใน วอลเล็ต ติดลบ ฿1 ลองแก้ยอดยกมาให้ตรงกับยอดจริง' })
    expect(useData.getState().transactions.map((t) => t.account_id)).toEqual(['ew'])
  })

  it('saves the first message of a new user whose main account holds 0, with a warning', async () => {
    useData.setState({ accounts: [wallet({ id: 'new-main', name: 'บัญชีหลัก', is_default: true, base_amount: 0 })] })
    const { saved: ok, check } = await saveChatMessage('ข้าว 50', [food(50)], { cardId: null, walletId: null }, new Date(), {})
    expect(ok).toBe(true)
    expect(check).toEqual({ status: 'short', message: 'ยอดใน บัญชีหลัก ติดลบ ฿50 ลองแก้ยอดยกมาให้ตรงกับยอดจริง' })
    expect(useData.getState().transactions.map((t) => t.account_id)).toEqual(['new-main'])
  })

  it('does not warn when the wallet holds enough', async () => {
    const { saved: ok, check } = await saveChatMessage('ข้าว 300', [food(300)], { cardId: null, walletId: 'ew' }, new Date(), {})
    expect(ok).toBe(true)
    expect(check).toEqual({ status: 'ok' })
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

describe('edge cases: checking the wallet', () => {
  it('counts the income of the same message: no warning while the wallet ends at or above zero', () => {
    // 300 held: 300 + 1000 − 600 = 700 left.
    expect(checkChatSpend(ew, [food(100), pay(1000), food(500)], [])).toEqual({ status: 'ok' })
    expect(checkChatSpend(ew, [pay(1000), food(301)], [])).toEqual({ status: 'ok' })
    expect(checkChatSpend(ew, [pay(10), food(310)], [])).toEqual({ status: 'ok' })
    expect(checkChatSpend(ew, [pay(10), food(310.01)], [])).toEqual({ status: 'short', message: 'ยอดใน วอลเล็ต ติดลบ ฿0.01 ลองแก้ยอดยกมาให้ตรงกับยอดจริง' })
  })

  it('does not warn a wallet below zero whose message brings it back above zero', () => {
    const below = wallet({ id: 'n', name: 'ติดลบ', base_amount: -50 })
    expect(checkChatSpend(below, [pay(1000), food(40)], [])).toEqual({ status: 'ok' })
    expect(checkChatSpend(below, [pay(30), food(40)], [])).toEqual({ status: 'negative', message: 'ยอดใน ติดลบ ติดลบ ฿60 ลองแก้ยอดยกมาให้ตรงกับยอดจริง' })
  })

  it('allows spending exactly what the wallet holds, and warns 0.01 over', () => {
    expect(checkChatSpend(ew, [food(300)], [])).toEqual({ status: 'ok' })
    expect(checkChatSpend(ew, [food(300.01)], [])).toMatchObject({ status: 'short', message: 'ยอดใน วอลเล็ต ติดลบ ฿0.01 ลองแก้ยอดยกมาให้ตรงกับยอดจริง' })
  })

  it('does not drift on decimals', () => {
    const w = wallet({ id: 'd', name: 'ทศนิยม', base_amount: 0.3 })
    expect(checkChatSpend(w, [food(0.1), food(0.2)], [])).toEqual({ status: 'ok' })
    expect(checkChatSpend(w, [food(0.1), food(0.21)], [])).toMatchObject({ status: 'short' })
    expect(checkChatSpend(wallet({ id: 'e', base_amount: 10.1 }), [food(10.1)], [tx({ account_id: 'e', amount: 0 })])).toEqual({ status: 'ok' })
  })

  it('warns about any spending from an empty wallet, and a zero amount is fine', () => {
    const empty = wallet({ id: 'z', name: 'ว่าง', base_amount: 0 })
    expect(checkChatSpend(empty, [food(0.01)], [])).toEqual({ status: 'short', message: 'ยอดใน ว่าง ติดลบ ฿0.01 ลองแก้ยอดยกมาให้ตรงกับยอดจริง' })
    expect(checkChatSpend(empty, [food(0)], [])).toEqual({ status: 'ok' })
    expect(checkChatSpend(empty, [], [])).toEqual({ status: 'ok' })
  })

  it('lets a wallet already below zero spend any amount with a warning', () => {
    const below = wallet({ id: 'n', name: 'ติดลบ', base_amount: -100.5 })
    const check = checkChatSpend(below, [food(99999)], [])
    expect(check.status).toBe('negative')
    expect(check).toMatchObject({ message: 'ยอดใน ติดลบ ติดลบ ฿100,099.50 ลองแก้ยอดยกมาให้ตรงกับยอดจริง' })
  })

  it('does not warn about a wallet that is back at exactly zero', () => {
    const w = wallet({ id: 'p', base_amount: 40 })
    expect(checkChatSpend(w, [food(40)], [])).toEqual({ status: 'ok' })
    const rows = [tx({ account_id: 'p', amount: 40 })]
    expect(checkChatSpend(w, [food(1)], rows)).toMatchObject({ status: 'short' })
  })
})

describe('edge cases: saving', () => {
  it('saves an income-only message into an empty or negative wallet', async () => {
    useData.setState({ accounts: [main, wallet({ id: 'neg', name: 'ติดลบ', base_amount: -500 })] })
    const { saved: ok, check } = await saveChatMessage('เงินเดือน 100', [pay(100)], { cardId: null, walletId: 'neg' }, new Date(), {})
    expect(ok).toBe(true)
    expect(check).toEqual({ status: 'ok' })
  })

  it('saves into a wallet that is below zero and returns the warning', async () => {
    useData.setState({ accounts: [main, wallet({ id: 'neg', name: 'ติดลบ', base_amount: -50 })] })
    const { saved: ok, check } = await saveChatMessage('ข้าว 40', [food(40)], { cardId: null, walletId: 'neg' }, new Date(), {})
    expect(ok).toBe(true)
    expect(check).toEqual({ status: 'negative', message: 'ยอดใน ติดลบ ติดลบ ฿90 ลองแก้ยอดยกมาให้ตรงกับยอดจริง' })
    expect(useData.getState().transactions[0].account_id).toBe('neg')
  })

  it('saves a mixed message: expenses checked, both rows into the same wallet', async () => {
    const { saved: ok } = await saveChatMessage('ข้าว 250 เงินเดือน 1000', [food(250), pay(1000)], { cardId: null, walletId: 'ew' }, new Date(), {})
    expect(ok).toBe(true)
    const rows = useData.getState().transactions
    expect(rows.map((t) => [t.type, t.account_id]).sort()).toEqual([['EXPENSE', 'ew'], ['INCOME', 'ew']])
    expect(walletBalance(ew, rows)).toBe(1050)
  })

  it('saves every row of a message whose expenses exceed the wallet, without a warning when its income covers them', async () => {
    const { saved: ok, check } = await saveChatMessage('ข้าว 100 เงินเดือน 1000 ทีวี 500', [food(100), pay(1000), food(500)], { cardId: null, walletId: 'ew' }, new Date(), {})
    expect(ok).toBe(true)
    expect(check).toEqual({ status: 'ok' })
    const rows = useData.getState().transactions
    expect(rows.map((t) => t.account_id)).toEqual(['ew', 'ew', 'ew'])
    expect(walletBalance(ew, rows)).toBe(700)
  })

  it('saves into a wallet below zero without a warning when the message brings it back above zero', async () => {
    useData.setState({ accounts: [main, wallet({ id: 'neg', name: 'ติดลบ', base_amount: -50 })] })
    const { saved: ok, check } = await saveChatMessage('เงินเดือน 1000 ข้าว 40', [pay(1000), food(40)], { cardId: null, walletId: 'neg' }, new Date(), {})
    expect(ok).toBe(true)
    expect(check).toEqual({ status: 'ok' })
  })

  it('does not stop a card message, even for more than any wallet holds, and puts no account on any row', async () => {
    const { saved: ok, check } = await saveChatMessage('ทีวี 99999 ข้าว 50', [{ title: 'ทีวี', amount: 99999, category: 'ช้อปปิ้ง' }, food(50)], { cardId: 'c1', walletId: null }, new Date(), {})
    expect(ok).toBe(true)
    expect(check).toEqual({ status: 'ok' })
    expect(useData.getState().transactions.map((t) => t.account_id)).toEqual([null, null])
  })

  it('falls back to the default wallet when the wallet remembered was deleted', async () => {
    const { saved: ok } = await saveChatMessage('ข้าว 40', [food(40)], { cardId: null, walletId: 'deleted-wallet' }, new Date(), {})
    expect(ok).toBe(true)
    expect(useData.getState().transactions[0].account_id).toBe('main')
  })

  it('falls back to the default wallet when the remembered one is an investment', async () => {
    await saveChatMessage('ข้าว 40', [food(40)], { cardId: null, walletId: 'fund' }, new Date(), {})
    expect(useData.getState().transactions[0].account_id).toBe('main')
  })

  it('checks the default wallet, not the missing one, when the remembered wallet is gone', async () => {
    const { saved: ok, check } = await saveChatMessage('ข้าว 1001', [food(1001)], { cardId: null, walletId: 'deleted-wallet' }, new Date(), {})
    expect(ok).toBe(true)
    expect(check).toMatchObject({ status: 'short', message: expect.stringContaining('บัญชีหลัก') })
  })

  it('counts rows saved earlier when checking the next message', async () => {
    await saveChatMessage('ข้าว 200', [food(200)], { cardId: null, walletId: 'ew' }, new Date(), {})
    expect((await saveChatMessage('ข้าว 100', [food(100)], { cardId: null, walletId: 'ew' }, new Date(), {})).check).toEqual({ status: 'ok' })
    const { saved: ok, check } = await saveChatMessage('ข้าว 1', [food(1)], { cardId: null, walletId: 'ew' }, new Date(), {})
    expect(ok).toBe(true)
    expect(check).toMatchObject({ status: 'short', message: 'ยอดใน วอลเล็ต ติดลบ ฿1 ลองแก้ยอดยกมาให้ตรงกับยอดจริง' })
    expect(walletBalance(ew, useData.getState().transactions)).toBe(-1)
  })

  it('does not save when there is no default wallet and none picked (wallets not loaded)', async () => {
    useData.setState({ accounts: [] })
    const { check } = await saveChatMessage('ข้าว 40', [food(40)], { cardId: null, walletId: null }, new Date(), {})
    expect(check).toEqual({ status: 'ok' })
    expect(useData.getState().transactions[0]?.account_id ?? null).toBeNull()
  })
})

describe('edge cases: chips', () => {
  it('lists wallets first, spending before savings, with a hidden wallet left out', () => {
    expect(chatWallets(accounts, main).map((w) => w.id)).not.toContain('cash')
    expect(chatWallets(accounts, main).map((w) => w.id)).not.toContain('fund')
  })

  it('never shows the wallet twice when it is both shown in chat and picked', () => {
    expect(chatWallets(accounts, ew).filter((w) => w.id === 'ew')).toHaveLength(1)
  })

  it('shows no chips when there are no wallets', () => {
    expect(chatWallets([], undefined)).toEqual([])
  })
})

describe('edge cases: showing messages', () => {
  it('shows a wallet move as the amount, with decimals, and never a sign', () => {
    const move = tx({ type: 'TRANSFER', amount: 12.5, account_id: 'main', to_account_id: 'ew', metadata: { transfer: 'wallet' } })
    expect(amountLabel(move)).toBe('฿12.50')
    expect(amountLabel(tx({ type: 'TRANSFER', amount: 0, metadata: { transfer: 'wallet' } }))).toBe('฿0')
  })

  it('shows a row saved before wallets existed (no account) under the default wallet', () => {
    expect(walletsOfItems([tx({ account_id: null })], accounts).map((w) => w.id)).toEqual(['main'])
  })

  it('shows income as a wallet too', () => {
    expect(walletsOfItems([tx({ type: 'INCOME', account_id: 'ew' })], accounts).map((w) => w.id)).toEqual(['ew'])
  })

  it('shows the balance after the message, not the current one', () => {
    const rows = [
      tx({ account_id: 'ew', amount: 100, tx_date: '2026-12-01T10:00:00.000Z' }),
      tx({ account_id: 'ew', amount: 50, tx_date: '2026-12-01T10:00:00.000Z' }),
      tx({ account_id: 'ew', amount: 70, tx_date: '2026-12-03T10:00:00.000Z' }),
    ]
    expect(walletBalanceAt(ew, rows, new Date('2026-12-01T10:00:00.000Z'))).toBe(150)
    expect(walletBalance(ew, rows)).toBe(80)
  })

  it('shows the balance after a message that took the wallet below zero', () => {
    const rows = [tx({ account_id: 'ew', amount: 350 })]
    expect(walletBalanceAt(ew, rows, new Date('2026-12-01T10:00:00.000Z'))).toBe(-50)
  })

  it('ignores a later row in the balance after a message, including a transfer in', () => {
    const rows = [
      tx({ account_id: 'ew', amount: 100, tx_date: '2026-12-01T10:00:00.000Z' }),
      tx({ type: 'TRANSFER', account_id: 'main', to_account_id: 'ew', amount: 500, tx_date: '2026-12-02T10:00:00.000Z', metadata: { transfer: 'wallet' } }),
    ]
    expect(walletBalanceAt(ew, rows, new Date('2026-12-01T10:00:00.000Z'))).toBe(200)
  })
})

describe('edge cases: the wallet remembered on this device', () => {
  const store = new Map<string, string>()
  beforeEach(() => {
    store.clear()
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) })
  })

  it('keeps a wallet under jodjai:chat-wallet:<user id>, and forgets it for the default wallet', async () => {
    const { loadPickedWallet, savePickedWallet } = await import('./payFrom')
    expect(loadPickedWallet()).toBeNull()
    savePickedWallet('ew')
    expect(store.get('jodjai:chat-wallet:u')).toBe('ew')
    expect(loadPickedWallet()).toBe('ew')
    savePickedWallet(null)
    expect(loadPickedWallet()).toBeNull()
  })

  it('keeps each user their own wallet on a shared device', async () => {
    const { loadPickedWallet, savePickedWallet } = await import('./payFrom')
    useData.setState({ user: { id: 'user-a' } as never })
    savePickedWallet('ew')
    useData.setState({ user: { id: 'user-b' } as never })
    expect(loadPickedWallet()).toBeNull()
    useData.setState({ user: { id: 'user-a' } as never })
    expect(loadPickedWallet()).toBe('ew')
  })

  it('reads null and writes nothing when no one is signed in', async () => {
    const { loadPickedWallet, savePickedWallet } = await import('./payFrom')
    store.set('jodjai:chat-wallet', 'ew')
    useData.setState({ user: null })
    expect(loadPickedWallet()).toBeNull()
    savePickedWallet('ew')
    expect([...store.keys()]).toEqual(['jodjai:chat-wallet'])
  })

  it('removes the wallet kept for every user of the device before, and does not use it', async () => {
    const { loadPickedWallet } = await import('./payFrom')
    store.set('jodjai:chat-wallet', 'ew')
    expect(loadPickedWallet()).toBeNull()
    expect(store.has('jodjai:chat-wallet')).toBe(false)
  })

  it('uses the default wallet when the remembered wallet is deleted', async () => {
    const { loadPickedWallet } = await import('./payFrom')
    store.set('jodjai:chat-wallet:u', 'deleted-wallet')
    expect(chatWallet(accounts, loadPickedWallet())?.id).toBe('main')
  })

  it('does not throw when storage is blocked', async () => {
    const { loadPickedWallet, savePickedWallet } = await import('./payFrom')
    const blocked = () => { throw new Error('blocked') }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked })
    expect(loadPickedWallet()).toBeNull()
    expect(() => savePickedWallet('ew')).not.toThrow()
  })
})

describe('the balance under each message, worked out once', () => {
  it('matches walletBalanceAt for each wallet of each message, rows at the same moment and transfers included', () => {
    const msg = (id: string) => ({ message_id: id })
    const rows = [
      tx({ amount: 50, account_id: 'ew', tx_date: '2026-12-02T10:00:00.000Z', metadata: msg('m2') }),
      tx({ amount: 30, tx_date: '2026-12-02T10:00:00.000Z', metadata: msg('m2b') }),
      tx({ amount: 100, account_id: 'ew', tx_date: '2026-12-01T10:00:00.000Z', metadata: msg('m1') }),
      tx({ amount: 20.1, tx_date: '2026-12-01T10:00:00.000Z', metadata: { ...msg('m1'), item_index: 1 } }),
      tx({ type: 'INCOME', category: 'รายรับ', amount: 500, tx_date: '2026-12-03T10:00:00.000Z', metadata: msg('m3') }),
      tx({ type: 'TRANSFER', amount: 70, account_id: 'main', to_account_id: 'ew', tx_date: '2026-12-04T10:00:00.000Z', metadata: { transfer: 'wallet' } }),
      tx({ amount: 9, payment_method: 'CREDIT_CARD', card_id: 'c1', tx_date: '2026-12-05T10:00:00.000Z', metadata: msg('m5') }),
      tx({ amount: 15.35, account_id: 'ew', tx_date: '2026-12-06T10:00:00.000Z', metadata: msg('m6') }),
    ]
    const found = messageWalletBalances(rows, accounts)
    const ids = new Set(rows.map((t) => t.metadata.message_id ?? t.id))
    for (const id of ids) {
      const items = rows.filter((t) => (t.metadata.message_id ?? t.id) === id)
      const until = new Date(Math.max(...items.map((t) => new Date(t.tx_date).getTime())))
      const expected = walletsOfItems(items, accounts).map((w) => [w.id, walletBalanceAt(w, rows, until)])
      expect([...(found.get(id) ?? new Map())]).toEqual(expected)
    }
    expect(found.get('m1')).toEqual(new Map([['ew', 200], ['main', 979.9]]))
    expect(found.get('m5')).toBeUndefined()
  })
})

describe('saving a slip from the attach sheet', () => {
  const at = new Date('2026-12-20T08:30:00.000Z')
  const slip = { ref: 'demo:0001' }

  it('keeps the message, its place and the slip ref on the row, dated at the slip time', async () => {
    const { saved: ok } = await saveChatMessage('สลิปโอนเงิน', [food(350)], { cardId: null, walletId: 'ew' }, at, { slip })
    expect(ok).toBe(true)
    const [row] = useData.getState().transactions
    expect(row.metadata.message_text).toBe('สลิปโอนเงิน')
    expect(typeof row.metadata.message_id).toBe('string')
    expect(row.metadata.message_id).toBeTruthy()
    expect(row.metadata.item_index).toBe(0)
    expect(row.metadata.slip?.ref).toBe('demo:0001')
    expect(new Date(row.tx_date).getTime()).toBe(at.getTime())
  })

  it('puts the row in the wallet picked', async () => {
    await saveChatMessage('ข้าว', [food(80)], { cardId: null, walletId: 'ew' }, at, { slip })
    const [row] = useData.getState().transactions
    expect([row.payment_method, row.account_id, row.card_id]).toEqual(['CASH_TRANSFER', 'ew', null])
  })

  it('puts the row on the card, with no wallet', async () => {
    await saveChatMessage('ข้าว', [food(80)], { cardId: 'c1', walletId: 'ew' }, at, { slip })
    const [row] = useData.getState().transactions
    expect([row.payment_method, row.card_id, row.account_id]).toEqual(['CREDIT_CARD', 'c1', null])
    expect(row.metadata.slip?.ref).toBe('demo:0001')
  })
})
