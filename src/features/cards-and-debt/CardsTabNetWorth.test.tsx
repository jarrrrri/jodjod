// JJ-94: net worth on บัญชีของฉัน counts card debt like the debt total (`cardDebt`), not the netted `owed`.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, describe, expect, it, vi } from 'vitest'
import type { Account, CreditCard, Installment, Loan } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

// On the server zustand reads each store's initial state. Read the state set by the test instead.
const { useSyncExternalStore } = React
const useLiveSnapshot: typeof useSyncExternalStore = (subscribe, getSnapshot) => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
Object.assign(React, { useSyncExternalStore: useLiveSnapshot })
afterAll(() => Object.assign(React, { useSyncExternalStore }))

const { useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { CardsTab } = await import('./CardsTab')

// Fake data only.
const TODAY = new Date(2026, 11, 20, 12)
const main: Account = {
  id: 'main', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'บัญชีหลัก', institution: null, base_amount: 1000, value_updated_at: null,
  sort_order: 0, color: 0, show_in_chat: true, is_default: true, created_at: '',
} as Account
const card = (initial: number): CreditCard => ({
  id: 'c1', user_id: 'u', bank_name: 'ธนาคารตัวอย่าง', card_name: 'บัตรทดลอง', last_four_digits: '0000', card_color: '#4f46e5',
  credit_limit: 50000, initial_balance: initial, interest_rate: 16, statement_day: 5, due_day: 25, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
})
/** A plan with ฿300 left: 3 periods of ฿100, none paid. */
const plan: Installment = {
  id: 'i1', user_id: 'u', card_id: 'c1', item_name: 'ผ่อนทดลอง', total_amount: 300, monthly_amount: 100, total_months: 3, paid_months: 0,
  statement_ref: null, created_at: new Date(2026, 11, 15, 12).toISOString(),
}
const loan: Loan = {
  id: 'l1', user_id: 'u', type: 'personal', name: 'สินเชื่อทดลอง', lender: null, base_balance: 200, monthly_amount: 100, due_day: 25, interest_rate: null,
  total_months: null, paid_months: 0, sort_order: 0, created_at: '',
}

const show = (initial: number, installments: Installment[], loans: Loan[] = []) => {
  useUi.setState({ today: TODAY, accountTab: 'cards', debtTab: 'card', cardId: null, sheets: [] })
  useData.setState({ cards: [card(initial)], loans, transactions: [], installments, subscriptions: [], accounts: [main], status: 'ready' } as never)
  return renderToStaticMarkup(<CardsTab />)
}
const netOf = (html: string) => html.match(/ทรัพย์สินสุทธิ <b[^>]*>([^<]*)<\/b>/)?.[1]
const debtRowOf = (html: string) => html.replace(/<[^>]+>/g, '').match(/หนี้ทั้งหมด (฿[\d,.]+)/)?.[1]

describe('net worth counts card debt like the debt total (JJ-94)', () => {
  it.each([
    { name: 'owes ฿500, no installments', initial: 500, inst: [], net: '฿500' }, // 1000 - 500 (unchanged)
    { name: 'credit ฿500, ฿300 installments left', initial: -500, inst: [plan], net: '฿700' }, // 1000 - 300 (was ฿1,000)
    { name: 'credit ฿100, ฿300 installments left', initial: -100, inst: [plan], net: '฿700' }, // 1000 - 300 (was ฿800)
    { name: 'credit ฿500, no installments', initial: -500, inst: [], net: '฿1,000' }, // 1000 - 0 (unchanged)
  ])('$name: ทรัพย์สินสุทธิ $net', ({ initial, inst, net }) => {
    expect(netOf(show(initial, inst))).toBe(net)
  })

  it('takes the same debt as the "หนี้ทั้งหมด" row, loans included', () => {
    const html = show(-500, [plan], [loan])
    expect(debtRowOf(html)).toBe('฿500') // 300 installments + 200 loan
    expect(netOf(html)).toBe('฿500') // 1000 - 500
  })
})
