// JJ-39: "ตั้งเป็นบัญชีหลัก" in the wallet form, from the checkbox to the store. All data is made up.
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/accountService', () => ({
  addAccount: vi.fn(async () => {}), updateAccount: vi.fn(async () => {}), setDefaultWallet: vi.fn(async () => {}), listAccounts: vi.fn(async () => []),
}))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', { setTimeout: globalThis.setTimeout, clearTimeout: globalThis.clearTimeout, addEventListener: () => {}, removeEventListener: () => {} })
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })
vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} })

const { WalletFormView } = await import('./WalletForm')
const { editWalletForm, initialWalletForm, pickWalletKind, saveWalletEdit, saveWalletForm } = await import('./WalletFormModel')
const { useData, whenSaved } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const accountService = await import('../../services/accountService')

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'ใบหลัก', is_default: true, sort_order: 0, base_amount: 1000 })
const b = wallet({ id: 'b', kind: 'ewallet', type: 'e-Wallet', name: 'ใบบี', base_amount: 500, show_in_chat: false })
const save = wallet({ id: 'sv', kind: 'save', type: 'ออมทรัพย์', name: 'เงินเก็บ', sort_order: 5, show_in_chat: false })

const noop = () => {}
const view = (form: ReturnType<typeof initialWalletForm>, extra: { editing?: boolean; editingIsDefault?: boolean } = {}) =>
  renderToStaticMarkup(<WalletFormView form={form} defaultName="ใบหลัก" tried={false} onKind={noop} onChange={noop} onSubmit={noop} onClose={noop} {...extra} />)
const flush = async () => {
  await whenSaved()
  await new Promise((r) => setTimeout(r, 0))
}

beforeEach(() => {
  vi.mocked(accountService.setDefaultWallet).mockReset().mockResolvedValue(undefined)
  vi.mocked(accountService.addAccount).mockReset().mockResolvedValue(undefined)
  vi.mocked(accountService.updateAccount).mockReset().mockResolvedValue(undefined)
  useData.setState({ accounts: [main, b, save], transactions: [], cards: [], categories: [], user: { id: 'u' } as never, status: 'ready' })
  useUi.setState({ sheets: [{ kind: 'walletForm' }] as never, toast: null })
})

describe('the checkbox', () => {
  it('is under the colours, above the chat switch, unticked for a new wallet, with the hint of that case', () => {
    const html = view(initialWalletForm())
    expect(html.indexOf('สีกระเป๋า')).toBeLessThan(html.indexOf('ตั้งเป็นบัญชีหลัก'))
    expect(html.indexOf('ตั้งเป็นบัญชีหลัก')).toBeLessThan(html.indexOf('แสดงในปุ่ม'))
    expect(html).toMatch(/type="checkbox"(?![^>]*checked)/)
    expect(html).toContain('บัญชีหลักตอนนี้คือ “ใบหลัก”')
  })

  it('ticked: purple box, badge, the "will change" hint', () => {
    const html = view({ ...initialWalletForm(), primary: true })
    expect(html).toMatch(/type="checkbox"[^>]*checked/)
    expect(html).toContain('bg-indigo-50')
    expect(html).toContain('จะเปลี่ยนบัญชีหลักจาก “ใบหลัก” มาเป็นบัญชีนี้')
  })

  it('editing the default wallet: ticked and disabled', () => {
    const html = view(editWalletForm(main, []), { editing: true, editingIsDefault: true })
    expect(html).toMatch(/type="checkbox"[^>]*checked=""[^>]*disabled=""|type="checkbox"[^>]*disabled=""[^>]*checked=""/)
    expect(html).toContain('บัญชีนี้เป็นบัญชีหลักอยู่')
  })

  it('is on for every kind', () => {
    for (const kind of ['bank', 'ewallet', 'cash', 'save'] as const) expect(view(pickWalletKind(initialWalletForm(), kind))).toContain('ตั้งเป็นบัญชีหลัก')
  })
})

describe('saving', () => {
  it('new wallet + ticked: added, then made the default, with the toast', async () => {
    expect(saveWalletForm({ ...initialWalletForm(), name: 'ใบใหม่', base: '100', primary: true })).toBe(true)
    await flush()
    const added = useData.getState().accounts.find((a) => a.name === 'ใบใหม่')!
    expect(accountService.setDefaultWallet).toHaveBeenCalledWith(added.id)
    expect(added.is_default).toBe(true)
    expect(accountService.addAccount).toHaveBeenCalledWith(expect.objectContaining({ is_default: false }))
    expect(useUi.getState().toast).toBe('เพิ่ม “ใบใหม่” และตั้งเป็นบัญชีหลักแล้ว')
  })

  it('new wallet, not ticked: setDefaultWallet is not called', async () => {
    saveWalletForm({ ...initialWalletForm(), name: 'ใบใหม่' })
    await flush()
    expect(accountService.setDefaultWallet).not.toHaveBeenCalled()
    expect(useData.getState().accounts.find((a) => a.is_default)?.id).toBe('main')
    expect(useUi.getState().toast).toBe('เพิ่ม “ใบใหม่” แล้ว')
  })

  it('edit another wallet + ticked: the default moves, the old name is in the toast', async () => {
    saveWalletEdit('b', { ...editWalletForm(b, []), primary: true, showInChat: true })
    await flush()
    expect(accountService.setDefaultWallet).toHaveBeenCalledWith('b')
    expect(useData.getState().accounts.filter((a) => a.is_default).map((a) => a.id)).toEqual(['b'])
    expect(useUi.getState().toast).toBe('ตั้ง “ใบบี” เป็นบัญชีหลักแทน “ใบหลัก” แล้ว')
  })

  it('a savings wallet can be the default', async () => {
    saveWalletEdit('sv', { ...editWalletForm(save, []), primary: true, showInChat: true })
    await flush()
    expect(useData.getState().accounts.find((a) => a.id === 'sv')?.is_default).toBe(true)
  })

  it('editing the default, still ticked: the plain toast and no switch', async () => {
    saveWalletEdit('main', editWalletForm(main, []))
    await flush()
    expect(accountService.setDefaultWallet).not.toHaveBeenCalled()
    expect(useUi.getState().toast).toBe('บันทึกการแก้ไข “ใบหลัก” แล้ว')
  })

  it('the switch fails: the edit stays, the default goes back', async () => {
    vi.mocked(accountService.setDefaultWallet).mockRejectedValue(new Error('x'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    saveWalletEdit('b', { ...editWalletForm(b, []), name: 'ใบบีใหม่', primary: true, showInChat: true })
    await flush()
    const accounts = useData.getState().accounts
    expect(accounts.find((a) => a.id === 'b')).toMatchObject({ name: 'ใบบีใหม่', is_default: false })
    expect(accounts.find((a) => a.id === 'main')?.is_default).toBe(true)
    expect(useUi.getState().toast).toContain('ไม่สำเร็จ')
  })

  it('the add fails after the switch fails: the wallet stays, not the default', async () => {
    vi.mocked(accountService.setDefaultWallet).mockRejectedValue(new Error('x'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    saveWalletForm({ ...initialWalletForm(), name: 'ใบใหม่', primary: true })
    await flush()
    const accounts = useData.getState().accounts
    expect(accounts.find((a) => a.name === 'ใบใหม่')?.is_default).toBe(false)
    expect(accounts.find((a) => a.id === 'main')?.is_default).toBe(true)
    expect(useUi.getState().toast).toContain('ไม่สำเร็จ')
  })
})
