// JJ-28: what the form says about a move between wallets, and about old deposits and withdrawals.
// JJ-26: picking the wallet of an expense or income, from the chips to what is saved.
import type { ReactElement, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { Account, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/cardService', async (original) => ({ ...(await original<object>()), deleteCard: vi.fn() }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(), updateTransaction: vi.fn(), deleteTransaction: vi.fn(), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })
// Rendering on the "server" reads a store's initial state: make the stores read the state set by each test.
vi.mock('zustand', async () => {
  const { useSyncExternalStore } = await import('react')
  const { createStore } = await import('zustand/vanilla')
  return {
    create: (init: StateCreator<unknown>) => {
      const api = createStore(init)
      const useStore = (select = (s: unknown) => s) => useSyncExternalStore(api.subscribe, () => select(api.getState()), () => select(api.getState()))
      return Object.assign(useStore, api)
    },
  }
})
// Keeps the props of the save and delete buttons, so a test can press delete without a browser.
let buttons: { onDelete?: () => void } = {}
vi.mock('../../components/ui/controls', async (original) => {
  const real = await original<typeof import('../../components/ui/controls')>()
  return { ...real, FormButtons: (props: Parameters<typeof real.FormButtons>[0]) => ((buttons = props), real.FormButtons(props)) }
})
// Likewise the form itself, so a test can submit it as it first opens.
let submit: (e: { preventDefault: () => void }) => void
vi.mock('../../components/ui/Sheet', async (original) => {
  const real = await original<typeof import('../../components/ui/Sheet')>()
  return { ...real, Sheet: (props: Parameters<typeof real.Sheet>[0]) => ((submit = (props.children as ReactElement<{ onSubmit: typeof submit }>).props.onSubmit), real.Sheet(props)) }
})

const { addTransaction, deleteCard, deleteTransaction, editPayment, editTransaction, useData, whenSaved } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { monthFlowAll, walletBalance, walletsTotal } = await import('../../lib/wallets')
const { TransactionForm } = await import('./TransactionForm')
const { methodInput, pickCard, pickedWalletId, pickWallet, resolveMethod, startMethod } = await import('./payMethod')
const transactionService = await import('../../services/transactionService')

// Made-up wallets and rows.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 1000 })
const b = wallet({ id: 'b', kind: 'ewallet', type: 'e-Wallet', name: 'ใบบี', base_amount: 500, color: 5 })
const save = wallet({ id: 'save', kind: 'save', type: 'ออมทรัพย์', name: 'ใบออม', base_amount: 200, sort_order: 3, show_in_chat: false })
const fund = wallet({ id: 'fund', kind: 'invest', type: 'หุ้น', name: 'พอร์ต', sort_order: 4 })
const archived_at = '2026-12-21T00:00:00Z'
const date = new Date('2026-12-20T10:00:30')
const tx = (over: Partial<Transaction>): Transaction => ({
  id: 't', user_id: 'u', tx_date: date.toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 300,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false,
  metadata: {}, created_at: '', ...over,
})
const move = (over: Partial<Transaction> = {}) =>
  tx({ type: 'TRANSFER', category: 'โอนเงิน' as never, item_title: 'โอน', amount: 100, account_id: 'main', to_account_id: 'b', metadata: { transfer: 'wallet' }, ...over })

const text = (node: ReactNode) => renderToStaticMarkup(node as ReactElement).replace(/<[^>]+>/g, '')
const form = (t: Transaction) => text(<TransactionForm tx={t} date={date} />)
/** What the question says after pressing delete. */
function deleteBody(t: Transaction) {
  form(t)
  buttons.onDelete!()
  const sheet = useUi.getState().sheets.at(-1)
  return sheet?.kind === 'confirm' ? sheet.body : undefined
}

beforeEach(() => {
  vi.mocked(transactionService.updateTransaction).mockReset()
  vi.mocked(transactionService.addTransactions).mockReset()
  useData.setState({ accounts: [main, b, save, fund], transactions: [], cards: [], loans: [], categories: [], user: { id: 'u' } as never, status: 'ready' })
  useUi.setState({ sheets: [], today: date })
})

describe('a move between wallets', () => {
  const says = (from: string, to: string) => `โอนจาก ${from} ไป ${to} · ไม่นับเป็นรายรับ/รายจ่าย แก้ยอดแล้วยอดของทั้งสองกระเป๋าจะคำนวณใหม่ให้`
  const asks = (from: string, to: string) => `ยอดของ ${from} และ ${to} จะกลับไปเหมือนก่อนโอน ลบแล้วกู้คืนไม่ได้`

  it.each([
    ['both in use', [main, b], {}, 'บัญชีหลัก', 'ใบบี'],
    ['no source: the default wallet', [main, b], { account_id: null }, 'บัญชีหลัก', 'ใบบี'],
    ['the destination deleted', [main, { ...b, archived_at }], {}, 'บัญชีหลัก', 'ใบบี (ลบแล้ว)'],
    ['the source deleted', [main, { ...b, archived_at }], { account_id: 'b', to_account_id: 'main' }, 'ใบบี (ลบแล้ว)', 'บัญชีหลัก'],
    ['the destination gone', [main, b], { to_account_id: null }, 'บัญชีหลัก', 'กระเป๋าที่ลบแล้ว'],
    ['the source gone', [main, b], { account_id: 'x' }, 'กระเป๋าที่ลบแล้ว', 'ใบบี'],
  ])('names both, %s', (_, accounts, over, from, to) => {
    useData.setState({ accounts })
    const html = form(move(over))
    expect(html).toContain(says(from, to))
    expect(html).not.toContain('ฝากเข้า')
    expect(deleteBody(move(over))).toBe(asks(from, to))
  })

  it('moves the new amount after an edit, and gives it back when deleted', async () => {
    const balances = () => [main, b].map((w) => walletBalance(w, useData.getState().transactions))
    useData.setState({ transactions: [move()] })
    expect(balances()).toEqual([900, 600])
    await editPayment('t', { title: 'โอน', amount: 250, date })
    expect(balances()).toEqual([750, 750])
    expect(useData.getState().transactions[0]).toMatchObject({ account_id: 'main', to_account_id: 'b' })
    await deleteTransaction('t')
    expect(balances()).toEqual([1000, 500])
  })
})

describe('deposits and withdrawals', () => {
  it.each([
    ['deposit', 'fund', 'ฝากเข้า พอร์ต', 'ฝาก'],
    ['withdraw', 'fund', 'ถอนจาก พอร์ต', 'ถอน'],
    ['deposit', 'save', 'ฝากเข้า ใบออม', 'ฝาก'],
    ['withdraw', 'save', 'ถอนจาก ใบออม', 'ถอน'],
    ['deposit', null, 'ฝากเข้า บัญชีที่ลบแล้ว', 'ฝาก'],
  ] as const)('say the same as before: %s, %s', (transfer, account_id, says, word) => {
    const t = move({ account_id, to_account_id: null, metadata: { transfer } })
    expect(form(t)).toContain(`${says} · ไม่นับเป็นรายจ่าย/รายรับ แก้ยอดแล้วยอดในบัญชีและเงินสดคงเหลือจะคำนวณใหม่ให้`)
    expect(deleteBody(t)).toBe(`ยอดในบัญชีและเงินสดคงเหลือจะกลับไปเหมือนก่อน${word} ลบแล้วกู้คืนไม่ได้`)
  })
})

// JJ-26 -----------------------------------------------------------------------

const card = { id: 'c1', user_id: 'u', card_name: 'บัตรสมมติ', card_color: '#123456', credit_limit: 10000, statement_day: 1, due_day: 20, last_four_digits: '0000', is_pinned: true, base_balance: 0, limit_group: null, created_at: '' }
/** The chips of "จ่ายด้วย" or "เข้ากระเป๋า"; the one picked has a * before it. */
function chips(node: ReactNode) {
  const html = renderToStaticMarkup(node as ReactElement)
  const group = html.match(/<div role="group" aria-label="([^"]*)".*?<\/div><\/div>/s)
  if (!group) return undefined
  const names = [...group[0].matchAll(/aria-pressed="(true|false)"[^>]*>(.*?)<\/button>/gs)].map((m) => (m[1] === 'true' ? '*' : '') + m[2].replace(/<[^>]+>/g, '').trim())
  return [group[1], ...names]
}
const editing = (t: Transaction) => chips(<TransactionForm tx={t} date={date} />)
const rows = () => useData.getState().transactions
const accounts = () => useData.getState().accounts
const balance = (id: string) => walletBalance(accounts().find((a) => a.id === id)!, rows())
const total = () => walletsTotal(accounts(), rows())
const flow = () => monthFlowAll(accounts(), rows(), date)
const income = { type: 'INCOME', category: 'รายรับ' } as const
const input = (t: Transaction) => ({ title: t.item_title, amount: t.amount, category: t.category, date })
const press = async (node: ReactNode) => {
  renderToStaticMarkup(node as ReactElement)
  submit({ preventDefault: () => {} })
  await whenSaved()
}

describe('the wallets to pick from', () => {
  beforeEach(() => useData.setState({ cards: [card as never] }))

  it('are all those in use, then the cards, for an expense; only wallets for income', () => {
    expect(editing(tx({ account_id: 'b' }))).toEqual(['จ่ายด้วย', 'บัญชีหลัก', '*ใบบี', 'ใบออม', 'บัตรสมมติ'])
    expect(editing(tx({ ...income, account_id: 'b' }))).toEqual(['เข้ากระเป๋า', 'บัญชีหลัก', '*ใบบี', 'ใบออม'])
  })

  it('start with the default wallet for an old row, and the card for a card row', () => {
    expect(editing(tx({}))).toEqual(['จ่ายด้วย', '*บัญชีหลัก', 'ใบบี', 'ใบออม', 'บัตรสมมติ'])
    expect(editing(tx({ payment_method: 'CREDIT_CARD', card_id: 'c1' }))).toEqual(['จ่ายด้วย', 'บัญชีหลัก', 'ใบบี', 'ใบออม', '*บัตรสมมติ'])
    expect(editing(tx({ payment_method: 'CREDIT_CARD', card_name_snapshot: 'บัตรเก่า' }))).toEqual(['จ่ายด้วย', 'บัญชีหลัก', 'ใบบี', 'ใบออม', 'บัตรสมมติ', '*บัตรเก่า (ลบแล้ว)'])
  })

  it('start with the default wallet from the calendar and from a slip, or the card the slip names', () => {
    const slip = { payee: 'ร้านสมมติ', amount: 50, date }
    const fresh = ['จ่ายด้วย', '*บัญชีหลัก', 'ใบบี', 'ใบออม', 'บัตรสมมติ']
    expect(chips(<TransactionForm date={date} />)).toEqual(fresh)
    expect(chips(<TransactionForm slip={slip as never} date={date} />)).toEqual(fresh)
    expect(chips(<TransactionForm slip={{ ...slip, payerCard: '0000' } as never} date={date} />)?.at(-1)).toBe('*บัตรสมมติ')
  })

  it('include a deleted wallet only for its own rows', () => {
    useData.setState({ accounts: [main, { ...b, archived_at }] })
    expect(editing(tx({ account_id: 'b' }))).toEqual(['จ่ายด้วย', 'บัญชีหลัก', '*ใบบี (ลบแล้ว)', 'บัตรสมมติ'])
    expect(editing(tx({}))).toEqual(['จ่ายด้วย', '*บัญชีหลัก', 'บัตรสมมติ'])
  })

  it('are the pay-from wallets, never a card, for a bill payment', () => {
    const bill = (over: Partial<Transaction>) => editing(tx({ type: 'CARD_BILL_PAYMENT', card_id: 'c1', ...over }))
    expect(bill({})).toEqual(['จ่ายจาก', '*บัญชีหลัก', 'ใบบี', 'ใบออม'])
    expect(bill({ account_id: 'b' })).toEqual(['จ่ายจาก', 'บัญชีหลัก', '*ใบบี', 'ใบออม'])
    expect(bill({ account_id: 'save' })).toEqual(['จ่ายจาก', 'บัญชีหลัก', 'ใบบี', '*ใบออม'])
    useData.setState({ accounts: [main, { ...b, archived_at }] })
    expect(bill({ account_id: 'b' })).toEqual(['จ่ายจาก', 'บัญชีหลัก', '*ใบบี (ลบแล้ว)'])
  })

  it('are the pay-from wallets for a slip that pays a card bill', () => {
    const slip = { payee: 'ธนาคารสมมติ', amount: 50, date, billCard: '0000' }
    const html = renderToStaticMarkup(<TransactionForm slip={slip as never} date={date} />)
    expect(html).toContain('aria-label="จ่ายจาก"')
    expect(html).toContain('ใบออม</span></button>')
  })

  // JJ-142: a loan payment's wallet can be changed, old rows (no wallet) included.
  it('are the pay-from wallets for a loan payment', () => {
    expect(editing(tx({ metadata: { loan_id: 'l' } }))).toEqual(['จ่ายจาก', '*บัญชีหลัก', 'ใบบี', 'ใบออม'])
    expect(editing(tx({ account_id: 'b', metadata: { loan_id: 'l', loan_extra: true } }))).toEqual(['จ่ายจาก', 'บัญชีหลัก', '*ใบบี', 'ใบออม'])
  })

  it('leave a loan payment as it was when saved untouched, keeping its loan and extra flag', async () => {
    useData.setState({ transactions: [tx({ amount: 300, metadata: { loan_id: 'l', loan_extra: true } })] })
    await press(<TransactionForm tx={rows()[0]} date={date} />)
    expect(rows()[0]).toMatchObject({ account_id: null, metadata: { loan_id: 'l', loan_extra: true } })
  })

  it('are not shown for a transfer', () => {
    for (const transfer of ['wallet', 'deposit', 'withdraw'] as const) expect(editing(move({ metadata: { transfer } }))).toBeUndefined()
  })
})

describe('switching what is picked', () => {
  const picked = (m: ReturnType<typeof pickCard>) => pickedWalletId(m, undefined, accounts())

  it('is one wallet or one card, and money in after a card is the default wallet', () => {
    expect(pickWallet('b')).toEqual({ cardId: null, walletId: 'b' })
    expect(picked(pickWallet('b'))).toBe('b')
    expect(picked(pickCard('c1'))).toBe('main')
  })

  it('falls back to the default wallet when the one picked is deleted meanwhile', () => {
    useData.setState({ accounts: [main, { ...b, archived_at }] })
    expect(picked(pickWallet('b'))).toBe('main')
    expect(methodInput(pickWallet('b'), undefined, accounts())).toEqual({ cardId: null, walletId: 'main' })
  })
})

describe('saving', () => {
  const change = (t: Transaction, method: ReturnType<typeof pickCard>, over = {}) => editTransaction(t.id, { ...input(t), ...methodInput(method, t, accounts()), ...over })

  it.each([
    ['an expense', {}, [700, 500], [1000, 200]],
    ['income', income, [1300, 500], [1000, 800]],
  ])('moves %s from A to B without changing the totals', async (_, over, before, after) => {
    const t = tx({ ...over, account_id: 'main' })
    useData.setState({ transactions: [t] })
    const totals = [total(), flow()]
    expect([balance('main'), balance('b')]).toEqual(before)
    await change(t, pickWallet('b'))
    expect([balance('main'), balance('b')]).toEqual(after)
    expect([total(), flow()]).toEqual(totals)
  })

  it('moves from a wallet to a card and back', async () => {
    useData.setState({ cards: [card as never], transactions: [tx({ account_id: 'b' })] })
    await change(rows()[0], pickCard('c1'))
    expect(rows()[0]).toMatchObject({ payment_method: 'CREDIT_CARD', card_id: 'c1', card_name_snapshot: 'บัตรสมมติ', account_id: null })
    expect(balance('b')).toBe(500)
    await change(rows()[0], pickWallet('b'))
    expect(rows()[0]).toMatchObject({ payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: 'b' })
    expect(balance('b')).toBe(200)
  })

  it('puts a card row turned into income in the default wallet, and keeps the wallet of others', async () => {
    useData.setState({ cards: [card as never] })
    const byCard = tx({ payment_method: 'CREDIT_CARD', card_id: 'c1' })
    useData.setState({ transactions: [byCard] })
    await change(byCard, startMethod(byCard), { category: 'รายรับ' })
    expect(rows()[0]).toMatchObject({ type: 'INCOME', payment_method: 'CASH_TRANSFER', card_id: null, account_id: 'main' })
    const inB = tx({ account_id: 'b' })
    useData.setState({ transactions: [inB] })
    await change(inB, startMethod(inB), { category: 'รายรับ' })
    expect(rows()[0]).toMatchObject({ type: 'INCOME', account_id: 'b' })
    // B, then a card, then income: the default wallet.
    useData.setState({ transactions: [inB] })
    await change(inB, pickCard('c1'), { category: 'รายรับ' })
    expect(rows()[0].account_id).toBe('main')
  })

  it.each([
    ['no wallet', { account_id: null }],
    ['B', { account_id: 'b' }],
    ['a deleted wallet', { account_id: 'gone' }],
    ['a deleted card', { payment_method: 'CREDIT_CARD', card_name_snapshot: 'บัตรเก่า' }],
  ] as const)('does not touch the wallet when the form of a row of %s is saved as it is', async (_, over) => {
    useData.setState({ accounts: [main, b, wallet({ id: 'gone', archived_at })], transactions: [tx(over)] })
    await press(<TransactionForm tx={rows()[0]} date={date} />)
    expect(rows()[0]).toMatchObject({ ...over, is_edited: true })
    expect(vi.mocked(transactionService.updateTransaction).mock.calls[0][1]).not.toHaveProperty('account_id')
  })

  it('moves a row out of a deleted wallet', async () => {
    useData.setState({ accounts: [main, { ...b, archived_at }], transactions: [tx({ account_id: 'b' })] })
    await change(rows()[0], pickWallet('main'))
    expect(rows()[0].account_id).toBe('main')
    expect([balance('main'), balance('b')]).toEqual([700, 500])
  })

  it('keeps the wallet of bill payments, loan instalments and transfers', async () => {
    const list = [tx({ id: '1', type: 'CARD_BILL_PAYMENT', card_id: 'c1', account_id: 'b' }), tx({ id: '2', account_id: 'b', metadata: { loan_id: 'l' } }), move({ id: '3' })]
    useData.setState({ transactions: list })
    for (const t of list) await press(<TransactionForm tx={t} date={date} />)
    expect(rows()).toEqual(list.map((t) => ({ ...t, is_edited: true })))
    for (const [, patch] of vi.mocked(transactionService.updateTransaction).mock.calls) expect(patch).not.toHaveProperty('account_id')
  })

  it('adds a row from the calendar and from a slip', async () => {
    useData.setState({ cards: [card as never] })
    await addTransaction({ title: 'ข้าว', amount: 40, category: 'อาหาร', date, ...methodInput(startMethod(undefined), undefined, accounts()) })
    await addTransaction({ title: 'ข้าว', amount: 40, category: 'อาหาร', date, ...methodInput(pickWallet('b'), undefined, accounts()) }, { slip: { ref: 'r1' } })
    await addTransaction({ title: 'ข้าว', amount: 40, category: 'อาหาร', date, ...methodInput(startMethod(undefined, 'c1'), undefined, accounts()) }, { slip: { ref: 'r2' } })
    expect(rows().map((t) => [t.payment_method, t.account_id, t.card_id])).toEqual([
      ['CASH_TRANSFER', 'main', null],
      ['CASH_TRANSFER', 'b', null],
      ['CREDIT_CARD', null, 'c1'],
    ])
    expect([balance('main'), balance('b')]).toEqual([960, 460])
  })

  it('brings back the wallet, card and balances when saving fails, for a row without account_id too', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    useData.setState({ cards: [card as never] })
    const { account_id: _none, ...bare } = tx({})
    for (const t of [tx({ account_id: 'main' }), bare, tx({ payment_method: 'CREDIT_CARD', card_id: 'c1', card_name_snapshot: 'บัตรสมมติ' })]) {
      useData.setState({ transactions: [t] })
      const before = [balance('main'), balance('b'), total()]
      vi.mocked(transactionService.updateTransaction).mockRejectedValueOnce(new Error('offline'))
      const saving = change(t, pickWallet('b'))
      expect(balance('b')).toBe(200)
      expect(await saving).toBe(false)
      expect(rows()).toStrictEqual([t])
      expect([balance('main'), balance('b'), total()]).toEqual(before)
    }
  })
})

