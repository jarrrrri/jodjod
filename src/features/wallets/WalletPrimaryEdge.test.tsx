// JJ-39 edge cases (tester): balances after the switch, the new id of an added wallet, double taps,
// a failing switch, the default deleted after the order changed. All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/accountService', () => ({
  addAccount: vi.fn(async () => {}), updateAccount: vi.fn(async () => {}), setDefaultWallet: vi.fn(async () => {}), archiveWallet: vi.fn(async () => {}),
  deleteAccount: vi.fn(async () => {}), listAccounts: vi.fn(async () => []),
}))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, addEventListener: () => {}, removeEventListener: () => {} })
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })
const memory = new Map<string, string>()
vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v), removeItem: (k: string) => void memory.delete(k) })

const { changeWalletKind, editWalletForm, initialWalletForm, saveWalletEdit, saveWalletForm, withPrimaryChoice } = await import('./WalletFormModel')
const { archiveWallet, useData, whenSaved } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { walletBalance, walletGroups, walletsTotal } = await import('../../lib/wallets')
const { chatWallet, chatWallets } = await import('../chat-logger/payFrom')
const accountService = await import('../../services/accountService')

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'a', name: 'ใบเอ', is_default: true, sort_order: 0, base_amount: 1000 })
const b = wallet({ id: 'b', kind: 'ewallet', type: 'e-Wallet', name: 'ใบบี', base_amount: 500, show_in_chat: false, sort_order: 4 })
const cash = wallet({ id: 'cash', kind: 'cash', type: 'เงินสด', name: 'เงินสด', sort_order: 2, show_in_chat: false })
const sv = wallet({ id: 'sv', kind: 'save', type: 'ออมทรัพย์', name: 'เงินเก็บ', sort_order: 1, show_in_chat: false })
const fund = wallet({ id: 'fund', kind: 'invest', type: 'กองทุนรวม', name: 'พอร์ต', sort_order: 9 })
const spend = (amount: number): Transaction =>
  ({
    id: `t${amount}`, user_id: 'u', tx_date: '2026-12-20T10:00:00', type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount,
    payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false, metadata: {}, created_at: '',
  }) as Transaction

const flush = async () => {
  await whenSaved()
  await new Promise((r) => setTimeout(r, 0))
}
const accounts = () => useData.getState().accounts
const get = (id: string) => accounts().find((x) => x.id === id)!
const defaults = () => accounts().filter((x) => x.is_default).map((x) => x.id)

beforeEach(() => {
  for (const f of Object.values(accountService)) if (vi.isMockFunction(f)) f.mockReset().mockResolvedValue(undefined as never)
  vi.spyOn(console, 'error').mockImplementation(() => {})
  memory.clear()
  useData.setState({ accounts: [main, b, cash, sv, fund], transactions: [], cards: [], categories: [], user: { id: 'u' } as never, status: 'ready' })
  useUi.setState({ sheets: [{ kind: 'walletForm' }] as never, toast: null, chatWalletId: null })
})

describe('balances after setting another wallet as the default (ticket example)', () => {
  it('A 1,000 with chat 300, B 500: A 700, B 500, total unchanged', async () => {
    useData.setState({ transactions: [spend(300)] })
    const rows = () => useData.getState().transactions
    expect([walletBalance(get('a'), rows()), walletBalance(get('b'), rows())]).toEqual([700, 500])
    const before = walletsTotal(accounts(), rows())
    saveWalletEdit('b', { ...editWalletForm(b, []), primary: true, showInChat: true })
    await flush()
    expect(defaults()).toEqual(['b'])
    expect([walletBalance(get('a'), rows()), walletBalance(get('b'), rows())]).toEqual([700, 500])
    expect(walletsTotal(accounts(), rows())).toBe(before)
  })
})

describe('a new wallet ticked as the default', () => {
  it('finds its own id when another wallet has the same name', async () => {
    useData.setState({ accounts: [main, wallet({ id: 'dup', name: 'ใบซ้ำ', sort_order: 3 })] })
    saveWalletForm({ ...initialWalletForm(), name: 'ใบซ้ำ', primary: true })
    await flush()
    const created = accounts().filter((x) => x.name === 'ใบซ้ำ' && x.id !== 'dup')
    expect(created).toHaveLength(1)
    expect(accountService.setDefaultWallet).toHaveBeenCalledTimes(1)
    expect(accountService.setDefaultWallet).toHaveBeenCalledWith(created[0].id)
    expect(defaults()).toEqual([created[0].id])
  })

  it('a savings wallet added and ticked is first of savings and picked by the chat', async () => {
    saveWalletForm({ ...initialWalletForm('save'), name: 'ฝากใหม่', primary: true, showInChat: false })
    await flush()
    const id = defaults()[0]
    expect(get(id).kind).toBe('save')
    expect(walletGroups(accounts())[1].wallets.map((x) => x.id)).toEqual([id, 'sv'])
    expect(chatWallet(accounts(), useUi.getState().chatWalletId)?.id).toBe(id)
    expect(chatWallets(accounts(), undefined)[0].id).toBe(id)
  })
})

