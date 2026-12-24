// JJ-72: recurring items name the default wallet instead of a fixed "โอน/เงินสด".
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { Account, Subscription } from '../../types/database'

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
const { SubscriptionForm } = await import('./SubscriptionForm')
const { SubscriptionsPage } = await import('./SubscriptionsPage')

// Made-up wallets and items.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลักทดสอบ', is_default: true, sort_order: 0 })
const other = wallet({ id: 'o', name: 'เงินสดอีกใบ' })
const sub = (over: Partial<Subscription>): Subscription =>
  ({
    id: 's1', user_id: 'u', kind: 'out', card_id: null, service_name: 'รายการทดสอบ', monthly_amount: 100, billing_day: 5, cycle_months: 1, anchor_month: null,
    auto_record: true, is_active: true, billed_through: '2026-01-01', category: 'บิล', category_id: null, weekend_shift: false, skip_month: null, created_at: '', ...over,
  }) as Subscription
const set = (accounts: Account[], subscriptions: Subscription[] = []) =>
  useData.setState({ accounts, subscriptions, cards: [{ id: 'c1', card_name: 'บัตรทดสอบ', card_color: '#123456' } as never], categories: [], user: { id: 'u' } as never, status: 'ready' })
const form = (props: Parameters<typeof SubscriptionForm>[0]) => renderToStaticMarkup(<SubscriptionForm {...props} />)
const page = () => renderToStaticMarkup(<SubscriptionsPage />)

describe('recurring items name the default wallet', () => {
  beforeEach(() => set([other, main]))

  it('form, money out: chip, hint and auto text use the default wallet', () => {
    const html = form({ cardId: null })
    expect(html).toContain('บัญชีหลักทดสอบ')
    expect(html).toContain('หักจาก บัญชีหลักทดสอบ')
    expect(html).toContain('จ่ายจาก บัญชีหลักทดสอบ จะไม่ถูกรวม')
    expect(html).not.toContain('เงินสดอีกใบ')
    expect(html).not.toContain('โอน/เงินสด')
  })

  it('form, money in names the wallet', () => {
    expect(form({ cardId: null, type: 'in' })).toContain('บันทึกเป็นรายรับเข้า บัญชีหลักทดสอบ')
  })

  it('a card item keeps the card text', () => {
    const html = form({ cardId: 'c1' })
    expect(html).toContain('บวกเข้ายอดบัตรที่เลือก')
    expect(html).toContain('ยอดนี้จะถูกรวมในยอดที่ต้องชำระของบัตรที่เลือก')
  })

  it('list badge: non-card out and in name the wallet, a card item its card', () => {
    set([other, main], [sub({ id: 'a', service_name: 'จ่ายเอง' }), sub({ id: 'b', kind: 'in', service_name: 'รับเอง' }), sub({ id: 'c', card_id: 'c1', service_name: 'จ่ายบัตร' })])
    const html = page()
    expect(html.split('บัญชีหลักทดสอบ').length - 1).toBe(2)
    expect(html).toContain('บัตรทดสอบ')
    expect(html).not.toContain('โอน/เงินสด')
  })

  it('follows a switch and a rename of the default wallet', () => {
    set([wallet({ ...main, is_default: false }), wallet({ ...other, is_default: true, name: 'ชื่อใหม่' })], [sub({})])
    const html = page()
    expect(html).toContain('ชื่อใหม่')
    expect(html).not.toContain('บัญชีหลักทดสอบ')
  })

  it('no wallet loaded: today\'s text', () => {
    set([], [sub({}), sub({ id: 'i', kind: 'in', service_name: 'รับ' })])
    expect(page()).toContain('โอน/เงินสด')
    expect(page()).toContain('เข้าบัญชี')
    expect(form({ cardId: null })).toContain('หักจากเงินสดคงเหลือ')
  })

  it('a long name truncates', () => {
    set([wallet({ ...main, name: 'ก'.repeat(80) })])
    expect(form({ cardId: null })).toContain('min-w-0 truncate')
  })
})
