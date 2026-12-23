// JJ-36: the last card can be deleted, and every card screen copes with 0 cards. All data is made up.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreditCard, Installment, Loan, Subscription, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/cardService', async (orig) => ({ ...(await orig<object>()), deleteCard: vi.fn() }))
vi.stubGlobal('window', globalThis)

// On the server zustand reads each store's initial state. Read the state set by the test instead.
const { useSyncExternalStore } = React
const useLiveSnapshot: typeof useSyncExternalStore = (subscribe, getSnapshot) => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
Object.assign(React, { useSyncExternalStore: useLiveSnapshot })
afterAll(() => Object.assign(React, { useSyncExternalStore }))

const { deleteCard, useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const cardService = await import('../../services/cardService')
const { CardsTab } = await import('./CardsTab')
const { SummaryTab } = await import('../monthly-summary/SummaryTab')
const { PinSheet } = await import('../chat-logger/PinSheet')
const { TransactionForm } = await import('../chat-logger/TransactionForm')
const { StatementPage } = await import('../statement-import/StatementPage')

const card: CreditCard = {
  id: 'c1', user_id: 'u', card_name: 'บัตรทดสอบ', card_color: '#123456', credit_limit: 10000, statement_day: 1, due_day: 20,
  last_four_digits: '0000', is_pinned: true, initial_balance: 500, limit_group: null, sort_order: 1, created_at: '',
} as unknown as CreditCard
const paid: Transaction = {
  id: 't1', user_id: 'u', tx_date: new Date(2026, 11, 10).toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null,
  item_title: 'ข้าว', amount: 120, payment_method: 'CREDIT_CARD', card_id: 'c1', card_name_snapshot: 'บัตรทดสอบ', account_id: null,
  to_account_id: null, is_edited: false, metadata: {}, created_at: '',
}
const installment = { id: 'i1', card_id: 'c1' } as unknown as Installment
const subscription = { id: 's1', card_id: 'c1' } as unknown as Subscription
const loan = {
  id: 'l1', user_id: 'u', type: 'personal', name: 'สินเชื่อทดสอบ', lender: null, base_balance: 20000, monthly_amount: 1000, due_day: 5,
  interest_rate: null, total_months: null, paid_months: 0, sort_order: 0, created_at: '',
} as unknown as Loan

beforeEach(() => {
  vi.mocked(cardService.deleteCard).mockReset().mockResolvedValue(undefined)
  useData.setState({ cards: [card], installments: [installment], subscriptions: [subscription], transactions: [paid], loans: [], accounts: [] })
  useUi.setState({ cardId: 'c1', payWith: 'c1', accountTab: 'cards', debtTab: 'card', today: new Date(2026, 11, 23, 12) })
})

describe('deleteCard on the last card', () => {
  it('deletes it: no cards left, its installments and subscriptions gone, history kept under the old name', async () => {
    expect(await deleteCard('c1')).toBe(true)
    const d = useData.getState()
    expect(d.cards).toEqual([])
    expect(d.installments).toEqual([])
    expect(d.subscriptions).toEqual([])
    expect(d.transactions).toEqual([{ ...paid, card_id: null }])
    expect(d.transactions[0].card_name_snapshot).toBe('บัตรทดสอบ')
    expect(cardService.deleteCard).toHaveBeenCalledWith('c1')
    expect(useUi.getState()).toMatchObject({ cardId: null, payWith: null })
  })

  it('brings the card back when the save fails', async () => {
    vi.mocked(cardService.deleteCard).mockRejectedValue(new Error('offline'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(await deleteCard('c1')).toBe(false)
    const d = useData.getState()
    expect(d.cards).toEqual([card])
    expect(d.installments).toEqual([installment])
    expect(d.subscriptions).toEqual([subscription])
    expect(d.transactions).toEqual([paid])
  })

  it('still refuses an unknown card', async () => {
    expect(await deleteCard('nope')).toBe(false)
    expect(cardService.deleteCard).not.toHaveBeenCalled()
  })
})

describe('card screens', () => {
  it('shows "ลบบัตร" next to "แก้ไขบัตร" when there is only one card', () => {
    useData.setState({ installments: [], subscriptions: [] })
    const html = renderToStaticMarkup(<CardsTab />)
    expect(html).toContain('แก้ไขบัตร')
    expect(html).toContain('ลบบัตร')
  })

  it('with 0 cards: first-card prompt, add button, count 0, no NaN', () => {
    useData.setState({ cards: [], installments: [], subscriptions: [], transactions: [{ ...paid, card_id: null }] })
    useUi.setState({ cardId: null, payWith: null })
    const html = renderToStaticMarkup(<CardsTab />)
    expect(html).toContain('เพิ่มบัตรใบแรก')
    expect(html).toContain('เพิ่มบัตร &amp; สินเชื่อ')
    expect(html).toContain('บัตรเครดิต 0 ใบ')
    expect(html).not.toContain('ลบบัตร')
    expect(html).not.toContain('NaN')
  })

  it('with 0 cards and a loan: the loan and debt tabs render without NaN', () => {
    useData.setState({ cards: [], installments: [], subscriptions: [], transactions: [], loans: [loan] })
    useUi.setState({ cardId: null, payWith: null, debtTab: 'loan' })
    let html = renderToStaticMarkup(<CardsTab />)
    expect(html).toContain('สินเชื่อทดสอบ')
    expect(html).not.toContain('NaN')
    useUi.setState({ debtTab: 'debt' })
    html = renderToStaticMarkup(<CardsTab />)
    expect(html).toContain('สินเชื่อทดสอบ')
    expect(html).not.toContain('NaN')
  })
})

describe('other screens with 0 cards', () => {
  beforeEach(() => {
    useData.setState({ cards: [], installments: [], subscriptions: [], transactions: [{ ...paid, card_id: null }], loans: [loan] })
    useUi.setState({ cardId: null, payWith: null })
  })
  it.each([
    ['monthly summary', () => <SummaryTab />],
    ['pin sheet', () => <PinSheet />],
    ['transaction form', () => <TransactionForm date={new Date(2026, 11, 23)} />],
    ['statement import', () => <StatementPage />],
  ])('%s renders without an error or NaN', (_, el) => {
    const html = renderToStaticMarkup(el())
    expect(html.length).toBeGreaterThan(0)
    expect(html).not.toContain('NaN')
  })
  it('a row paid with the deleted card is edited in the form under its old name', () => {
    const html = renderToStaticMarkup(<TransactionForm tx={{ ...paid, card_id: null }} date={new Date(2026, 11, 10)} />)
    expect(html).toMatch(/บัตรทดสอบ<\/span> <span[^>]*>\(ลบแล้ว\)/)
    expect(html).not.toContain('NaN')
  })
})