describe('editing a non-default wallet: kind and the box together', () => {
  it('ewallet changed to savings and ticked: default, first of savings, shown in chat, chat picks it', async () => {
    const form = { ...changeWalletKind(editWalletForm(b, []), 'save'), primary: true, showInChat: true }
    saveWalletEdit('b', form)
    await flush()
    expect(get('b')).toMatchObject({ kind: 'save', is_default: true, show_in_chat: true })
    expect(defaults()).toEqual(['b'])
    expect(walletGroups(accounts())[1].wallets.map((x) => x.id)).toEqual(['b', 'sv'])
    expect(chatWallets(accounts(), undefined).map((x) => x.id)).toEqual(['b', 'a'])
    expect(chatWallet(accounts(), null)?.id).toBe('b')
    expect(useUi.getState().toast).toBe('ตั้ง “ใบบี” เป็นบัญชีหลักแทน “ใบเอ” แล้ว')
  })

  it('the chat had picked that wallet: the pick is forgotten, the default wallet is used', async () => {
    useUi.setState({ chatWalletId: 'b' })
    saveWalletEdit('b', { ...editWalletForm(b, []), primary: true, showInChat: true })
    await flush()
    expect(useUi.getState().chatWalletId).toBeNull()
    expect(chatWallet(accounts(), null)?.id).toBe('b')
  })
})

describe('double tap on save', () => {
  it('add: one wallet, one switch', async () => {
    const ref = { current: false }
    const form = { ...initialWalletForm(), name: 'ใบใหม่', primary: true }
    saveWalletForm(form, ref)
    saveWalletForm(form, ref)
    await flush()
    expect(accounts().filter((x) => x.name === 'ใบใหม่')).toHaveLength(1)
    expect(accountService.addAccount).toHaveBeenCalledTimes(1)
    expect(accountService.setDefaultWallet).toHaveBeenCalledTimes(1)
  })

  it('edit: one update, one switch', async () => {
    const ref = { current: false }
    const form = { ...editWalletForm(b, []), primary: true, showInChat: true }
    saveWalletEdit('b', form, ref)
    saveWalletEdit('b', form, ref)
    await flush()
    expect(accountService.updateAccount).toHaveBeenCalledTimes(1)
    expect(accountService.setDefaultWallet).toHaveBeenCalledTimes(1)
  })
})

describe('setDefaultWallet fails', () => {
  beforeEach(() => {
    vi.mocked(accountService.setDefaultWallet).mockRejectedValue(new Error('offline'))
  })

  it('add: the wallet stays, the default is the old one, the chat still picks it', async () => {
    saveWalletForm({ ...initialWalletForm(), name: 'ใบใหม่', primary: true })
    await flush()
    expect(accounts().some((x) => x.name === 'ใบใหม่')).toBe(true)
    expect(defaults()).toEqual(['a'])
    expect(chatWallet(accounts(), null)?.id).toBe('a')
  })

  it('edit: the fields stay, the default is the old one', async () => {
    saveWalletEdit('b', { ...editWalletForm(b, []), name: 'ใบบีใหม่', primary: true, showInChat: true })
    await flush()
    expect(get('b').name).toBe('ใบบีใหม่')
    expect(defaults()).toEqual(['a'])
  })

  // Ticket point 4: "ขึ้น toast ผิดพลาดของ JJ-38". The store shows its error first, then the form
  // shows its plain "added" toast over it, so the user never sees the error.
  it('add: the error toast of the store is what stays on screen', async () => {
    saveWalletForm({ ...initialWalletForm(), name: 'ใบใหม่', primary: true })
    await flush()
    expect(useUi.getState().toast).toContain('ไม่สำเร็จ')
  })

  it('edit: the error toast of the store is what stays on screen', async () => {
    saveWalletEdit('b', { ...editWalletForm(b, []), primary: true, showInChat: true })
    await flush()
    expect(useUi.getState().toast).toContain('ไม่สำเร็จ')
  })
})

