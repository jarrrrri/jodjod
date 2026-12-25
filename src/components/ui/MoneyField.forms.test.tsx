// JJ-46: every form with a money input opens a saved amount formatted (100000 → 100,000.00), keeps the
// decimal keypad and its label, and leaves the fields that are not money (interest, days, counts) as they were.
import type { ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { Account, CreditCard, Installment, Loan, Subscription, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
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

const { useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { cardView, installmentView } = await import('../../lib/calculators')
const { CardForm } = await import('../../features/cards-and-debt/CardForm')
const { InstallmentForm } = await import('../../features/cards-and-debt/InstallmentSheets')
const { LoanForm } = await import('../../features/loans/LoanSheets')
const { AccountForm } = await import('../../features/accounts/AccountForm')
const { TransferSheet } = await import('../../features/accounts/TransferSheet')
const { SubscriptionForm } = await import('../../features/subscriptions/SubscriptionForm')
const { LeftToSpendSheet } = await import('../../features/chat-logger/LeftToSpendSheet')
const { TransactionForm } = await import('../../features/chat-logger/TransactionForm')
const { WalletFlowSheet } = await import('../../features/wallets/WalletFlowSheet')
const { WalletForm } = await import('../../features/wallets/WalletForm')

// Made-up data.
const date = new Date('2026-12-20T10:00:00')
const account = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = account({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 5000 })
const red = account({ id: 'red', name: 'ติดลบ', base_amount: -1500 })
const fund = account({ id: 'fund', kind: 'invest', type: 'หุ้น', name: 'พอร์ต', base_amount: 250000 })
const card: CreditCard = {
  id: 'c1', user_id: 'u', bank_name: 'อื่นๆ', card_name: 'บัตรสมมติ', last_four_digits: '0000', card_color: '#123456', credit_limit: 100000,
  initial_balance: 2500.5, interest_rate: 16, statement_day: 1, due_day: 25, is_pinned: false, sort_order: 1, limit_group: null, created_at: '',
}
const inst: Installment = { id: 'i1', user_id: 'u', card_id: 'c1', item_name: 'ของผ่อน', total_amount: 12500, monthly_amount: 1250, total_months: 10, paid_months: 2, created_at: '' }
const loan: Loan = {
  id: 'l1', user_id: 'u', type: 'home', name: 'บ้าน', lender: null, base_balance: 1234567, monthly_amount: 15000, due_day: 5, interest_rate: 5.25,
  total_months: 360, paid_months: 12, sort_order: 1, created_at: '',
}
const sub: Subscription = {
  id: 's1', user_id: 'u', kind: 'out', card_id: null, account_id: null, service_name: 'บริการ', monthly_amount: 399, billing_day: 3, cycle_months: 1, anchor_month: null,
  auto_record: true, is_active: true, billed_through: '2026-12-01', category: null, category_id: null, weekend_shift: false, skip_month: null, created_at: '',
}
const tx: Transaction = {
  id: 't1', user_id: 'u', tx_date: date.toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 1234.5,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false, metadata: {}, created_at: '',
}

beforeEach(() => {
  useData.setState({ accounts: [main, red, fund], transactions: [], cards: [card], installments: [inst], loans: [loan], subscriptions: [sub], categories: [], user: { id: 'u' } as never, status: 'ready' })
  useUi.setState({ today: date, sheets: [] })
})

const html = (el: ReactElement) => renderToStaticMarkup(el)
/** The input labelled `label`: its attributes. */
function input(page: string, label: string) {
  const id = page.match(new RegExp(`<label for="([^"]+)"[^>]*>${label.replace(/[()/]/g, '\\$&')}</label>`))?.[1]
  expect(id, label).toBeTruthy()
  return page.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))?.[0] ?? ''
}
const value = (tag: string) => tag.match(/value="([^"]*)"/)?.[1]

describe('money inputs open a saved amount formatted', () => {
  it('CardForm: the limit only on a new card; used is typed in the bank-update sheet (JJ-152); the interest rate stays as typed', () => {
    const page = html(<CardForm card={cardView(card, [], [], [], date)} />)
    expect(page).not.toContain('วงเงิน (บาท)')
    expect(page).not.toContain('ยอดที่ใช้ไป')
    expect(page).toContain('อัปเดตยอดจากแอปธนาคาร')
    expect(html(<CardForm />)).toContain('วงเงิน (บาท)')
    expect(value(input(page, 'ดอกเบี้ย (%/ปี)'))).toBe('16')
    expect(value(input(page, 'เลข 4 หลักท้าย'))).toBe('0000')
  })

  it('InstallmentForm: amount per period; the period counts stay as they are', () => {
    const view = cardView(card, [inst], [], [], date)
    const page = html(<InstallmentForm card={view} item={installmentView(inst, card.statement_day, [], date)} />)
    expect(value(input(page, 'ยอดต่องวด'))).toBe('1,250.00')
    expect(value(input(page, 'ทั้งหมด (งวด)'))).toBe('10')
  })

  it('LoanForm: balance and monthly payment; the interest rate stays as typed', () => {
    const page = html(<LoanForm id="l1" />)
    expect(value(input(page, 'เงินต้นคงเหลือ (บาท)'))).toBe('1,234,567.00')
    expect(value(input(page, 'ค่างวด / เดือน'))).toBe('15,000.00')
    expect(value(input(page, 'ดอกเบี้ย %/ปี (ถ้ารู้)'))).toBe('5.25')
    expect(value(input(page, 'ตัดงวดทุกวันที่'))).toBe('5')
  })

  it('AccountForm: value of the portfolio', () => {
    expect(value(input(html(<AccountForm id="fund" />), 'มูลค่าพอร์ต (บาท)'))).toBe('250,000.00')
  })

  it('TransferSheet: starts empty, not 0.00', () => {
    const tag = input(html(<TransferSheet account={fund} direction="deposit" />), 'จำนวนเงิน (บาท)')
    expect(value(tag)).toBe('')
    expect(tag).toContain('placeholder="0"')
  })

  it('TransferSheet (JJ-130): shows เหลือใช้ได้ as the chat does, before → after', () => {
    const chat = html(<LeftToSpendSheet />).match(/เหลือใช้ได้ (~−?฿[\d,]+)/)?.[1]
    expect(chat).toBeTruthy()
    const page = html(<TransferSheet account={fund} direction="deposit" />)
    expect(page).not.toContain('เงินสดคงเหลือเดือนนี้')
    expect(page).toMatch(new RegExp(`เหลือใช้ได้</span><span>${chat} → <b[^>]*>${chat}</b>`))
  })

  it('SubscriptionForm: amount per month; the day stays as it is', () => {
    const page = html(<SubscriptionForm cardId={null} id="s1" />)
    expect(value(input(page, 'ยอดต่อเดือน (บาท)'))).toBe('399.00')
  })

  it('TransactionForm: amount of a saved row', () => {
    expect(value(input(html(<TransactionForm tx={tx} date={date} />), 'จำนวนเงิน (บาท)'))).toBe('1,234.50')
  })

  it('WalletFlowSheet: an amount filled in by code', () => {
    expect(value(input(html(<WalletFlowSheet walletId="main" mode="xfer" amount={15000} />), 'จำนวนเงิน (บาท)'))).toBe('15,000.00')
  })

  it('WalletForm: a negative balance keeps its minus, and a new wallet starts empty', () => {
    expect(value(input(html(<WalletForm id="red" />), 'ยอดเงินตอนนี้ (บาท)'))).toBe('-1,500.00')
    expect(value(input(html(<WalletForm />), 'ยอดเงินตอนนี้ (บาท)'))).toBe('')
  })
})
