// JJ-24: deleting a wallet, from the button on its details to what is saved and what is left.
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Transaction } from '../../types/database'

// Nothing is saved anywhere: the services only record what they were given.
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/accountService', () => ({ addAccount: vi.fn(), deleteAccount: vi.fn(), updateAccount: vi.fn(), archiveWallet: vi.fn(), setDefaultWallet: vi.fn(), listAccounts: vi.fn(async () => []) }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(), updateTransaction: vi.fn(), deleteTransaction: vi.fn(), listTransactions: vi.fn(async () => []) }))

// A browser history of our own: go() fires popstate on the next tick, like a browser.
let entries: unknown[] = [null]
let at = 0
const listeners = new Set<(e: { state: unknown }) => void>()
vi.stubGlobal('window', {
  setTimeout: globalThis.setTimeout,
  clearTimeout: globalThis.clearTimeout,
  addEventListener: (_: string, f: (e: { state: unknown }) => void) => void listeners.add(f),
  removeEventListener: () => {},
})
vi.stubGlobal('history', {
  pushState: (state: unknown) => {
    entries = [...entries.slice(0, at + 1), state]
    at = entries.length - 1
  },
  replaceState: (state: unknown) => void (entries[at] = state),
  go: (n: number) => {
    at = Math.max(0, Math.min(entries.length - 1, at + n))
    setTimeout(() => listeners.forEach((f) => f({ state: entries[at] })))
  },
})
const memory = new Map<string, string>()
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
})

const { archiveWallet, deleteTransaction, editTransaction, recordWalletTransfer, setDirection, updateAccount, useData, whenSaved } = await import('../../store/data')
const { listenToBack, openSheet, openWalletDetail, useUi } = await import('../../store/ui')
const { monthFlowAll, walletBalance, walletOf, walletsTotal } = await import('../../lib/wallets')
const { chatWallet, chatWallets, loadPickedWallet, savePickedWallet, walletsOfItems } = await import('../chat-logger/payFrom')
const { deleteWallet, transferFirst } = await import('./WalletDeleteModel')
const { WalletDeleteSheet } = await import('./WalletDeleteSheet')
const { WalletDetail } = await import('./WalletDetail')
const { WalletFlowSheet } = await import('./WalletFlowSheet')
const { WalletList } = await import('./WalletList')
const { walletRows } = await import('./WalletDetailRows')
const { editWalletForm, saveWalletEdit } = await import('./WalletFormModel')
const accountService = await import('../../services/accountService')
listenToBack()

