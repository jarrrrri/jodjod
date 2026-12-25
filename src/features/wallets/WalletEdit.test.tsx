// JJ-23: editing a wallet, from the button on its details to what is saved.
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Transaction } from '../../types/database'

// Nothing is saved anywhere: the services only record what they were given.
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/accountService', () => ({ addAccount: vi.fn(async () => {}), deleteAccount: vi.fn(async () => {}), updateAccount: vi.fn(async () => {}), listAccounts: vi.fn(async () => []) }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)
// The browser's back step, as the app's popstate handler does it: close the top sheets.
const go = vi.fn((n: number) => useUi.setState((s) => ({ sheets: s.sheets.slice(0, n) })))
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go })

const { WalletForm, WalletFormView } = await import('./WalletForm')
const { BASE_ERROR, changeWalletKind, closeWalletForm, editWalletForm, NAME_ERROR, saveWalletEdit, saveWalletForm, initialWalletForm, signedMoneyOnly, walletEditErrors } = await import('./WalletFormModel')
const { recordWalletExpense, updateAccount, useData, whenSaved } = await import('../../store/data')
const { useUi, openSheet } = await import('../../store/ui')
const { monthFlowAll, walletBalance, walletGroups, walletMonthFlow, walletsTotal } = await import('../../lib/wallets')
const { chatWallet, chatWallets } = await import('../chat-logger/payFrom')
const accountService = await import('../../services/accountService')
const { accountBalance } = await import('../../lib/accounts')
const { toNumber } = await import('../../lib/format')

// Made-up wallets and rows.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 1000 })
const ew = wallet({ id: 'ew', kind: 'ewallet', type: 'e-Wallet', name: 'วอลเล็ต', institution: 'แอปตัวอย่าง', base_amount: 1000, color: 5, show_in_chat: false, sort_order: 4 })
const fixed = wallet({ id: 'fixed', kind: 'save', type: 'ฝากประจำ', name: 'ฝากยาว', institution: 'ธนาคารตัวอย่าง', base_amount: 5000, color: 3, show_in_chat: false, sort_order: 9 })
const tx = (over: Partial<Transaction>): Transaction => ({
  id: 't1', user_id: 'u', tx_date: '2026-12-20T10:00:00', type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 300,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: 'ew', to_account_id: null, is_edited: false,
  metadata: {}, created_at: '2026-12-20T10:00:00', ...over,
})
const today = new Date('2026-12-20T15:00:00')

const get = (id: string) => useData.getState().accounts.find((a) => a.id === id)!
const balance = (id: string) => walletBalance(get(id), useData.getState().transactions)
const open = (id: string) => {
  openSheet({ kind: 'walletForm', id })
  return editWalletForm(get(id), useData.getState().transactions)
}
const typed = (base: string) => ({ base, baseTouched: true })
/** Until everything is saved and the toast has had its turn. */
const settle = async () => {
  await whenSaved()
  await new Promise((r) => setTimeout(r))
}

beforeEach(() => {
  vi.mocked(accountService.updateAccount).mockReset()
  vi.mocked(accountService.updateAccount).mockResolvedValue(undefined)
  go.mockClear()
  useData.setState({ accounts: [main, ew, fixed], transactions: [tx({})], cards: [], user: { id: 'u' } as never, status: 'ready' })
  useUi.setState({ tab: 'cards', walletDetailId: 'ew', sheets: [], toast: null })
})