// Added by QA ----------------------------------------------------------------

const { cardView, monthSummary } = await import('../../lib/calculators')

const myCard = { ...card, initial_balance: 0 } as never
const owed = () => cardView(myCard, [], [], rows(), date).normalSigned
const net = () => Math.round((total() - owed()) * 100) / 100
const edit = (over = {}, method = startMethod(rows()[0])) => editTransaction(rows()[0].id, { ...input(rows()[0]), ...methodInput(method, rows()[0], accounts()), ...over })
const sent = () => vi.mocked(transactionService.updateTransaction).mock.calls.at(-1)![1]

describe('QA: balances when a row moves', () => {
  beforeEach(() => useData.setState({ cards: [myCard] }))

  it('keeps net money and the month summary through wallet, card and wallet, with satang', async () => {
    useData.setState({ transactions: [tx({ account_id: 'b', amount: 0.1 + 0.2 })] })
    const month = () => {
      const { income, expense, categories } = monthSummary(rows(), date.getFullYear(), date.getMonth(), date)
      return { income, expense, categories }
    }
    const [netBefore, monthBefore] = [net(), month()]
    await edit({}, pickCard('c1'))
    expect([balance('b'), owed(), net()]).toEqual([500, 0.3, netBefore])
    expect(month()).toEqual(monthBefore)
    await edit({}, pickWallet('main'))
    expect([balance('main'), balance('b'), owed(), net()]).toEqual([999.7, 500, 0, netBefore])
    expect(month()).toEqual(monthBefore)
  })
})

