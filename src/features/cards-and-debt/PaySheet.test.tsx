// JJ-41: which wallet a card bill is paid from.
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { Account, CreditCard, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), updateTransaction: vi.fn(async () => {}), deleteTransaction: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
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
// Keeps the form, so a test can submit it as it first opens.
let submit: (e: { preventDefault: () => void }) => void
vi.mock('../../components/ui/Sheet', async (original) => {
  const real = await original<typeof import('../../components/ui/Sheet')>()
  return { ...real, Sheet: (props: Parameters<typeof real.Sheet>[0]) => ((submit = (props.children as ReactElement<{ onSubmit: typeof submit }>).props.onSubmit), real.Sheet(props)) }
})

const { editPayment, payBill, payBillFromSlip, useData, whenSaved } = await import('../../store/data')
const { cardView } = await import('../../lib/calculators')
const { payWallets, walletBalance } = await import('../../lib/wallets')
const { PaySheet } = await import('./PaySheet')
const { PayFromChips } = await import('../wallets/PayFromChips')
const transactionService = await import('../../services/transactionService')

// Made-up wallets and card.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 5000 })
const cash = wallet({ id: 'cash', kind: 'cash', name: 'เงินสด', base_amount: 2000 })
const save = wallet({ id: 'save', kind: 'save', name: 'ใบออม', show_in_chat: false, sort_order: 3 })
const fund = wallet({ id: 'fund', kind: 'invest', name: 'พอร์ต', sort_order: 4 })
const date = new Date('2026-12-20T10:00:00')
const raw = { id: 'c1', user_id: 'u', card_name: 'บัตรสมมติ', card_color: '#123456', credit_limit: 10000, interest_rate: 16, statement_day: 1, due_day: 25, last_four_digits: '0000', sort_order: 1, initial_balance: 1000, limit_group: null, created_at: '' } as unknown as CreditCard
const rows = () => useData.getState().transactions
const view = () => cardView(raw, [], [], rows(), date)
const balances = () => [main, cash].map((w) => walletBalance(w, rows()))

beforeEach(() => {
  vi.clearAllMocks()
  useData.setState({ accounts: [main, cash, save, fund], transactions: [], cards: [raw], installments: [], subscriptions: [], user: { id: 'u' } as never, status: 'ready' })
})

describe('payWallets', () => {
  const ids = (accounts: Account[], saved?: string) => payWallets(accounts, saved).map((w) => w.id)
  it('lists every wallet in use, also those hidden in the chat, and the deleted one a saved payment came from', () => {
    const accounts = [main, cash, save, fund]
    expect(ids(accounts)).toEqual(['main', 'cash', 'save'])
    expect(ids(accounts, 'save')).toEqual(['main', 'cash', 'save'])
    expect(ids([{ ...main, show_in_chat: false }, cash])).toEqual(['main', 'cash'])
    const gone = { ...cash, archived_at: '2026-12-21T00:00:00Z' }
    expect(ids([main, gone])).toEqual(['main'])
    expect(ids([main, gone], 'cash')).toEqual(['main', 'cash'])
    expect(ids([])).toEqual([])
  })
})

describe('PayFromChips', () => {
  it('shows a wallet hidden in the chat as picked', () => {
    const html = renderToStaticMarkup(<PayFromChips accounts={[main, cash, save]} walletId="save" onPick={() => {}} savedId="save" />)
    expect(html.match(/aria-pressed="true"[^>]*>(.*?)<\/button>/s)?.[1]).toContain('ใบออม')
  })
})

describe('paying a card bill', () => {
  it('starts with the default wallet and saves it', async () => {
    const html = renderToStaticMarkup(<PaySheet card={view()} />)
    expect(html.match(/aria-pressed="true"[^>]*>(.*?)<\/button>/s)?.[1]).toContain('บัญชีหลัก')
    expect(html).toContain('เงินสด</span></button>')
    expect(html).toContain('ใบออม</span></button>')
    expect(html).not.toContain('พอร์ต')
    submit({ preventDefault: () => {} })
    await whenSaved()
    expect(rows()[0]).toMatchObject({ type: 'CARD_BILL_PAYMENT', card_id: 'c1', account_id: 'main', amount: 1000 })
    expect(balances()).toEqual([4000, 2000])
  })

  it('warns, but still allows it, when the wallet holds less than the amount', () => {
    useData.setState({ accounts: [{ ...main, base_amount: 300 }, cash] })
    const html = renderToStaticMarkup(<PaySheet card={view()} />)
    expect(html).toContain('ยอดใน บัญชีหลัก มีแค่ ฿300')
    expect(html).toContain('ยืนยันชำระ ฿1,000')
    expect(html).not.toMatch(/<button disabled=""[^>]*>ยืนยันชำระ/)
  })

  it('takes the money from the wallet picked, from the sheet and from a slip', async () => {
    await payBill(view(), 400, 'custom', 'cash')
    await payBillFromSlip(view(), 100, date, 'r1', 'cash')
    expect(rows().map((t) => [t.account_id, t.metadata.slip?.ref])).toEqual([['cash', undefined], ['cash', 'r1']])
    expect(balances()).toEqual([5000, 1500])
    expect(view().normalSigned).toBe(500)
  })

  it('takes the money from a wallet hidden in the chat', async () => {
    useData.setState({ accounts: [main, cash, { ...save, base_amount: 900 }] })
    await payBill(view(), 400, 'custom', 'save')
    expect(rows()[0].account_id).toBe('save')
    expect(walletBalance({ ...save, base_amount: 900 }, rows())).toBe(500)
    expect(balances()).toEqual([5000, 2000])
  })

  it('moves a saved payment to another wallet without changing what the card owes', async () => {
    const old = { ...(await payBill(view(), 400, 'custom'), rows()[0]) } as Transaction
    expect(balances()).toEqual([4600, 2000])
    const owed = view().normalSigned
    await editPayment(old.id, { title: old.item_title, amount: 400, date, walletId: 'cash' })
    expect(balances()).toEqual([5000, 1600])
    expect(view().normalSigned).toBe(owed)
    expect(vi.mocked(transactionService.updateTransaction).mock.calls[0][1]).toHaveProperty('account_id', 'cash')
  })

  it('puts the payment back in its wallet when the change is not saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    await payBill(view(), 400, 'custom', 'main')
    vi.mocked(transactionService.updateTransaction).mockRejectedValueOnce(new Error('offline'))
    await editPayment(rows()[0].id, { title: 'ชำระ', amount: 400, date, walletId: 'cash' })
    expect(rows()[0].account_id).toBe('main')
    expect(balances()).toEqual([4600, 2000])
  })
})