describe('the form in edit mode', () => {
  it('is filled in with the wallet', () => {
    expect(open('ew')).toEqual({ kind: 'ewallet', name: 'วอลเล็ต', institution: 'แอปตัวอย่าง', base: '700', baseTouched: false, color: 5, showInChat: false, primary: false })
    const html = renderToStaticMarkup(<WalletForm id="ew" />)
    expect(html).toMatch(/aria-pressed="true"[^>]*>(?:(?!<\/button>).)*>e-Wallet</)
    // JJ-46: the balance is shown with 2 decimals; the form state keeps '700' and is not touched.
    for (const value of ['วอลเล็ต', 'แอปตัวอย่าง', '700.00']) expect(html).toContain(`value="${value}"`)
    expect(html).toMatch(/aria-pressed="true" aria-label="สีชมพู"/)
    expect(html).toMatch(/role="switch" aria-checked="false"/)
  })

  it('says it edits', () => {
    const html = renderToStaticMarkup(<WalletForm id="ew" />)
    expect(html).toContain('aria-label="แก้ไขบัญชี"')
    expect(html).toContain('>แก้ไขบัญชี</h2>')
    expect(html).toContain('aria-label="ยกเลิกการแก้ไข"')
    expect(html).toContain('>บันทึกการแก้ไข</button>')
    expect(html).toContain('แก้ให้ตรงกับยอดจริงได้ ส่วนต่างจะปรับที่ยอดยกมา ไม่นับเป็นรายรับหรือรายจ่าย')
    expect(html).not.toContain('เพิ่ม')
  })

  it('stays the empty add form without an id', () => {
    const html = renderToStaticMarkup(<WalletForm />)
    expect(html).toContain('>เพิ่มกระเป๋า</button>')
    expect(html).toContain('ใส่ยอดที่มีอยู่จริงตอนนี้')
    expect(html).not.toContain('แก้ไข')
    expect(html.match(/value=""/g)).toHaveLength(3)
  })

  it('keeps the colour and the chat switch when the kind changes', () => {
    const form = open('ew')
    expect(changeWalletKind(form, 'save')).toEqual({ ...form, kind: 'save' })
    expect(changeWalletKind(form, 'ewallet')).toBe(form)
  })

  it('checks the name always, and the balance only when a new one was typed', () => {
    const form = { ...open('ew'), base: '-300' }
    expect(walletEditErrors(form)).toEqual({})
    expect(walletEditErrors({ ...form, ...typed(' ') })).toEqual({})
    expect(walletEditErrors({ ...form, ...typed('1.2.3') })).toEqual({ base: BASE_ERROR })
    expect(walletEditErrors({ ...form, name: ' ' })).toEqual({ name: NAME_ERROR })
    const view = (over: object) => renderToStaticMarkup(<WalletFormView form={{ ...form, ...over }} editing tried onKind={() => {}} onChange={() => {}} onSubmit={() => {}} onClose={() => {}} />)
    expect(view({})).not.toContain('aria-invalid')
    expect(view(typed('1.2.3'))).toContain(BASE_ERROR)
  })
})

describe('a balance below zero in edit mode', () => {
  it.each([
    ['-30', '-30'], ['−300', '-300'], [' -1,500.50', '-1,500.50'], ['-฿300', '-300'], ['--5', '-5'], ['−-5', '-5'],
    ['5-3', '53'], ['300-', '300'], ['-3-0', '-30'], ['-', '-'], ['', ''], ['300', '300'], ['abc', ''],
  ])('reads %j in the field as %j', (text, field) => {
    expect(signedMoneyOnly(text)).toBe(field)
  })

  it.each([['-300', -300], ['-1,500.50', -1500.5], ['-.01', -0.01], ['-999999999999.99', -999999999999.99], ['-0', 0]])('saves %s as the balance', async (base, value) => {
    expect(saveWalletEdit('ew', { ...open('ew'), ...typed(base) })).toBe(true)
    await settle()
    expect(balance('ew')).toBe(value)
    // 300 went out, so the opening balance is 300 more.
    expect(get('ew').base_amount).toBeCloseTo(value + 300, 2)
    expect(accountService.updateAccount).toHaveBeenCalledWith('ew', expect.objectContaining({ base_amount: get('ew').base_amount }))
  })

  it.each(['-', '-.', '-,', '-1.2.3', '-1000000000000', '1000000000000', '-999999999999.999'])('refuses %s and stays open', async (base) => {
    const form = { ...open('ew'), ...typed(base) }
    expect(walletEditErrors(form)).toEqual({ base: BASE_ERROR })
    expect(saveWalletEdit('ew', form)).toBe(false)
    await settle()
    expect(accountService.updateAccount).not.toHaveBeenCalled()
    expect(get('ew')).toBe(ew)
    expect(useUi.getState().sheets).toHaveLength(1)
  })

  it('asks for a keyboard with a minus only for a wallet that is below zero', () => {
    const mode = (id?: string) => renderToStaticMarkup(<WalletForm id={id} />).match(/inputMode="(\w+)"/)![1]
    expect([mode(), mode('ew')]).toEqual(['decimal', 'decimal'])
    useData.setState({ transactions: [tx({ amount: 1500 })] })
    expect([mode(), mode('ew')]).toEqual(['decimal', 'text'])
  })

  it('is still refused when adding', () => {
    for (const base of ['-5', '-']) expect(saveWalletForm({ ...initialWalletForm(), name: 'ก', ...typed(base) })).toBe(false)
    expect(useData.getState().accounts).toHaveLength(3)
  })
})

