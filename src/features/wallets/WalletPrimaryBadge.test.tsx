// JJ-39 (tester): the "บัญชีหลัก" badge in the list and the detail page. All data is made up.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account } from '../../types/database'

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
const { WalletDetail } = await import('./WalletDetail')

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '2026-11-01T00:00:00', ...over,
})
const a = wallet({ id: 'a', name: 'ใบเอ', sort_order: 0 })
const b = wallet({ id: 'b', kind: 'ewallet', name: 'ใบบี', sort_order: 2, is_default: true })
const sv = wallet({ id: 'sv', kind: 'save', type: 'ออมทรัพย์', name: 'ใบออม', sort_order: 3 })
const fund = wallet({ id: 'fund', kind: 'invest', type: 'กองทุนรวม', name: 'ใบกองทุน', sort_order: 4, is_default: true })
const old = wallet({ id: 'old', name: 'ใบเก่า', sort_order: -1, is_default: true, archived_at: '2026-12-01T00:00:00' })

const BADGE = />บัญชีหลัก<\/span>/g
const count = (html: string) => html.match(BADGE)?.length ?? 0

beforeEach(() => {
  useUi.setState({ today: new Date(2026, 11, 21, 12), accountTab: 'wallets', sheets: [], walletDetailId: null })
  useData.setState({ accounts: [a, b, sv], transactions: [], cards: [], categories: [], loans: [], subscriptions: [], status: 'ready' } as never)
})

describe('badge in the list', () => {
  it('one badge, on the default wallet, which comes before the lower sort_order one', () => {
    const html = renderToStaticMarkup(<WalletList />)
    expect(count(html)).toBe(1)
    expect(html.indexOf('ใบบี')).toBeLessThan(html.indexOf('ใบเอ'))
    expect(html.indexOf('>บัญชีหลัก<')).toBeGreaterThan(html.indexOf('ใบบี'))
    expect(html.indexOf('>บัญชีหลัก<')).toBeLessThan(html.indexOf('ใบเอ'))
  })

  it('a savings wallet as default: badge on it, first in its group', () => {
    useData.setState({ accounts: [a, { ...b, is_default: false }, { ...sv, is_default: true }, wallet({ id: 'sv2', kind: 'save', name: 'ใบออมสอง', sort_order: 1 })] })
    const html = renderToStaticMarkup(<WalletList />)
    expect(count(html)).toBe(1)
    expect(html.indexOf('ใบออม<')).toBeLessThan(html.indexOf('ใบออมสอง'))
    expect(html.indexOf('>บัญชีหลัก<')).toBeLessThan(html.indexOf('ใบออมสอง'))
  })

  it('no badge on an investment account or a deleted wallet, even with a stale is_default', () => {
    useData.setState({ accounts: [a, { ...b, is_default: false }, fund, old] })
    const html = renderToStaticMarkup(<WalletList />)
    expect(count(html)).toBe(0)
    expect(html).not.toContain('ใบเก่า')
  })
})

describe('badge in the detail page', () => {
  it('on the default wallet only', () => {
    expect(count(renderToStaticMarkup(<WalletDetail walletId="b" />))).toBe(1)
    expect(count(renderToStaticMarkup(<WalletDetail walletId="a" />))).toBe(0)
    expect(count(renderToStaticMarkup(<WalletDetail walletId="sv" />))).toBe(0)
  })

  it('moves with the default', () => {
    useData.setState({ accounts: [a, { ...b, is_default: false }, { ...sv, is_default: true }] })
    expect(count(renderToStaticMarkup(<WalletDetail walletId="sv" />))).toBe(1)
    expect(count(renderToStaticMarkup(<WalletDetail walletId="b" />))).toBe(0)
  })
})