describe('QA: a row without account_id when the default wallet is another one', () => {
  const swapped = [{ ...main, is_default: false }, { ...b, is_default: true }, save]

  it.each([
    ['name', { title: 'ข้าวกล่อง' }],
    ['amount', { amount: 120.5 }],
    ['time', { date: new Date('2026-12-20T18:45:00') }],
  ])('stays without one when only its %s changes', async (_, over) => {
    useData.setState({ accounts: swapped, transactions: [tx({})] })
    expect(editing(rows()[0])).toEqual(['จ่ายด้วย', '*ใบบี', 'บัญชีหลัก', 'ใบออม'])
    await edit(over)
    expect(sent()).not.toHaveProperty('account_id')
    expect(rows()[0].account_id).toBeNull()
  })

  it('can be moved to the wallet that used to be the default', async () => {
    useData.setState({ accounts: swapped, transactions: [tx({})] })
    await edit({}, pickWallet('main'))
    expect(rows()[0].account_id).toBe('main')
  })
})

describe('QA: metadata of rows on a card', () => {
  const statement = { fp: 'fp-test', line: '1', at: '2026-12-19T00:00:00Z', period: '2026-12-01' }
  const onCard = tx({ payment_method: 'CREDIT_CARD', card_id: 'c1', card_name_snapshot: 'บัตรสมมติ', metadata: { message_id: 'm', item_index: 0, statement } })

  it('keeps the statement import mark when saved as it is and when moved to a wallet', async () => {
    useData.setState({ cards: [myCard], transactions: [onCard] })
    await press(<TransactionForm tx={onCard} date={date} />)
    expect(rows()[0]).toMatchObject({ card_id: 'c1', account_id: null, metadata: onCard.metadata })
    await edit({}, pickWallet('b'))
    expect(sent()).not.toHaveProperty('metadata')
    expect(rows()[0]).toMatchObject({ account_id: 'b', metadata: onCard.metadata })
    expect(owed()).toBe(0)
  })

  it('leaves the wallet and metadata of an instalment or statement payment saved as it is', async () => {
    const paid = tx({ type: 'CARD_BILL_PAYMENT', card_id: 'c1', metadata: { statement, payment: { pay_type: 'installment', installment_amount: 300, installments: [{ id: 'i', periods: 1 }] } } })
    useData.setState({ cards: [myCard], transactions: [paid] })
    await press(<TransactionForm tx={paid} date={date} />)
    expect(sent()).not.toHaveProperty('account_id')
    expect(sent()).not.toHaveProperty('metadata')
    expect(rows()[0].metadata).toEqual(paid.metadata)
  })
})