describe('saving an edit', () => {
  it.each([['up', '900', 1200], ['down', '1.50', 301.5], ['to zero', '0', 300]])('moves the balance %s through the opening balance, with no new rows', async (_, base, opening) => {
    const { accounts, transactions } = useData.getState()
    const totalBefore = walletsTotal(accounts, transactions)
    const flows = () => [monthFlowAll(useData.getState().accounts, useData.getState().transactions, today), walletMonthFlow(get('ew'), useData.getState().transactions, today)]
    const flowsBefore = flows()
    expect(saveWalletEdit('ew', { ...open('ew'), ...typed(base) })).toBe(true)
    await settle()
    expect(get('ew').base_amount).toBe(opening)
    expect(balance('ew')).toBe(Number(base))
    expect(walletsTotal(useData.getState().accounts, transactions)).toBe(totalBefore - 700 + Number(base))
    expect(useData.getState().transactions).toBe(transactions)
    expect(flows()).toEqual(flowsBefore)
  })

  it('saves every field at once, goes back to the details and says so', async () => {
    saveWalletEdit('ew', { ...open('ew'), name: ' ชื่อใหม่ ', institution: ' อีกแอป ', color: 2, showInChat: true })
    expect(get('ew')).toMatchObject({ name: 'ชื่อใหม่', institution: 'อีกแอป', color: 2, show_in_chat: true, base_amount: 1000, sort_order: 4 })
    expect(useUi.getState()).toMatchObject({ sheets: [], walletDetailId: 'ew', toast: null })
    await settle()
    expect(accountService.updateAccount).toHaveBeenCalledWith('ew', expect.objectContaining({ name: 'ชื่อใหม่', color: 2, show_in_chat: true }))
    expect(useUi.getState().toast).toBe('บันทึกการแก้ไข “ชื่อใหม่” แล้ว')
  })

  it.each([['not touched', {}], ['cleared', typed('')]])('keeps the balance of the moment of saving when the field is %s', async (_, over) => {
    const form = { ...open('ew'), ...over, name: 'ใหม่' }
    await recordWalletExpense('ew', 50, 'น้ำ', { category: 'อาหาร', category_id: null })
    saveWalletEdit('ew', form)
    await settle()
    expect(get('ew')).toMatchObject({ name: 'ใหม่', base_amount: 1000 })
    expect(balance('ew')).toBe(650)
  })

  it.each([['not touched', {}], ['cleared', typed('')]])('renames a wallet below zero, balance %s', async (_, over) => {
    useData.setState({ transactions: [tx({ amount: 1500.25 })] })
    const form = open('ew')
    expect(form.base).toBe('-500.25')
    expect(saveWalletEdit('ew', { ...form, ...over, name: 'ใหม่' })).toBe(true)
    await settle()
    expect(get('ew')).toMatchObject({ name: 'ใหม่', base_amount: 1000 })
    expect(balance('ew')).toBe(-500.25)
  })

  it.each([{}, typed('')])('does not send a balance that was not typed in, so another device\'s stays: %o', async (over) => {
    saveWalletEdit('ew', { ...open('ew'), ...over, name: 'ใหม่' })
    await settle()
    const [, patch] = vi.mocked(accountService.updateAccount).mock.calls[0]
    expect(patch).toMatchObject({ name: 'ใหม่' })
    expect(patch).not.toHaveProperty('base_amount')
    expect(patch).not.toHaveProperty('value_updated_at')
    expect(balance('ew')).toBe(700)
  })

  it('keeps the type when the kind stays, even after trying another', async () => {
    const form = open('fixed')
    saveWalletEdit('fixed', { ...changeWalletKind(changeWalletKind(form, 'bank'), 'save'), name: 'ใหม่' })
    await settle()
    expect(get('fixed')).toMatchObject({ kind: 'save', type: 'ฝากประจำ', name: 'ใหม่', sort_order: 9 })
  })

  it('clears the institution when the wallet becomes cash', async () => {
    saveWalletEdit('ew', changeWalletKind(open('ew'), 'cash'))
    await settle()
    expect(get('ew')).toMatchObject({ kind: 'cash', type: 'เงินสด', institution: null, color: 5, show_in_chat: false, sort_order: 4 })
  })

  it('goes to the end of the other group when the kind moves it there', async () => {
    saveWalletEdit('ew', changeWalletKind(open('ew'), 'save'))
    saveWalletEdit('fixed', changeWalletKind(open('fixed'), 'bank'))
    await settle()
    expect(get('ew')).toMatchObject({ kind: 'save', type: 'ออมทรัพย์', sort_order: 10 })
    expect(get('fixed')).toMatchObject({ kind: 'bank', type: 'บัญชีธนาคาร', sort_order: 1 })
  })

  it('leaves the default wallet the default, whatever its name and kind', async () => {
    useData.setState({ transactions: [tx({ account_id: null })] })
    saveWalletEdit('main', { ...changeWalletKind(open('main'), 'cash'), name: 'เงินสดหลัก', ...typed('800') })
    await settle()
    expect(get('main')).toMatchObject({ kind: 'cash', name: 'เงินสดหลัก', is_default: true, base_amount: 1100, sort_order: 0 })
    expect(balance('main')).toBe(800)
    expect(vi.mocked(accountService.updateAccount).mock.calls[0][1]).not.toHaveProperty('is_default')
  })

  it('puts everything back, with no success toast, when saving fails', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(accountService.updateAccount).mockRejectedValueOnce(new Error('offline'))
    saveWalletEdit('ew', { ...changeWalletKind(open('ew'), 'save'), name: 'ล้ม', ...typed('1') })
    expect(get('ew').name).toBe('ล้ม')
    await settle()
    expect(get('ew')).toEqual(ew)
    expect(useUi.getState().toast).toBe('บันทึกไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่')
    error.mockRestore()
  })

  it('saves once and goes back once when pressed again before the page has closed', async () => {
    const saved = { current: false }
    const form = open('ew')
    go.mockImplementationOnce(() => {}) // the browser has not gone back yet
    expect(saveWalletEdit('ew', form, saved)).toBe(true)
    expect(saveWalletEdit('ew', form, saved)).toBe(true)
    closeWalletForm(saved)
    await settle()
    expect(accountService.updateAccount).toHaveBeenCalledTimes(1)
    expect(go).toHaveBeenCalledTimes(1)
  })

  it('stays open and saves nothing with a wrong name or balance', async () => {
    const form = open('ew')
    expect(saveWalletEdit('ew', { ...form, name: '' })).toBe(false)
    expect(saveWalletEdit('ew', { ...form, ...typed('1.2.3') })).toBe(false)
    await settle()
    expect(accountService.updateAccount).not.toHaveBeenCalled()
    expect(useUi.getState().sheets).toEqual([{ kind: 'walletForm', id: 'ew' }])
  })

  it('changes nothing when closed', () => {
    open('ew')
    closeWalletForm({ current: false })
    expect(get('ew')).toBe(ew)
    expect(useUi.getState()).toMatchObject({ sheets: [], walletDetailId: 'ew' })
  })

  it('says so when the wallet was deleted meanwhile', async () => {
    const form = open('ew')
    useData.setState({ accounts: [main] })
    saveWalletEdit('ew', form)
    await settle()
    expect(accountService.updateAccount).not.toHaveBeenCalled()
    expect(useData.getState().accounts).toEqual([main])
    expect(useUi.getState().toast).toBe('ไม่พบกระเป๋านี้ อาจถูกลบไปแล้ว')
  })
})