// Made-up wallets and rows.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 1000 })
const b = wallet({ id: 'b', kind: 'ewallet', type: 'e-Wallet', name: 'ใบบี', base_amount: 500, color: 5 })
const c = wallet({ id: 'c', name: 'ใบซี', base_amount: 50, sort_order: 2 })
let n = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`, user_id: 'u', tx_date: '2026-12-20T10:00:00', type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 300,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: 'b', to_account_id: null, is_edited: false,
  metadata: {}, created_at: '2026-12-20T10:00:00', ...over,
})
const today = new Date('2026-12-20T15:00:00')

/** Server rendering reads a store's initial state, so the test writes to both. */
function set<T extends object>(store: { setState: (p: Partial<T>) => void; getInitialState: () => T }, patch: Partial<T>) {
  store.setState(patch)
  Object.assign(store.getInitialState(), patch)
}
/** Renders with the stores as they are now. */
function render(node: React.ReactNode) {
  Object.assign(useData.getInitialState(), useData.getState())
  Object.assign(useUi.getInitialState(), useUi.getState())
  return renderToStaticMarkup(node)
}
const get = (id: string) => useData.getState().accounts.find((a) => a.id === id)!
const rows = () => useData.getState().transactions
const balance = (id: string) => walletBalance(get(id), rows())
const total = () => walletsTotal(useData.getState().accounts, rows())
const settle = async () => {
  await whenSaved()
  await new Promise((r) => setTimeout(r, 1))
}

beforeEach(() => {
  vi.mocked(accountService.updateAccount).mockReset()
  vi.mocked(accountService.deleteAccount).mockReset()
  vi.mocked(accountService.archiveWallet).mockReset()
  vi.mocked(accountService.setDefaultWallet).mockReset()
  memory.clear()
  entries = [null]
  at = 0
  set(useData, { accounts: [main, b, c], transactions: [tx({ id: 'food' })], cards: [], categories: [], user: { id: 'u' } as never, status: 'ready' })
  set(useUi, { tab: 'cards', walletDetailId: null, chatWalletId: null, sheets: [], toast: null, today })
})

describe('the balances after deleting a wallet', () => {
  it('leaves the default wallet at 1,000 when B (500, 300 spent) is deleted', async () => {
    expect([balance('main'), balance('b'), total()]).toEqual([1000, 200, 1250])
    expect(await deleteWallet('b')).toBe(true)
    expect(balance('main')).toBe(1000)
    expect(total()).toBe(1050)
    expect(rows()[0].account_id).toBe('b')
    expect(accountService.archiveWallet).toHaveBeenCalledWith('b', expect.any(String))
    expect(accountService.deleteAccount).not.toHaveBeenCalled()
  })

  it('changes no row, other balance or monthly flow for a wallet with every kind of row', async () => {
    const list = [
      tx({ type: 'INCOME', category: 'รายรับ', amount: 1000 }),
      tx({}),
      tx({ type: 'TRANSFER', account_id: 'main', to_account_id: 'b', amount: 70, metadata: { transfer: 'wallet' } }),
      tx({ type: 'TRANSFER', account_id: 'b', to_account_id: 'c', amount: 20, metadata: { transfer: 'wallet' } }),
      tx({ type: 'TRANSFER', account_id: 'b', amount: 5, metadata: { transfer: 'deposit' } }),
    ]
    set(useData, { transactions: list })
    const before = { main: balance('main'), b: balance('b'), c: balance('c'), total: total(), flow: monthFlowAll(useData.getState().accounts, rows(), today) }
    expect(before.b).toBe(1255)
    await deleteWallet('b')
    expect(rows()).toBe(list)
    expect([balance('main'), balance('c')]).toEqual([before.main, before.c])
    expect(total()).toBe(before.total - before.b)
    expect(monthFlowAll(useData.getState().accounts, rows(), today)).toEqual(before.flow)
  })

  it('keeps other balances when an old row of it is edited, then deleted', async () => {
    await deleteWallet('b')
    await editTransaction('food', { title: 'ข้าว', amount: 900, category: 'อาหาร', date: today, cardId: null })
    expect(rows()[0]).toMatchObject({ amount: 900, account_id: 'b' })
    expect([balance('main'), balance('c'), total()]).toEqual([1000, 50, 1050])
    await deleteTransaction('food')
    expect([balance('main'), balance('c'), total()]).toEqual([1000, 50, 1050])
  })
})

describe('where a deleted wallet shows', () => {
  it('is gone from the list, the choices and its own screens', async () => {
    await deleteWallet('b')
    const { accounts } = useData.getState()
    const list = render(<WalletList />)
    expect(list).not.toContain('ใบบี')
    expect(list).toContain('฿1,050')
    expect(list).toContain('−฿300') // its spending still counts this month
    expect(chatWallets(accounts, chatWallet(accounts, 'b')).map((w) => w.id)).toEqual(['main', 'c'])
    const flow = render(<WalletFlowSheet walletId="main" mode="xfer" />)
    expect(flow).toContain('ใบซี')
    expect(flow).not.toContain('ใบบี')
    expect(render(<WalletFlowSheet walletId="b" mode="in" />)).toContain('ไม่พบกระเป๋านี้')
    expect(render(<WalletDetail walletId="b" />)).toContain('ไม่พบกระเป๋านี้')
    expect(render(<WalletDeleteSheet walletId="b" />)).toContain('ไม่พบกระเป๋านี้')
  })

  it('JJ-82: the confirm counts the rows linked to the wallet, and says nothing with none', () => {
    const rows = Array.from({ length: 12 }, (_, i) => ({ id: `l${i}`, account_id: 'b', to_account_id: null }) as unknown as Transaction)
    useData.setState({ accounts: [main, b], transactions: rows })
    expect(render(<WalletDeleteSheet walletId="b" />)).toContain('มี 12 รายการผูกกับบัญชีนี้ รายการจะยังอยู่')
    useData.setState({ transactions: [] })
    expect(render(<WalletDeleteSheet walletId="b" />)).not.toContain('รายการผูกกับ')
  })

  it('takes no more transfers or edits', async () => {
    const form = editWalletForm(b, rows())
    await deleteWallet('b')
    expect(await recordWalletTransfer('main', 'b', 10)).toBe(false)
    expect(await recordWalletTransfer('b', 'main', 10)).toBe(false)
    expect(saveWalletEdit('b', { ...form, name: 'ใหม่' })).toBe(true)
    await settle()
    expect(accountService.updateAccount).not.toHaveBeenCalled()
    expect(useUi.getState().toast).toBe('ไม่พบกระเป๋านี้ อาจถูกลบไปแล้ว')
  })

  it('is still named, in its colour, in the history', async () => {
    const move = tx({ type: 'TRANSFER', account_id: 'main', to_account_id: 'b', amount: 70, metadata: { transfer: 'wallet' } })
    set(useData, { transactions: [...rows(), move] })
    await deleteWallet('b')
    const { accounts } = useData.getState()
    expect(walletOf(rows()[0], accounts)).toMatchObject({ name: 'ใบบี', color: 5 })
    expect(walletsOfItems([rows()[0]], accounts).map((w) => w.name)).toEqual(['ใบบี'])
    expect(walletRows(get('main'), rows(), accounts, [], 'all').map((r) => r.title)).toEqual(['โอนไป ใบบี'])
  })

  it('counts a row without archived_at, or with null, as in use', () => {
    expect('archived_at' in b).toBe(false)
    set(useData, { accounts: [main, b, { ...c, archived_at: null }] })
    expect(chatWallets(useData.getState().accounts, undefined).map((w) => w.id)).toEqual(['main', 'b', 'c'])
    expect(total()).toBe(1250)
  })
})

describe('the sheet', () => {
  const text = (html: string) => html.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|')

  it('is opened by a red button next to edit', () => {
    const header = render(<WalletDetail walletId="b" />).match(/<header.*?<\/header>/s)![0]
    expect(header).toMatch(/aria-label="แก้ไขบัญชี ใบบี".*aria-label="ลบบัญชี ใบบี"[^>]*class="[^"]*h-11[^"]*text-\[#BE123C\]"/s)
    expect(header).toMatch(/<\/svg> ลบ<\/button>/)
  })

  it('says what happens, in order, and offers to move the money first', () => {
    const html = render(<WalletDeleteSheet walletId="b" />)
    expect(text(html)).toContain('|ลบ “ใบบี” ?|ยอดคงเหลือ |฿200| จะหายไปจากยอดรวมทุกกระเป๋า|มี 1 รายการผูกกับบัญชีนี้ รายการจะยังอยู่|รายการที่เคยจดไว้ยังนับอยู่ในสรุปรายเดือน|ลบแล้วกู้คืนไม่ได้| โอนเงินไปกระเป๋าอื่นก่อน|ยกเลิก|ลบบัญชี|')
    expect(html).toMatch(/bg-\[#E11D48\][^>]*>ลบบัญชี</)
  })

  it.each([['zero', 500], ['below zero', 700]])('has no balance line or transfer button at %s', (_, amount) => {
    set(useData, { transactions: [tx({ amount })] })
    const html = render(<WalletDeleteSheet walletId="b" />)
    expect(html).not.toContain('ยอดคงเหลือ')
    expect(html).not.toContain('โอนเงินไปกระเป๋าอื่นก่อน')
    expect(html).toContain('>ลบบัญชี</button>')
  })

  it('asks before deleting the default wallet too, naming the one that takes its place (JJ-38)', () => {
    const html = render(<WalletDeleteSheet walletId="main" />)
    expect(text(html)).toContain(
      '|ลบ “บัญชีหลัก” ?|ยอดคงเหลือ |฿1,000| จะหายไปจากยอดรวมทุกกระเป๋า|รายการที่เคยจดไว้ยังนับอยู่ในสรุปรายเดือน|“ใบบี” จะเป็นบัญชีหลักแทน รายการที่ไม่ได้เลือกกระเป๋าจะนับเข้าใบนี้|ลบแล้วกู้คืนไม่ได้| โอนเงินไปกระเป๋าอื่นก่อน|ยกเลิก|ลบบัญชี|',
    )
    expect(text(html)).not.toContain('เข้าใจแล้ว')
  })

  it('has no default-wallet line for another wallet', () => {
    expect(render(<WalletDeleteSheet walletId="b" />)).not.toContain('จะเป็นบัญชีหลักแทน')
  })

  it('opens the transfer sheet in its place with the whole balance and no destination', async () => {
    openWalletDetail('b')
    openSheet({ kind: 'walletDelete', walletId: 'b' })
    transferFirst('b', 200)
    expect(useUi.getState().sheets).toEqual([{ kind: 'walletFlow', walletId: 'b', mode: 'xfer', amount: 200 }])
    const html = render(<WalletFlowSheet walletId="b" mode="xfer" amount={200} />)
    // JJ-46: shown with 2 decimals until tapped.
    expect(html).toContain('value="200.00"')
    expect(html).not.toContain('role="radio" aria-checked="true"')
    // One entry for both sheets: back goes to the details, and nothing was deleted.
    history.go(-1)
    await settle()
    expect(useUi.getState()).toMatchObject({ sheets: [], walletDetailId: 'b' })
    expect(accountService.archiveWallet).not.toHaveBeenCalled()
  })
})

describe('deleteWallet', () => {
  it('goes back past the details, to the list, with a toast', async () => {
    openWalletDetail('b')
    openSheet({ kind: 'walletDelete', walletId: 'b' })
    const done = deleteWallet('b')
    expect(useUi.getState()).toMatchObject({ sheets: [], walletDetailId: null, toast: null })
    await done
    await settle()
    expect(at).toBe(0)
    expect(useUi.getState()).toMatchObject({ tab: 'cards', sheets: [], walletDetailId: null, toast: 'ลบ “ใบบี” แล้ว' })
  })

  it('does it once for two taps', async () => {
    openWalletDetail('b')
    openSheet({ kind: 'walletDelete', walletId: 'b' })
    expect(await Promise.all([deleteWallet('b'), deleteWallet('b')])).toEqual([true, false])
    await settle()
    expect(accountService.archiveWallet).toHaveBeenCalledTimes(1)
  })

  it('puts the chat back on the default wallet, on this device too', async () => {
    useUi.setState({ chatWalletId: 'b' })
    savePickedWallet('b')
    await deleteWallet('b')
    expect(useUi.getState().chatWalletId).toBeNull()
    expect(loadPickedWallet()).toBeNull()
    expect(chatWallet(useData.getState().accounts, 'b')?.id).toBe('main')
  })

  it('leaves another wallet picked in the chat', async () => {
    useUi.setState({ chatWalletId: 'c' })
    savePickedWallet('c')
    await deleteWallet('b')
    expect([useUi.getState().chatWalletId, loadPickedWallet()]).toEqual(['c', 'c'])
  })

  it('brings everything back when saving fails, without the success toast', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(accountService.archiveWallet).mockRejectedValueOnce(new Error('offline'))
    useUi.setState({ chatWalletId: 'b' })
    savePickedWallet('b')
    expect(await deleteWallet('b')).toBe(false)
    expect(useUi.getState().toast).toBe('บันทึกไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่')
    expect([balance('main'), balance('b'), total()]).toEqual([1000, 200, 1250])
    expect(chatWallet(useData.getState().accounts, useUi.getState().chatWalletId)?.id).toBe('b')
    expect(loadPickedWallet()).toBe('b')
    expect(render(<WalletList />)).toContain('ใบบี')
  })

  it('stays deleted when an edit made just before fails to save', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    set(useData, { accounts: [main, { ...b, archived_at: null }, c] })
    vi.mocked(accountService.updateAccount).mockRejectedValueOnce(new Error('offline'))
    const edit = updateAccount('b', { kind: 'ewallet', type: 'e-Wallet', name: 'ใหม่', institution: '' })
    expect(await deleteWallet('b')).toBe(true)
    expect(await edit).toBe(false)
    expect(get('b')).toMatchObject({ name: 'ใบบี', archived_at: expect.any(String) })
  })

  it('JJ-48: the user changes while it saves: no toast, the new user\'s chat and picked wallet untouched', async () => {
    let answer!: (v: null) => void
    vi.mocked(accountService.archiveWallet).mockReturnValueOnce(new Promise((ok) => (answer = ok)))
    const done = deleteWallet('b')
    set(useData, { user: { id: 'v' } as never, accounts: [wallet({ id: 'v1', user_id: 'v', is_default: true })], transactions: [] })
    useUi.setState({ chatWalletId: 'b' })
    savePickedWallet('b')
    answer(null)
    expect(await done).toBe(true)
    expect(useUi.getState().toast).toBeNull()
    expect([useUi.getState().chatWalletId, loadPickedWallet()]).toEqual(['b', 'b'])
  })

  it('JJ-48: the user stays: the toast names the new default as before', async () => {
    vi.mocked(accountService.archiveWallet).mockResolvedValueOnce('b')
    expect(await deleteWallet('main')).toBe(true)
    expect(useUi.getState().toast).toBe('ลบ “บัญชีหลัก” แล้ว · “ใบบี” เป็นบัญชีหลักแทน')
  })

  it('JJ-107: after a remote delete (P0002) the toast names the default the server picked', async () => {
    vi.mocked(accountService.archiveWallet).mockResolvedValueOnce(null)
    vi.mocked(accountService.listAccounts).mockResolvedValueOnce([
      { ...main, archived_at: '2026-12-20T00:00:00Z', is_default: false }, b, { ...c, is_default: true },
    ])
    expect(await deleteWallet('main')).toBe(true)
    expect(useUi.getState().toast).toBe('ลบ “บัญชีหลัก” แล้ว · “ใบซี” เป็นบัญชีหลักแทน')
  })

  it('JJ-107: deleting a wallet that is not the default names no default', async () => {
    vi.mocked(accountService.archiveWallet).mockResolvedValueOnce('main')
    expect(await deleteWallet('b')).toBe(true)
    expect(useUi.getState().toast).toBe('ลบ “ใบบี” แล้ว')
  })

  it('JJ-107: no default found after the reload: the toast omits the new default', async () => {
    vi.mocked(accountService.archiveWallet).mockResolvedValueOnce(null)
    vi.mocked(accountService.listAccounts).mockResolvedValueOnce([{ ...main, archived_at: '2026-12-20T00:00:00Z', is_default: false }, b, c])
    expect(await deleteWallet('main')).toBe(true)
    expect(useUi.getState().toast).toBe('ลบ “บัญชีหลัก” แล้ว')
  })

  it('refuses an investment and one that is gone', async () => {
    set(useData, { accounts: [main, b, wallet({ id: 'fund', kind: 'invest', type: 'หุ้น' })] })
    for (const id of ['fund', 'gone']) {
      expect(await archiveWallet(id)).toBe(false)
      expect(await deleteWallet(id)).toBe(false)
    }
    expect(accountService.archiveWallet).not.toHaveBeenCalled()
    expect(useData.getState().accounts.some((a) => a.archived_at)).toBe(false)
  })
})

describe('old rows of a deleted wallet', () => {
  it('stay in it through switching money out to in and back', async () => {
    await deleteWallet('b')
    await setDirection([rows()[0]], true)
    expect(rows()[0]).toMatchObject({ type: 'INCOME', account_id: 'b' })
    expect([balance('main'), balance('b'), balance('c'), total()]).toEqual([1000, 800, 50, 1050])
    await setDirection([rows()[0]], false)
    expect(rows()[0]).toMatchObject({ type: 'EXPENSE', account_id: 'b' })
    expect([balance('main'), balance('b'), balance('c'), total()]).toEqual([1000, 200, 50, 1050])
  })

  it('leave it when moved to a card, then go into the wallet picked', async () => {
    set(useData, { cards: [{ id: 'card', card_name: 'บัตรสมมติ' } as never] })
    await deleteWallet('b')
    const input = { title: 'ข้าว', amount: 300, category: 'อาหาร' as const, date: today }
    await editTransaction('food', { ...input, cardId: 'card' })
    expect(rows()[0]).toMatchObject({ payment_method: 'CREDIT_CARD', account_id: null })
    expect([balance('main'), balance('b'), balance('c'), total()]).toEqual([1000, 500, 50, 1050])
    await editTransaction('food', { ...input, cardId: null, walletId: 'c' })
    expect(rows()[0]).toMatchObject({ payment_method: 'CASH_TRANSFER', account_id: 'c' })
    expect([balance('main'), balance('b'), balance('c'), total()]).toEqual([1000, 500, -250, 750])
  })
})

describe('a savings wallet with old deposits and withdrawals', () => {
  const save = wallet({ id: 'save', kind: 'save', type: 'ออมทรัพย์', name: 'ใบออม', base_amount: 100, sort_order: 3, color: 3 })
  const moves = () => [
    tx({ id: 'dep', type: 'TRANSFER', account_id: 'save', amount: 400, metadata: { transfer: 'deposit' } }),
    tx({ id: 'wd', type: 'TRANSFER', account_id: 'save', amount: 150, metadata: { transfer: 'withdraw' } }),
  ]

  it('is deleted without giving the money back to the default wallet', async () => {
    const list = moves()
    set(useData, { accounts: [main, save], transactions: list })
    expect([balance('main'), balance('save'), total()]).toEqual([750, 350, 1100])
    const flow = monthFlowAll(useData.getState().accounts, rows(), today)
    await deleteWallet('save')
    expect(rows()).toBe(list)
    expect([balance('main'), total()]).toEqual([750, 750])
    expect(monthFlowAll(useData.getState().accounts, rows(), today)).toEqual(flow)
    expect(walletRows(get('main'), rows(), useData.getState().accounts, [], 'all').map((r) => r.title).sort()).toEqual(['รับโอนจาก ใบออม', 'โอนไป ใบออม'])
  })

  // A transfer has two sides: taking one back changes the wallet on the other side, by its amount.
  it('keeps account_id, and only deleting the transfer itself changes the other side', async () => {
    set(useData, { accounts: [main, c, save], transactions: moves() })
    await deleteWallet('save')
    await deleteTransaction('dep')
    expect([balance('main'), balance('c')]).toEqual([1150, 50])
    expect(rows().map((t) => t.account_id)).toEqual(['save'])
  })
})

describe('deleting with satang, below zero, or one after another', () => {
  it('moves all of a balance with satang first, then deletes without changing the total', async () => {
    set(useData, { transactions: [tx({ amount: 299.45 })] })
    expect(balance('b')).toBe(200.55)
    expect(render(<WalletDeleteSheet walletId="b" />)).toContain('฿200.55')
    expect(render(<WalletFlowSheet walletId="b" mode="xfer" amount={200.55} />)).toContain('value="200.55"')
    expect(await recordWalletTransfer('b', 'main', 200.55)).toBe(true)
    expect([balance('main'), balance('b')]).toEqual([1200.55, 0])
    expect(accountService.archiveWallet).not.toHaveBeenCalled()
    const before = total()
    await deleteWallet('b')
    expect([balance('main'), total()]).toEqual([1200.55, before])
  })

  it('raises the total by what a wallet below zero owed', async () => {
    set(useData, { transactions: [tx({ amount: 700.25 })] })
    expect([balance('b'), total()]).toEqual([-200.25, 849.75])
    await deleteWallet('b')
    expect([balance('main'), balance('c'), total()]).toEqual([1000, 50, 1050])
  })

  it('leaves only the default wallet after the others are deleted', async () => {
    set(useData, { transactions: [tx({ type: 'TRANSFER', account_id: 'b', to_account_id: 'c', amount: 20, metadata: { transfer: 'wallet' } })] })
    await deleteWallet('b')
    await deleteWallet('c')
    expect([balance('main'), total()]).toEqual([1000, 1000])
    expect(chatWallets(useData.getState().accounts, undefined).map((w) => w.id)).toEqual(['main'])
  })
})

describe('the last wallet in use (JJ-37)', () => {
  const fund = wallet({ id: 'fund', kind: 'invest', type: 'หุ้น', name: 'พอร์ต' })
  const fund2 = wallet({ id: 'fund2', kind: 'invest', type: 'หุ้น', name: 'พอร์ตสอง' })
  const header = (id: string) => render(<WalletDetail walletId={id} />).match(/<header.*?<\/header>\s*(<p[^>]*>[^<]*<\/p>)?/s)![0]

  it('disables delete, with the reason in sight, and keeps edit', () => {
    set(useData, { accounts: [main, fund, fund2, { ...b, archived_at: '2026-12-01T00:00:00Z' }] })
    const html = header('main')
    expect(html).toMatch(/aria-label="ลบบัญชี บัญชีหลัก"[^>]*disabled=""[^>]*aria-disabled="true"[^>]*aria-describedby="last-wallet-note"/)
    expect(html).toContain('id="last-wallet-note"')
    expect(html).toContain('ต้องมีอย่างน้อยหนึ่งบัญชี')
    expect(html).toMatch(/aria-label="แก้ไขบัญชี บัญชีหลัก"(?![^>]*disabled)/)
  })

  it('leaves delete as it was with two wallets', () => {
    for (const id of ['main', 'b']) {
      const html = header(id)
      expect(html).not.toMatch(/ disabled=""|aria-disabled/)
      expect(html).not.toContain('ต้องมีอย่างน้อยหนึ่งบัญชี')
    }
  })

  it('disables it as soon as the other wallet is deleted', async () => {
    set(useData, { accounts: [main, b] })
    expect(await deleteWallet('b')).toBe(true)
    expect(header('main')).toContain('ต้องมีอย่างน้อยหนึ่งบัญชี')
  })

  it('is refused by the store with a toast, without the button, even when it is not the default', async () => {
    set(useData, { accounts: [main] })
    expect(await archiveWallet('main')).toBe(false)
    expect(useUi.getState().toast).toBe('ต้องมีอย่างน้อยหนึ่งบัญชี')
    set(useData, { accounts: [{ ...main, archived_at: '2026-12-01T00:00:00Z' }, b, fund] })
    const before = useData.getState().accounts
    expect(await archiveWallet('b')).toBe(false)
    expect(useUi.getState().toast).toBe('ต้องมีอย่างน้อยหนึ่งบัญชี')
    expect(useData.getState().accounts).toBe(before)
    expect(accountService.archiveWallet).not.toHaveBeenCalled()
  })

  it('keeps the user on its details when deleteWallet is refused', async () => {
    set(useData, { accounts: [{ ...main, archived_at: '2026-12-01T00:00:00Z' }, b] })
    openWalletDetail('b')
    openSheet({ kind: 'walletDelete', walletId: 'b' })
    expect(await deleteWallet('b')).toBe(false)
    expect(useUi.getState()).toMatchObject({ walletDetailId: 'b', sheets: [{ kind: 'walletDelete', walletId: 'b' }], toast: 'ต้องมีอย่างน้อยหนึ่งบัญชี' })
    expect(get('b').archived_at).toBeUndefined()
  })
})
