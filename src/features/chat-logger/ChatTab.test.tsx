import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { Account, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)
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
const { ChatTab } = await import('./ChatTab')

// Made-up wallets and amounts.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 1000 })
const ew = wallet({ id: 'ew', kind: 'ewallet', name: 'วอลเล็ต', sort_order: 4, base_amount: 300, color: 1 })
const hidden = wallet({ id: 'save', kind: 'save', name: 'เงินเก็บ', sort_order: 9, base_amount: 5000, show_in_chat: false })

const tx = (over: Partial<Transaction>): Transaction => ({
  id: crypto.randomUUID(), user_id: 'u', item_title: 'ข้าว', amount: 40, category: 'อาหาร', category_id: null, type: 'EXPENSE', payment_method: 'CASH_TRANSFER',
  card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, tx_date: new Date().toISOString(), is_edited: false, metadata: {}, created_at: '', ...over,
} as Transaction)

const render = () => renderToStaticMarkup(<ChatTab />)
/** The "จ่ายจาก" row, from its label to the composer below it. */
const payRow = (html: string) => html.slice(html.indexOf('จ่ายจาก</span>'), html.indexOf('<form'))

beforeEach(() => {
  useData.setState({ accounts: [main, ew, hidden], transactions: [], cards: [], profile: null, user: { id: 'u' } as never, status: 'ready' })
  useUi.setState({ chatWalletId: null, payWith: null, today: new Date() })
})

describe('ChatTab pay from a wallet', () => {
  it('shows the wallet picked and all wallets in the header, instead of the cash left', () => {
    useUi.setState({ chatWalletId: 'ew' })
    const html = render()
    expect(html).toContain('คงเหลือใน วอลเล็ต')
    expect(html).toContain('฿300')
    expect(html).toContain('ทุกกระเป๋ารวม')
    expect(html).toContain('฿6,300')
    expect(html).not.toContain('เงินสดคงเหลือเดือนนี้')
  })

  it('lists the wallets shown in the chat, the default one picked at first, then a chip to add a wallet', () => {
    const row = payRow(render())
    expect(row).toContain('บัญชีหลัก')
    expect(row).toContain('วอลเล็ต')
    expect(row).not.toContain('เงินเก็บ')
    expect(row).not.toContain('โอน/เงินสด')
    expect(row).toContain('กระเป๋าใหม่')
    expect(row.match(/aria-pressed="true"[^>]*>(.*?)<\/button>/s)?.[1]).toContain('บัญชีหลัก')
    expect(row).toMatch(/aria-pressed="true"[^>]*border-violet-600/)
  })

  it('shows the wallet a message was paid from and what it held after', () => {
    useData.setState({ transactions: [tx({ account_id: 'ew', amount: 100, metadata: { message_id: 'm1', message_text: 'ข้าว 100' } })] })
    const html = render()
    expect(html).toContain('จ่ายจาก วอลเล็ต')
    expect(html).toContain('เหลือ ฿200')
  })

  it('shows a move between wallets as the amount moved', () => {
    useData.setState({ transactions: [tx({ type: 'TRANSFER', item_title: 'โอนจาก บัญชีหลัก ไป วอลเล็ต', amount: 150, account_id: 'main', to_account_id: 'ew', metadata: { transfer: 'wallet' } })] })
    const html = render()
    expect(html).toContain('฿150')
    expect(html).not.toContain('+฿0')
    expect(html).toContain('วอลเล็ต ตอนนี้ ฿450')
  })
})