describe('a balance typed in, against what is recorded', () => {
  it('wins over a row that came in while the form was open', async () => {
    const form = { ...open('ew'), ...typed('900') }
    await recordWalletExpense('ew', 50, 'น้ำ', { category: 'อาหาร', category_id: null })
    saveWalletEdit('ew', form)
    await settle()
    expect(balance('ew')).toBe(900)
    expect(get('ew').base_amount).toBe(1250)
  })

  it('is the balance of the default wallet with every sort of row, across months and years', async () => {
    const rows = [
      tx({ id: 'a', account_id: null, amount: 99.99, tx_date: '2025-12-31T23:59:00' }),
      tx({ id: 'b', account_id: null, type: 'INCOME', amount: 0.1, tx_date: '2026-11-30T10:00:00' }),
      tx({ id: 'c', account_id: null, type: 'CARD_BILL_PAYMENT', amount: 200.2 }),
      tx({ id: 'd', account_id: 'fixed', type: 'TRANSFER', amount: 300, metadata: { transfer: 'deposit' } }),
      tx({ id: 'e', account_id: 'ew', to_account_id: 'main', type: 'TRANSFER', amount: 45.45, metadata: { transfer: 'wallet' } }),
      tx({ id: 'f', account_id: 'main', to_account_id: 'ew', type: 'TRANSFER', amount: 0.01, metadata: { transfer: 'wallet' } }),
    ]
    useData.setState({ transactions: rows })
    const others = () => [balance('ew'), balance('fixed'), monthFlowAll(useData.getState().accounts, rows, today)]
    const before = others()
    saveWalletEdit('main', { ...open('main'), ...typed('0.30') })
    await settle()
    expect(balance('main')).toBe(0.3)
    expect(others()).toEqual(before)
  })

  it('is the opening balance of a wallet with no rows', async () => {
    useData.setState({ transactions: [] })
    saveWalletEdit('ew', { ...open('ew'), ...typed('-12.34') })
    await settle()
    expect(get('ew').base_amount).toBe(-12.34)
    expect(balance('ew')).toBe(-12.34)
  })
})