describe('QA: saving fails while other things happen', () => {
  const fail = () => vi.mocked(transactionService.updateTransaction).mockRejectedValueOnce(new Error('offline'))
  beforeEach(() => void vi.spyOn(console, 'error').mockImplementation(() => {}))

  it('does not bring back a row deleted while the save was waiting', async () => {
    useData.setState({ transactions: [tx({ account_id: 'main' })] })
    fail()
    const saving = edit({}, pickWallet('b'))
    const deleting = deleteTransaction('t')
    await Promise.all([saving, deleting])
    expect(rows()).toEqual([])
  })

  it('leaves other rows changed meanwhile alone', async () => {
    useData.setState({ transactions: [tx({ account_id: 'main' }), tx({ id: 'u2', account_id: 'main' })] })
    fail()
    const first = edit({}, pickWallet('b'))
    const second = editTransaction('u2', { ...input(rows()[1]), cardId: null, walletId: 'save' })
    expect([await first, await second]).toEqual([false, true])
    expect(rows().map((t) => t.account_id)).toEqual(['main', 'save'])
  })

  it('is not overwritten by a refresh while it waits, then comes back whole', async () => {
    const { refresh } = await import('../../store/data')
    useData.setState({ transactions: [tx({ account_id: 'main' })] })
    vi.mocked(transactionService.listTransactions).mockClear()
    fail()
    const saving = edit({}, pickWallet('b'))
    await refresh()
    expect(transactionService.listTransactions).not.toHaveBeenCalled()
    expect(rows()[0].account_id).toBe('b')
    expect(await saving).toBe(false)
    expect(rows()[0]).toEqual(tx({ account_id: 'main' }))
  })

  it('keeps a later edit of the same row that was saved', async () => {
    useData.setState({ cards: [myCard], transactions: [tx({ account_id: 'main' })] })
    fail()
    const first = edit({ amount: 400 })
    const second = edit({ amount: 500 }, pickWallet('b'))
    expect([await first, await second]).toEqual([false, true])
    expect(rows()[0]).toMatchObject({ amount: 500, account_id: 'b' })
    expect([balance('main'), balance('b'), owed()]).toEqual([1000, 0, 0])
  })
})

