import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Transaction } from '../../types/database'

// Nothing is loaded or saved anywhere.
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

// On the server zustand reads each store's initial state. Read the state set by the test instead.
const { useSyncExternalStore } = React
const useLiveSnapshot: typeof useSyncExternalStore = (subscribe, getSnapshot) => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
Object.assign(React, { useSyncExternalStore: useLiveSnapshot })
afterAll(() => Object.assign(React, { useSyncExternalStore }))

const { useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { WalletList } = await import('./WalletList')
const { toggleRow } = await import('./openRow')
const { CardsTab } = await import('../cards-and-debt/CardsTab')

// Made-up wallets and rows.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', institution: 'ธนาคารตัวอย่าง', is_default: true, sort_order: 0, base_amount: 1000 })
const ew = wallet({ id: 'ew', kind: 'ewallet', name: 'วอลเล็ต', sort_order: 2, color: 1 })
const saved = wallet({ id: 'sv', kind: 'save', type: 'ออมทรัพย์', name: 'ฉุกเฉิน', sort_order: 3 })
const fund = wallet({ id: 'fund', kind: 'invest', type: 'กองทุนรวม', name: 'พอร์ต', sort_order: 4 })

const today = new Date(2026, 11, 21, 12)
const tx = (over: Partial<Transaction>): Transaction =>
  ({
    id: Math.random().toString(36), user_id: 'u', type: 'EXPENSE', amount: 0, item_title: 'รายการ', category: null, category_id: null,
    payment_method: 'CASH_TRANSFER', card_id: null, account_id: null, to_account_id: null, tx_date: new Date(2026, 11, 10).toISOString(),
    metadata: {}, created_at: '', ...over,
  }) as Transaction

const render = () => renderToStaticMarkup(<WalletList />)
const expanded = (html: string) => [...html.matchAll(/aria-expanded="(true|false)"/g)].map((m) => m[1])

beforeEach(() => {
  useUi.setState({ today, accountTab: 'wallets', sheets: [], walletDetailId: null })
  useData.setState({ accounts: [saved, ew, main, fund], transactions: [], cards: [], loans: [], subscriptions: [], status: 'ready' } as never)
})

describe('WalletList', () => {
  it('opens only the first row when the tab is shown', () => {
    const html = render()
    expect(expanded(html)).toEqual(['true', 'false', 'false'])
    // The first row of the spending group, in sort order, is the default wallet.
    expect(html.indexOf('บัญชีหลัก')).toBeLessThan(html.indexOf('วอลเล็ต'))
    expect(html.match(/ดูรายละเอียดทั้งหมด/g)).toHaveLength(1)
  })

  it('keeps at most one row open: another row replaces it, the open one closes', () => {
    expect(toggleRow('main', 'ew')).toBe('ew')
    expect(toggleRow('ew', 'ew')).toBeNull()
    expect(toggleRow(null, 'sv')).toBe('sv')
  })

  it('groups wallets, leaves out investments, and hides an empty group', () => {
    let html = render()
    expect(html).toContain('aria-label="กระเป๋าใช้จ่าย"')
    expect(html).toContain('aria-label="เงินเก็บ"')
    expect(html).not.toContain('พอร์ต')

    useData.setState({ accounts: [main, ew] })
    html = render()
    expect(html).toContain('aria-label="กระเป๋าใช้จ่าย"')
    expect(html).not.toContain('aria-label="เงินเก็บ"')
  })

  it('shows the kind and the bank under the name, and only the kind when there is no bank', () => {
    const html = render()
    expect(html).toContain('บัญชีธนาคาร · ธนาคารตัวอย่าง')
    expect(html).toMatch(/>e-Wallet<\/span>/)
    expect(html).toMatch(/>บัญชีเงินเก็บ<\/span>/)
  })

  it('has the add row in the spending group only', () => {
    const html = render()
    expect(html.match(/เพิ่มบัญชีธนาคาร \/ วอลเล็ต \/ เงินสด/g)).toHaveLength(1)
    expect(html.indexOf('เพิ่มบัญชีธนาคาร / วอลเล็ต / เงินสด')).toBeLessThan(html.indexOf('aria-label="เงินเก็บ"'))
  })

  it('sums all wallets and this month, leaving transfers out of money in and out', () => {
    useData.setState({
      transactions: [
        tx({ type: 'INCOME', amount: 500, account_id: 'ew' }),
        tx({ type: 'EXPENSE', amount: 200 }),
        tx({ type: 'TRANSFER', amount: 300, account_id: 'main', to_account_id: 'sv', metadata: { transfer: 'wallet' } }),
        tx({ type: 'EXPENSE', amount: 50, tx_date: new Date(2026, 10, 10).toISOString() }),
      ],
    })
    const html = render()
    expect(html).toContain('฿1,250') // 1000 + 500 − 200 − 50
    expect(html).toContain('+฿500')
    expect(html).toContain('−฿200')
    expect(html).toContain('โอนระหว่างกระเป๋า ฿300 เดือนนี้')
  })

  it('hides the transfer line when nothing moved between wallets this month', () => {
    useData.setState({ transactions: [tx({ type: 'TRANSFER', amount: 300, account_id: 'main', to_account_id: 'sv', metadata: { transfer: 'wallet' }, tx_date: new Date(2026, 10, 1).toISOString() })] })
    const html = render()
    expect(html).not.toContain('transfer-note')
    expect(html).not.toContain('โอนระหว่างกระเป๋า')
  })
})

describe('CardsTab header', () => {
  it('has 3 tabs without numbers, opening on the wallets', () => {
    const html = renderToStaticMarkup(<CardsTab />)
    const tabs = [...html.matchAll(/<button[^>]*role="tab"[^>]*aria-selected="(true|false)"[^>]*>(.*?)<\/button>/g)].map((m) => [m[1], m[2]])
    expect(tabs).toEqual([
      ['true', 'กระเป๋าเงิน'],
      ['false', 'บัตร &amp; สินเชื่อ'],
      ['false', 'ลงทุน'],
    ])
    expect(html).toContain('เพิ่มบัญชี / วอลเล็ต')
    expect(html).toContain('รายการประจำ 0 รายการ')
    expect(html).toContain('เงินในทุกกระเป๋ารวมกัน')
  })

  it('changes the add button with the tab, and keeps the subscriptions button on every tab', () => {
    useUi.setState({ accountTab: 'cards' })
    let html = renderToStaticMarkup(<CardsTab />)
    expect(html).toContain('เพิ่มบัตร &amp; สินเชื่อ')
    expect(html).toContain('รายการประจำ 0 รายการ')
    useUi.setState({ accountTab: 'invest' })
    html = renderToStaticMarkup(<CardsTab />)
    expect(html).toContain('เพิ่มพอร์ต')
    expect(html).toContain('พอร์ตลงทุน')
    expect(html).toContain('รายการประจำ 0 รายการ')
  })

  it('counts wallets and investments, less debt, as net worth', () => {
    useData.setState({ accounts: [main, saved, { ...fund, base_amount: 400 }] })
    const html = renderToStaticMarkup(<CardsTab />)
    expect(html).toMatch(/ทรัพย์สินสุทธิ <b[^>]*>฿1,400<\/b>/)
  })
})
