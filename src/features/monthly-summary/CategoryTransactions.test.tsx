// JJ-172: one category's page and the entry rows in "ใช้จ่ายตามหมวด". Fake data only.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CategoryRef } from '../../lib/categories'
import { INCOME_CATEGORY, type CustomCategory, type Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)
vi.stubGlobal('history', { pushState: () => {}, back: () => {} })

const { useSyncExternalStore } = React
const useLiveSnapshot: typeof useSyncExternalStore = (subscribe, getSnapshot) => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
Object.assign(React, { useSyncExternalStore: useLiveSnapshot })
afterAll(() => Object.assign(React, { useSyncExternalStore }))

const { useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { CategoryTransactions } = await import('./CategoryTransactions')
const { SummaryTab } = await import('./SummaryTab')

const TODAY = new Date(2026, 11, 20, 12)
let seq = 0
const tx = (over: Partial<Transaction> = {}): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: new Date(2026, 11, 10, 12).toISOString(), type: 'EXPENSE', category: 'อื่นๆ', category_id: null,
  item_title: `รายการ${seq}`, amount: 100, payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null,
  is_edited: false, metadata: {}, created_at: '', ...over,
})
const OWN: CustomCategory = { id: 'c1', user_id: 'u', label: 'ค่าเลี้ยงแมว', color: 0, kind: 'out', keywords: [], created_at: '' }
const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const rows = [
  tx({ id: 'own1', category_id: 'c1', item_title: 'อาหารแมว', amount: 250, tx_date: new Date(2026, 11, 12, 20, 14).toISOString(), metadata: { subscription_id: 's1' } }),
  tx({ id: 'own2', category_id: 'c1', item_title: 'ทรายแมว', amount: 50, tx_date: new Date(2026, 11, 5, 9).toISOString(), is_edited: true }),
  tx({ id: 'other', category_id: null, item_title: 'ของจิปาถะ', amount: 100 }),
  tx({ id: 'loan', category_id: 'c1', item_title: 'งวดกู้', amount: 900, metadata: { loan_id: 'L1' } }),
  tx({ id: 'income', type: 'INCOME', category: INCOME_CATEGORY, item_title: 'เงินเดือน', amount: 5000 }),
]
const load = (transactions: Transaction[], categories: CustomCategory[] = [OWN]) =>
  useData.setState({ transactions, cards: [], deletedCards: [], accounts: [], categories, installments: [], subscriptions: [], loans: [], status: 'ready' } as never)
const page = (cat: CategoryRef = { category: 'อื่นๆ', category_id: 'c1' }) => renderToStaticMarkup(<CategoryTransactions cat={cat} onBack={() => {}} />)

beforeEach(() => {
  useUi.setState({ today: TODAY, summaryBack: 0, sheets: [], toast: null })
  load(rows)
})

describe('category page (K2)', () => {
  it('header: back button, category name as title, month picker', () => {
    const h = page()
    expect(h).toContain('aria-label="กลับไปสรุปรายเดือน"')
    expect(h).toMatch(/<h1[^>]*truncate[^>]*>ค่าเลี้ยงแมว<\/h1>/)
    expect(h).toContain('ธ.ค.')
  })

  it('stats equal the summary row: ใช้ไป, จำนวน, % ของรายจ่าย', () => {
    const t = text(page())
    // Spending = 250 + 50 (own) + 100 (อื่นๆ) = 400; own share 300 / 400.
    expect(t).toContain('ใช้ไป ฿300')
    expect(t).toContain('จำนวน 2 รายการ')
    expect(t).toContain('% ของรายจ่าย 75.0%')
    expect(t).not.toContain('สัดส่วน')
  })

  it('rows: own category only, newest day first, no badge, no chips, no loan or income rows', () => {
    const h = page()
    expect(h.indexOf('data-tx-id="own1"')).toBeLessThan(h.indexOf('data-tx-id="own2"'))
    expect(h).not.toContain('data-tx-id="other"')
    expect(h).not.toContain('data-tx-id="loan"')
    expect(h).not.toContain('data-tx-id="income"')
    expect(h).not.toContain('role="tablist"')
    expect(text(h)).toContain('จ่าย ฿250')
    expect(text(h)).toContain('20:14 · โอน/เงินสด · บันทึกอัตโนมัติ')
    expect(text(h)).toContain('· แก้ไขแล้ว')
    expect(h).toContain('aria-label="อาหารแมว, จ่าย ฿250, 20:14, โอน/เงินสด"')
    // The category name is only the title: no badge on the rows.
    expect(text(h).match(/ค่าเลี้ยงแมว/g)).toHaveLength(1)
  })

  it('"อื่นๆ" never takes in the user\'s own category rows', () => {
    const h = page({ category: 'อื่นๆ', category_id: null })
    expect(h).toContain('data-tx-id="other"')
    expect(h).not.toContain('data-tx-id="own1"')
    expect(text(h)).toContain('ใช้ไป ฿100')
    expect(text(h)).toContain('% ของรายจ่าย 25.0%')
  })

  it('follows the shared month: an empty month shows K3 with zeros, no NaN', () => {
    useUi.setState({ summaryBack: 1 })
    const t = text(page())
    expect(t).toContain('ใช้ไป ฿0')
    expect(t).toContain('จำนวน 0 รายการ')
    expect(t).toContain('% ของรายจ่าย 0.0%')
    expect(t).toContain('ยังไม่มีรายจ่ายหมวดค่าเลี้ยงแมวในเดือนนี้')
    expect(t).toContain('ลองเลือกเดือนอื่น')
    expect(t).not.toContain('NaN')
  })

  it('a deleted own category renders nothing (the page goes back)', () => {
    load(rows.map((r) => (r.category_id === 'c1' ? { ...r, category_id: null } : r)), [])
    expect(page()).toBe('')
  })
})

describe('entry rows (K1)', () => {
  it('each category row is a button with ">" and an accessible name; the pie and legend are not buttons', () => {
    const h = renderToStaticMarkup(<SummaryTab />)
    expect(h).toContain('aria-label="ดูรายการหมวดค่าเลี้ยงแมว 2 รายการ ฿300"')
    expect(h).toContain('aria-label="ดูรายการหมวดอื่นๆ 1 รายการ ฿100"')
    expect(h).toMatch(/<button[^>]*data-cat-key="c1"[^>]*min-h-14/)
    expect(text(h)).toContain('2 รายการ · 75.0% ของรายจ่าย')
    expect(h).not.toMatch(/<button[^>]*aria-label="สัดส่วนรายจ่าย/)
  })
})
