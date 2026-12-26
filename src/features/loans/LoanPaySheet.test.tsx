// JJ-142: the loan pay sheet, amount and wallet, and extra payments (โปะ).
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { Account, Loan } from '../../types/database'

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

const { deleteTransaction, payLoan, useData, whenSaved } = await import('../../store/data')
const { loanView } = await import('../../lib/loans')
const { walletBalance } = await import('../../lib/wallets')
const { LoanPaySheet } = await import('./LoanPaySheet')

// Made-up wallets and loan.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 5000 })
const cash = wallet({ id: 'cash', kind: 'cash', name: 'เงินสด', base_amount: 4000 })
const raw: Loan = {
  id: 'l1', user_id: 'u', type: 'personal', name: 'สินเชื่อสมมติ', lender: null, base_balance: 120000, monthly_amount: 2000, due_day: 5,
  interest_rate: 6, total_months: 72, paid_months: 10, sort_order: 1, created_at: '',
}
const rows = () => useData.getState().transactions
const view = (loan: Loan = raw) => loanView(loan, rows(), new Date())
const balances = () => [main, cash].map((w) => walletBalance(w, rows()))
const picked = (html: string) => html.match(/aria-checked="true"[^>]*>(.*?)<\/button>/s)?.[1].replace(/<[^>]+>/g, ' ') ?? ''
const wallet_ = (html: string) => html.match(/aria-pressed="true"[^>]*>(.*?)<\/button>/s)?.[1] ?? ''

beforeEach(() => {
  vi.clearAllMocks()
  useData.setState({ accounts: [main, cash], transactions: [], loans: [raw], cards: [], installments: [], subscriptions: [], user: { id: 'u' } as never, status: 'ready' })
})

describe('LoanPaySheet, a regular payment', () => {
  it('starts on this period from the default wallet, and saves one period', async () => {
    const html = renderToStaticMarkup(<LoanPaySheet loan={view()} />)
    expect(html).toContain('จ่ายค่างวด')
    expect(picked(html)).toContain('ค่างวดนี้')
    expect(picked(html)).toContain('฿2,000')
    // 120,000 × 6% / 12 = 600 interest this month.
    expect(html).toContain('ปิดยอดทั้งหมด')
    expect(html).toContain('฿120,600')
    expect(wallet_(html)).toContain('บัญชีหลัก')
    submit({ preventDefault: () => {} })
    await whenSaved()
    expect(rows()).toHaveLength(1)
    expect(rows()[0]).toMatchObject({ type: 'EXPENSE', amount: 2000, account_id: 'main', metadata: { loan_id: 'l1' } })
    expect(rows()[0].metadata.loan_extra).toBeUndefined()
    expect(balances()).toEqual([3000, 4000])
    expect(view()).toMatchObject({ paid: 11, balance: 118600, due: 0 })
  })

  it('lists wallets hidden in the chat, never an investment, and takes the money from the one picked (JJ-154)', async () => {
    const save = wallet({ id: 'save', kind: 'save', name: 'ใบออม', show_in_chat: false, base_amount: 9000 })
    useData.setState({ accounts: [main, cash, save, wallet({ id: 'fund', kind: 'invest', name: 'พอร์ต' })] })
    const html = renderToStaticMarkup(<LoanPaySheet loan={view()} />)
    expect(html).toContain('ใบออม</span></button>')
    expect(html).not.toContain('พอร์ต')
    expect(wallet_(html)).toContain('บัญชีหลัก')
    await payLoan(view(), 2000, 'save')
    expect(walletBalance(save, rows())).toBe(7000)
    expect(balances()).toEqual([5000, 4000])
  })

  it('never asks more than the pay-off amount for this period', () => {
    const html = renderToStaticMarkup(<LoanPaySheet loan={view({ ...raw, base_balance: 1000 })} />)
    // 1,000 + 5 interest.
    expect(picked(html)).toContain('฿1,005')
  })

  it('warns, but still allows it, when the wallet holds less than the amount', () => {
    useData.setState({ accounts: [{ ...main, base_amount: 300 }, cash] })
    const html = renderToStaticMarkup(<LoanPaySheet loan={view()} />)
    expect(html).toContain('ยอดใน บัญชีหลัก มีแค่ ฿300')
    expect(html).toContain('ยืนยันจ่าย ฿2,000')
    expect(html).not.toMatch(/<button disabled=""[^>]*>ยืนยันจ่าย/)
  })
})

describe('LoanPaySheet, an extra payment', () => {
  it('has no period option, starts on a typed amount and cannot save it empty', async () => {
    const html = renderToStaticMarkup(<LoanPaySheet loan={view()} extra />)
    expect(html).toContain('โปะเพิ่ม')
    expect(html).not.toContain('ค่างวดนี้')
    expect(picked(html)).toContain('ระบุเอง')
    // Pay-off is the balance only: this month's interest is in the period.
    expect(html).toContain('฿120,000')
    expect(html).not.toContain('฿120,600')
    expect(html).toMatch(/<button disabled=""[^>]*>ระบุยอดที่จ่าย/)
    submit({ preventDefault: () => {} })
    await whenSaved()
    expect(rows()).toEqual([])
  })

  it('saves the flag and wallet; all of it goes to principal and it is not a period', async () => {
    await payLoan(view(), 2000, 'main')
    await payLoan(view(), 3000, 'cash', true)
    expect(rows()[1]).toMatchObject({ amount: 3000, account_id: 'cash', item_title: 'โปะ สินเชื่อสมมติ', metadata: { loan_id: 'l1', loan_extra: true } })
    expect(balances()).toEqual([3000, 1000])
    const v = view()
    expect(v).toMatchObject({ paid: 11, left: 61, balance: 115600, due: 0 })
    expect(v.paidTx?.id).toBe(rows()[0].id)
    expect(v.extraTxs.map((t) => t.id)).toEqual([rows()[1].id])
  })

  it('"ยกเลิก" of the extra payment removes only it', async () => {
    await payLoan(view(), 2000, 'main')
    await payLoan(view(), 3000, 'cash', true)
    await deleteTransaction(rows()[1].id)
    expect(rows()).toHaveLength(1)
    expect(view()).toMatchObject({ paid: 11, balance: 118600, extraTxs: [] })
    expect(balances()).toEqual([3000, 4000])
  })
})
