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
const { WalletDeleteSheet } = await import('../wallets/WalletDeleteSheet')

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
/** Names on the chips that are picked. */
const pressed = (html: string) => [...html.matchAll(/aria-pressed="true"[^>]*><span[^>]*><\/span> <span class="min-w-0 truncate">([^<]*)</g)].map((m) => m[1])

describe('recurring items name the default wallet', () => {
  beforeEach(() => set([other, main]))

  it('form, money out: chip, hint and auto text use the default wallet', () => {
    const html = form({ cardId: null })
    expect(html).toContain('บัญชีหลักทดสอบ')
    expect(html).toContain('หักจาก บัญชีหลักทดสอบ')
    expect(html).toContain('จ่ายจาก บัญชีหลักทดสอบ จะไม่ถูกรวม')
    // JJ-73: every wallet is offered, the default one picked.
    expect(pressed(html)).toEqual(['บัญชีหลักทดสอบ'])
    expect(html).toContain('เงินสดอีกใบ')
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

describe('JJ-73: the wallet of a recurring item', () => {
  const ew = wallet({ id: 'ew', kind: 'ewallet', name: 'อีวอลเล็ตทดสอบ', color: 3, sort_order: 2 })
  const savings = wallet({ id: 'sv', kind: 'save', name: 'ออมทดสอบ', show_in_chat: false, sort_order: 0 })
  const gone = wallet({ id: 'gone', name: 'ลบไปแล้วทดสอบ', archived_at: '2026-12-01T00:00:00Z' })
  beforeEach(() => set([main, other, ew, savings, gone]))

  it('the form reopens on the saved wallet and names it', () => {
    set([main, other, ew, savings, gone], [sub({ account_id: 'ew' })])
    const html = form({ cardId: null, id: 's1' })
    expect(pressed(html)).toEqual(['อีวอลเล็ตทดสอบ'])
    expect(html).toContain('หักจาก อีวอลเล็ตทดสอบ')
    expect(html).toContain('จ่ายจาก อีวอลเล็ตทดสอบ จะไม่ถูกรวม')
  })

  it('a card item picks only the card', () => {
    set([main, other, ew], [sub({ card_id: 'c1' })])
    expect(pressed(form({ cardId: 'c1', id: 's1' }))).toEqual(['บัตรทดสอบ'])
  })

  it('money in offers a savings wallet hidden from the chat under "เข้ากระเป๋า", and no cards', () => {
    set([main, other, ew, savings, gone], [sub({ kind: 'in', account_id: 'sv' })])
    const html = form({ cardId: null, id: 's1' })
    expect(html).toContain('aria-label="เข้ากระเป๋า"')
    expect(pressed(html)).toEqual(['ออมทดสอบ'])
    expect(html).toContain('บันทึกเป็นรายรับเข้า ออมทดสอบ')
    expect(html).not.toContain('บัตรทดสอบ')
  })

  it('a deleted wallet opens on the default one, with no chip for it', () => {
    set([main, other, ew, gone], [sub({ account_id: 'gone' })])
    const html = form({ cardId: null, id: 's1' })
    expect(pressed(html)).toEqual(['บัญชีหลักทดสอบ'])
    expect(html).not.toContain('ลบไปแล้วทดสอบ')
  })

  it('a draft from the chat starts on its wallet', () => {
    const draft = { kind: 'out' as const, name: 'ค่าเน็ต', amount: 599, day: 3, category: { category: 'บิล' as const, category_id: null }, walletId: 'ew' }
    expect(pressed(form({ cardId: null, draft }))).toEqual(['อีวอลเล็ตทดสอบ'])
    expect(pressed(form({ cardId: null, draft: { ...draft, kind: 'in', walletId: 'sv' } }))).toEqual(['ออมทดสอบ'])
    expect(pressed(form({ cardId: null, draft: { ...draft, walletId: null } }))).toEqual(['บัญชีหลักทดสอบ'])
  })

  it('list badge and long-cycle line use the chosen wallet, its colour and the default for a deleted one', () => {
    set([main, other, ew, gone], [
      sub({ id: 'a', service_name: 'จ่ายอีวอลเล็ต', account_id: 'ew', cycle_months: 12, anchor_month: '2027-01-01' }),
      sub({ id: 'b', kind: 'in', service_name: 'รับอีวอลเล็ต', account_id: 'ew' }),
      sub({ id: 'c', service_name: 'จ่ายที่ลบ', account_id: 'gone' }),
    ])
    const html = page()
    expect(html).toContain('จะตัดจากอีวอลเล็ตทดสอบ')
    expect(html.split('<span class="truncate">อีวอลเล็ตทดสอบ</span>').length - 1).toBe(2)
    expect(html).toContain('<span class="truncate">บัญชีหลักทดสอบ</span>')
    expect(html).not.toContain('ลบไปแล้วทดสอบ')
  })

  it('the default wallet switched: items keep their saved wallet', () => {
    set([wallet({ ...main, is_default: false }), wallet({ ...other, is_default: true }), ew], [sub({ id: 'a', account_id: 'main' }), sub({ id: 'b', account_id: 'ew' })])
    const html = page()
    expect(html).toContain('<span class="truncate">บัญชีหลักทดสอบ</span>')
    expect(html).toContain('<span class="truncate">อีวอลเล็ตทดสอบ</span>')
    expect(html).not.toContain('<span class="truncate">เงินสดอีกใบ</span>')
  })

  const sheet = (walletId: string) => renderToStaticMarkup(<WalletDeleteSheet walletId={walletId} />)
  const items = [
    sub({ id: 'a', account_id: 'ew' }),
    sub({ id: 'b', kind: 'in', account_id: 'ew' }),
    sub({ id: 'c', account_id: 'ew', is_active: false }),
    sub({ id: 'd', card_id: 'c1' }),
    sub({ id: 'e', account_id: null }),
  ]

  it('deleting a wallet two active items use names the count and the default wallet', () => {
    set([main, other, ew], items)
    expect(sheet('ew')).toContain('รายการประจำ 2 รายการที่ใช้กระเป๋านี้จะเปลี่ยนไปใช้ “บัญชีหลักทดสอบ”')
  })

  it('deleting the default wallet names the next default', () => {
    set([main, wallet({ ...other, sort_order: 0 }), ew], [sub({ id: 'x', account_id: 'main' }), sub({ id: 'y', account_id: null }), sub({ id: 'z', card_id: 'c1' })])
    expect(sheet('main')).toContain('รายการประจำ 2 รายการที่ใช้กระเป๋านี้จะเปลี่ยนไปใช้ “เงินสดอีกใบ”')
  })

  it('no line when none use it', () => {
    set([main, other, ew], items)
    expect(sheet('o')).not.toContain('รายการประจำ')
  })
})