describe('JJ-33: two edits of the same row, one after the other', () => {
  const offline = () => new Error('offline')
  /** What each save does, in the order they are made. */
  const saves = (...ok: boolean[]) =>
    ok.forEach((o) => void (o ? vi.mocked(transactionService.updateTransaction).mockResolvedValueOnce(undefined as never) : vi.mocked(transactionService.updateTransaction).mockRejectedValueOnce(offline())))
  const original = tx({ account_id: 'main' })
  /** The row as the database has it: the original plus each patch that was saved. */
  const stored = (from: Transaction, ...ok: boolean[]) =>
    vi.mocked(transactionService.updateTransaction).mock.calls.reduce((row, [, patch], i) => (ok[i] ? { ...row, ...patch } : row), from)
  const balances = () => [balance('main'), balance('b'), owed()]
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    useData.setState({ cards: [myCard], transactions: [original] })
  })

  it.each([
    ['the first fails', [false, true]],
    ['the second fails', [true, false]],
    ['both fail', [false, false]],
    ['both are saved', [true, true]],
  ])('shows what is stored when %s: row, wallets and card', async (_, ok) => {
    saves(...ok)
    const first = edit({ amount: 400 }, pickWallet('b'))
    const second = edit({ amount: 500 }, pickCard('c1'))
    expect([await first, await second]).toEqual(ok)
    const row = stored(original, ...ok)
    expect(rows()).toStrictEqual([row])
    const shown = balances()
    useData.setState({ transactions: [row] })
    expect(shown).toEqual(balances())
  })

  it.each([
    [false, false, false],
    [false, false, true],
    [false, true, false],
    [true, false, false],
    [false, true, true],
    [true, false, true],
    [true, true, false],
  ])('shows what is stored after three edits saved as %s, %s, %s', async (...ok) => {
    saves(...ok)
    const all = [edit({ amount: 400 }, pickWallet('b')), edit({ title: 'ข้าวกล่อง' }), edit({ amount: 600 }, pickWallet('save'))]
    expect(await Promise.all(all)).toEqual(ok)
    expect(rows()).toStrictEqual([stored(original, ...ok)])
  })

  it.each([
    [false, true],
    [true, false],
    [false, false],
  ])('keeps a value both edits set, saved as %s, %s', async (...ok) => {
    saves(...ok)
    const first = edit({ amount: 400 }, pickWallet('b'))
    const second = edit({ amount: 400, title: 'ข้าวกล่อง' })
    await Promise.all([first, second])
    expect(rows()).toStrictEqual([stored(original, ...ok)])
  })

  it.each([
    [false, true],
    [true, false],
    [false, false],
  ])('matches the database when the second edit sends other fields, saved as %s, %s', async (...ok) => {
    saves(...ok)
    const first = edit({ category: 'เดินทาง' }, pickWallet('b'))
    const second = editPayment('t', { title: 'ชำระ', amount: 250, date })
    await Promise.all([first, second])
    expect(rows()).toStrictEqual([stored(original, ...ok)])
  })

  it.each([
    [[false]],
    [[false, false]],
    [[false, true]],
    [[true, false]],
  ])('keeps a row without account_id as it is stored, saved as %s', async (ok) => {
    const { account_id: _, ...old } = tx({})
    useData.setState({ transactions: [old as Transaction] })
    saves(...ok)
    await Promise.all([pickWallet('b'), pickWallet('save')].slice(0, ok.length).map((to) => edit({}, to)))
    expect(rows()).toStrictEqual([stored(old as Transaction, ...ok)])
  })

  it('does not bring back a row deleted after both edits, and leaves other rows alone', async () => {
    const other = tx({ id: 'u2', account_id: 'b' })
    useData.setState({ transactions: [original, other] })
    saves(false, false)
    await Promise.all([edit({ amount: 400 }), edit({ amount: 500 }), deleteTransaction('t')])
    expect(rows()).toStrictEqual([other])
  })

  it('keeps a row on the card that was deleted while its edit was waiting (JJ-82)', async () => {
    const onCard = tx({ payment_method: 'CREDIT_CARD', card_id: 'c1', card_name_snapshot: 'บัตรสมมติ' })
    useData.setState({ cards: [myCard, { ...card, id: 'c2' } as never], transactions: [onCard] })
    saves(false)
    const saving = edit({ amount: 400 })
    const deleting = deleteCard('c1')
    expect([await saving, await deleting]).toEqual([false, true])
    // JJ-82: a soft delete keeps the row on its card.
    expect(rows()).toStrictEqual([onCard])
  })

  it('leaves nothing behind for the next user', async () => {
    saves(false)
    const saving = edit({ amount: 400 })
    useData.setState({ user: { id: 'other' } as never, transactions: [] })
    expect(await saving).toBe(false)
    expect(rows()).toEqual([])
  })
})