describe('the default wallet moved to savings', () => {
  it('stays the default, goes last in savings, and keeps its place as the chat choice', async () => {
    saveWalletEdit('main', changeWalletKind(open('main'), 'save'))
    await settle()
    const { accounts } = useData.getState()
    expect(get('main')).toMatchObject({ kind: 'save', is_default: true, show_in_chat: true, sort_order: 10 })
    expect(balance('main')).toBe(1000)
    expect(walletGroups(accounts).map((g) => g.wallets.map((w) => w.id))).toEqual([['ew'], ['main', 'fixed']])
    const picked = chatWallet(accounts, null)
    expect(picked?.id).toBe('main')
    expect(chatWallets(accounts, picked).map((w) => w.id)).toEqual(['main'])
    // JJ-39: the default wallet comes first of the whole row, even in savings.
    useData.setState({ accounts: accounts.map((a) => (a.id === 'ew' ? { ...a, show_in_chat: true } : a)) })
    expect(chatWallets(useData.getState().accounts, picked).map((w) => w.id)).toEqual(['main', 'ew'])
  })
})

describe('after a save that failed', () => {
  it('can be saved again, with the same result as a first save', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(accountService.updateAccount).mockRejectedValueOnce(new Error('offline'))
    const change = () => saveWalletEdit('ew', { ...changeWalletKind(open('ew'), 'save'), ...typed('-5') })
    change()
    await settle()
    expect(get('ew')).toEqual(ew)
    expect(balance('ew')).toBe(700)
    change()
    await settle()
    expect(get('ew')).toMatchObject({ kind: 'save', sort_order: 10, base_amount: 295 })
    expect(useUi.getState().toast).toBe('บันทึกการแก้ไข “วอลเล็ต” แล้ว')
    error.mockRestore()
  })
})

describe('an investment, saved by its own form through updateAccount', () => {
  it('keeps its place, colour and chat switch', async () => {
    const port = wallet({ id: 'port', kind: 'invest', type: 'หุ้น', name: 'พอร์ตทดลอง', base_amount: 2000, color: 4, show_in_chat: false, sort_order: 2 })
    useData.setState({ accounts: [main, ew, fixed, port] })
    await updateAccount('port', { kind: 'invest', type: 'คริปโต', name: 'พอร์ตทดลอง', institution: '', value: 2500 })
    expect(get('port')).toMatchObject({ type: 'คริปโต', base_amount: 2500, sort_order: 2, color: 4, show_in_chat: false })
  })

  // JJ-106: the value typed in (as the money field hands it over, with commas) replaces the old one, never adds to it.
  it.each([
    ['a portfolio', 'invest' as const, 'หุ้น'],
    ['a savings account', 'save' as const, 'ฝากประจำ'],
  ])('saves exactly the new value of %s, rows recorded since included', async (_, kind, type) => {
    const acc = wallet({ id: 'acc', kind, type, name: 'ทดสอบ', base_amount: 8000, show_in_chat: false, sort_order: 3 })
    const deposit = tx({ id: 'dep', type: 'TRANSFER', item_title: 'ฝาก', amount: 2000, account_id: 'acc', metadata: { transfer: 'deposit' } })
    useData.setState({ accounts: [main, acc], transactions: [deposit] })
    expect(accountBalance(get('acc'), useData.getState().transactions)).toBe(10000)
    await updateAccount('acc', { kind, type, name: 'ทดสอบ', institution: '', value: toNumber('12,500') })
    expect(accountBalance(get('acc'), useData.getState().transactions)).toBe(12500)
  })
})