describe('archived wallets and investment accounts', () => {
  const archived = wallet({ id: 'old', name: 'ใบเก่า', sort_order: -1, is_default: true, archived_at: '2026-12-01T00:00:00' })
  const stale = [archived, { ...main, is_default: false }, { ...fund, is_default: true }, b]

  it('never first in a group or in the chat row, even with a stale is_default', () => {
    expect(walletGroups(stale.filter((x) => x.kind !== 'invest' && !x.archived_at))[0].wallets.map((x) => x.id)).toEqual(['a', 'b'])
    expect(chatWallets(stale, undefined).map((x) => x.id)).toEqual(['a'])
    expect(chatWallets(stale, b).map((x) => x.id)).toEqual(['a', 'b'])
  })

  it('an investment account is in no group, whatever its is_default', () => {
    expect(walletGroups([{ ...fund, is_default: true }, b]).flatMap((g) => g.wallets).map((x) => x.id)).toEqual(['b'])
  })

  it('setting an archived wallet or an investment account as the default changes nothing', async () => {
    useData.setState({ accounts: [main, fund, { ...b, archived_at: '2026-12-01T00:00:00' }] })
    saveWalletEdit('b', { ...editWalletForm(b, []), primary: true })
    await flush()
    expect(accountService.setDefaultWallet).not.toHaveBeenCalled()
    expect(defaults()).toEqual(['a'])
  })
})

describe('deleting the default after the default-first order (JJ-38 trap)', () => {
  it('default moved to a spending wallet with a high sort_order: delete it, the first by sort_order inherits', async () => {
    saveWalletEdit('b', { ...editWalletForm(b, []), primary: true, showInChat: true })
    await flush()
    await archiveWallet('b')
    await flush()
    // Spending wallets by sort_order are a (0) then cash (2); savings sv (1) comes after the spending group.
    expect(defaults()).toEqual(['a'])
  })

  it('default is a savings wallet: delete it, the first spending wallet by sort_order inherits, not the other savings', async () => {
    const sv2 = wallet({ id: 'sv2', kind: 'save', type: 'ออมทรัพย์', name: 'เงินเก็บสอง', sort_order: -5, show_in_chat: false })
    useData.setState({ accounts: [main, b, cash, sv, sv2, fund] })
    saveWalletEdit('sv', { ...editWalletForm(sv, []), primary: true, showInChat: true })
    await flush()
    expect(walletGroups(accounts())[1].wallets.map((x) => x.id)).toEqual(['sv', 'sv2'])
    await archiveWallet('sv')
    await flush()
    expect(defaults()).toEqual(['a'])
  })

  it('old default is not the first by sort_order: after the switch and a delete, the order is sort_order again', async () => {
    useData.setState({ accounts: [wallet({ id: 'x', name: 'เอ็กซ์', is_default: true, sort_order: 7 }), wallet({ id: 'y', name: 'วาย', sort_order: 3 }), wallet({ id: 'z', name: 'แซด', sort_order: 5 }), sv] })
    saveWalletEdit('z', { ...editWalletForm(get('z'), []), primary: true })
    await flush()
    await archiveWallet('z')
    await flush()
    expect(defaults()).toEqual(['y'])
    expect(walletGroups(accounts().filter((x) => !x.archived_at))[0].wallets.map((x) => x.id)).toEqual(['y', 'x'])
  })
})

describe('edit form: only an explicit tick switches the default', () => {
  it('opened as default, moved away meanwhile, box never touched: saving does not take the default back', async () => {
    useData.setState({ accounts: [main, b] })
    const opened = editWalletForm({ ...b, is_default: true }, [])
    expect(opened.primary).toBe(true)
    saveWalletEdit('b', withPrimaryChoice(opened, true, false))
    await flush()
    expect(accountService.setDefaultWallet).not.toHaveBeenCalled()
    expect(useData.getState().accounts.find((x) => x.id === 'a')?.is_default).toBe(true)
  })

  it('an explicit tick still switches, and the add form is not changed', async () => {
    const ticked = { ...editWalletForm(b, []), primary: true }
    expect(withPrimaryChoice(ticked, true, true).primary).toBe(true)
    expect(withPrimaryChoice({ ...initialWalletForm(), primary: true }, false, false).primary).toBe(true)
    useData.setState({ accounts: [main, b] })
    saveWalletEdit('b', withPrimaryChoice(ticked, true, true))
    await flush()
    expect(accountService.setDefaultWallet).toHaveBeenCalledWith('b')
  })
})