// JJ-34 -----------------------------------------------------------------------

describe('JJ-34: a wallet or card deleted while the form is open', () => {
  const gone = { ...b, id: 'c', name: 'ใบซี', archived_at }
  const cardsNow = [card]
  const resolved = (m: ReturnType<typeof pickCard>, t?: Transaction, cards: { id: string }[] = cardsNow) => resolveMethod(m, t, accounts(), cards)

  beforeEach(() => useData.setState({ accounts: [main, b, gone], cards: [card as never] }))

  it('1, editing: a wallet picked and then deleted goes back to the wallet of the row', () => {
    const t = tx({ account_id: 'b' })
    const m = resolved(pickWallet('c'), t)
    expect(m).toEqual({ cardId: null, walletId: 'b' })
    expect(pickedWalletId(m, t, accounts())).toBe('b')
    // Nothing is moved when saved: the row stays in B.
    expect(methodInput(m, t, accounts())).toEqual({ cardId: null, walletId: undefined })
  })

  it('1, adding: a wallet picked and then deleted goes back to the default wallet', () => {
    const m = resolved(pickWallet('c'))
    expect(pickedWalletId(m, undefined, accounts())).toBe('main')
    expect(methodInput(m, undefined, accounts())).toEqual({ cardId: null, walletId: 'main' })
  })

  it('1: a card picked and then deleted goes back to how the row was paid', () => {
    expect(resolved(pickCard('x'), tx({ account_id: 'b' }))).toEqual({ cardId: null, walletId: 'b' })
    expect(resolved(pickCard('x'))).toEqual({ cardId: null, walletId: null })
    expect(resolved(pickCard('c1'), tx({ account_id: 'b' }))).toEqual({ cardId: 'c1', walletId: null })
  })

  const byCard = { payment_method: 'CREDIT_CARD', card_id: 'x', card_name_snapshot: 'บัตรเก่า' } as const

  it('2, editing: a card deleted while open shows as deleted and is picked', () => {
    expect(editing(tx(byCard))).toEqual(['จ่ายด้วย', 'บัญชีหลัก', 'ใบบี', 'บัตรสมมติ', '*บัตรเก่า (ลบแล้ว)'])
    expect(resolved(startMethod(tx(byCard)), tx(byCard))).toEqual({ cardId: undefined, walletId: null })
  })

  it('2, editing: changing only the title keeps the row on the deleted card, and no money moves', async () => {
    useData.setState({ transactions: [tx(byCard)] })
    const before = [balance('main'), balance('b')]
    // The form opened with the card still there, so its row names it; the store no longer has it.
    await press(<TransactionForm tx={rows()[0]} date={date} />)
    expect(rows()[0]).toMatchObject({ ...byCard, is_edited: true })
    expect(vi.mocked(transactionService.updateTransaction).mock.calls[0][1]).not.toHaveProperty('card_id')
    expect([balance('main'), balance('b')]).toEqual(before)
  })

  it('2, adding: a card named by the slip that is deleted falls back to the default wallet', () => {
    expect(resolveMethod(pickCard('x'), undefined, accounts(), cardsNow, 'x')).toEqual({ cardId: null, walletId: null })
  })

  it('shows a long card name cut short, with "(ลบแล้ว)" apart', () => {
    const long = 'บัตรชื่อยาวมากๆ'.repeat(5)
    useData.setState({ cards: [{ ...card, card_name: long } as never] })
    expect(renderToStaticMarkup(<TransactionForm date={date} />)).toContain(`<span class="min-w-0 truncate">${long}</span>`)
    expect(renderToStaticMarkup(<TransactionForm tx={tx({ ...byCard, card_name_snapshot: long })} date={date} />)).toContain('<span class="shrink-0">(ลบแล้ว)</span>')
  })
})

describe('JJ-70: changing the date', () => {
  const dayField = (node: ReactNode) => renderToStaticMarkup(node as ReactElement).match(/<input[^>]*type="date"[^>]*>/)?.[0]

  it.each([
    ['an expense', tx({})],
    ['an income', tx({ type: 'INCOME', category: 'รายรับ' })],
    ['a move between wallets', move()],
    ['a loan instalment', tx({ metadata: { loan_id: 'l' } })],
    ['a bill payment (JJ-67)', tx({ type: 'CARD_BILL_PAYMENT', card_id: 'c1' })],
  ])('can be done on %s, starting from its own day', (_, t) => {
    expect(dayField(<TransactionForm tx={t} date={date} />)).toContain('value="2026-12-20"')
  })

  it('is not offered when adding on a day of the calendar', () => {
    expect(dayField(<TransactionForm date={date} />)).toBeUndefined()
  })

  it('keeps the exact time and shows no toast when the day is left as it is', async () => {
    useData.setState({ transactions: [tx({})] })
    useUi.setState({ toast: null })
    await press(<TransactionForm tx={rows()[0]} date={date} />)
    expect(rows()[0].tx_date).toBe(date.toISOString())
    expect(useUi.getState().toast).toBeNull()
  })
})
