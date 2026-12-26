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
  it('shows "เหลือใช้ได้" of all wallets and the wallet picked in the header, instead of the cash left', () => {
    useUi.setState({ chatWalletId: 'ew' })
    const html = render()
    expect(html).toContain('คงเหลือใน วอลเล็ต')
    expect(html).toContain('฿300')
    expect(html).toContain('เหลือใช้ได้')
    expect(html).toContain('~฿6,300')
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

  it('shows the wallet a card bill was paid from and what it held after', () => {
    const bill = { type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', item_title: 'ชำระบัตร', card_id: 'c1', amount: 100 } as const
    useData.setState({ transactions: [tx({ ...bill, account_id: 'ew' })] })
    const html = render()
    expect(html).toContain('จ่ายจาก วอลเล็ต')
    expect(html).toContain('เหลือ ฿200')
    expect(html).not.toContain('โอน/เงินสด')
    // Paid before a wallet could be picked: the default wallet's money.
    useData.setState({ transactions: [tx(bill)] })
    expect(render()).toContain('จ่ายจาก บัญชีหลัก')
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

const card = (over: Record<string, unknown>) => ({ id: 'c1', user_id: 'u', card_name: 'บัตรทดสอบ', is_pinned: true, card_color: 0, credit_limit: 10000, statement_day: 1, due_day: 20, ...over }) as never
const chipNames = (row: string) => [...row.matchAll(/<button aria-pressed="(true|false)"[^>]*>(.*?)<\/button>/gs)].map((m) => m[2].replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim())

describe('ChatTab edge cases', () => {
  it('lists the wallets first and then the pinned cards, then the add chips', () => {
    useData.setState({ cards: [card({})] })
    const row = payRow(render())
    expect(chipNames(row)).toEqual(['บัญชีหลัก · หลัก', 'วอลเล็ต', 'บัตรทดสอบ'])
    expect(row.indexOf('วอลเล็ต')).toBeLessThan(row.indexOf('บัตรทดสอบ'))
    expect(row.indexOf('บัตรทดสอบ')).toBeLessThan(row.indexOf('บัตรอื่น'))
    expect(row.indexOf('บัตรอื่น')).toBeLessThan(row.indexOf('กระเป๋าใหม่'))
  })

  it('shows only the name on each wallet chip, whether its balance is above, at or below zero', () => {
    const empty = wallet({ id: 'empty', name: 'กระเป๋าว่าง', sort_order: 5 })
    useData.setState({ accounts: [main, ew, empty], transactions: [tx({ account_id: 'main', amount: 1250 })] })
    for (const picked of [null, 'ew', 'empty']) {
      useUi.setState({ chatWalletId: picked })
      const row = payRow(render())
      expect(chipNames(row)).toEqual(['บัญชีหลัก · หลัก', 'วอลเล็ต', 'กระเป๋าว่าง'])
      expect(row).not.toContain('฿')
    }
  })

  it('does not list an unpinned card', () => {
    useData.setState({ cards: [card({ is_pinned: false })] })
    expect(chipNames(payRow(render()))).not.toContain('บัตรทดสอบ')
  })

  it('shows no wallet as picked while a card is picked', () => {
    useData.setState({ cards: [card({})] })
    useUi.setState({ payWith: 'c1' })
    const row = payRow(render())
    const pressed = [...row.matchAll(/aria-pressed="true"[^>]*>(.*?)<\/button>/gs)].map((m) => m[1])
    expect(pressed).toHaveLength(1)
    expect(pressed[0]).toContain('บัตรทดสอบ')
  })

  it('goes back to the default wallet when the wallet remembered was deleted', () => {
    useUi.setState({ chatWalletId: 'deleted-wallet' })
    const html = render()
    expect(html).toContain('คงเหลือใน บัญชีหลัก')
    expect(html).toContain('฿1,000')
    expect(payRow(html).match(/aria-pressed="true"[^>]*>(.*?)<\/button>/s)?.[1]).toContain('บัญชีหลัก')
  })

  it('JJ-40: a picked wallet set to not show in the chat is dropped; the default wallet is selected and in the header', () => {
    useUi.setState({ chatWalletId: 'save' })
    const html = render()
    expect(payRow(html)).not.toContain('เงินเก็บ')
    expect(payRow(html).match(/aria-pressed="true"[^>]*>(.*?)<\/button>/s)?.[1]).toContain('บัญชีหลัก')
    expect(html).toContain('คงเหลือใน บัญชีหลัก')
    expect(html).not.toContain('คงเหลือใน เงินเก็บ')
  })

  it('JJ-40: the default wallet set to not show in the chat keeps its chip, selected, while it is in use', () => {
    useData.setState({ accounts: [{ ...main, show_in_chat: false }, ew, hidden] })
    const html = render()
    expect(payRow(html)).toContain('บัญชีหลัก')
    expect(payRow(html).match(/aria-pressed="true"[^>]*>(.*?)<\/button>/s)?.[1]).toContain('บัญชีหลัก')
    expect(html).toContain('คงเหลือใน บัญชีหลัก')
  })

  it('JJ-40: a hidden wallet remembered while a card is picked: the card stays the only one picked', () => {
    useData.setState({ cards: [{ id: 'c1', card_name: 'บัตรทดสอบ', is_pinned: true } as never] })
    useUi.setState({ chatWalletId: 'save', payWith: 'c1' })
    const row = payRow(render())
    const pressed = [...row.matchAll(/aria-pressed="true"[^>]*>(.*?)<\/button>/gs)].map((m) => m[1])
    expect(pressed).toHaveLength(1)
    expect(row).not.toContain('เงินเก็บ')
  })

  it('does not show a wallet set to not show in the chat when another is picked', () => {
    expect(payRow(render())).not.toContain('เงินเก็บ')
  })

  it('shows a wallet below zero in the header in red', () => {
    useData.setState({ transactions: [tx({ account_id: 'main', amount: 1250 })] })
    const html = render()
    expect(html).toContain('-฿250')
    expect(html).toMatch(/text-rose-700[^>]*>-฿250/)
  })

  it('shows what the wallet held after the message, not now', () => {
    const early = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
    useData.setState({
      transactions: [
        tx({ account_id: 'ew', amount: 100, tx_date: early, metadata: { message_id: 'm1', message_text: 'ข้าว 100' } }),
        tx({ account_id: 'ew', amount: 50, metadata: { message_id: 'm2', message_text: 'กาแฟ 50' } }),
      ],
    })
    const html = render()
    expect(html).toContain('เหลือ ฿200')
    expect(html).toContain('เหลือ ฿150')
  })

  it('shows income as going into the wallet', () => {
    useData.setState({ transactions: [tx({ type: 'INCOME', category: 'รายรับ', item_title: 'เงินเดือน', amount: 500, account_id: 'ew', metadata: { message_id: 'm1', message_text: 'เงินเดือน 500' } })] })
    const html = render()
    expect(html).toContain('เข้า วอลเล็ต')
    expect(html).toContain('เหลือ ฿800')
  })

  it('shows a message of expenses and income as one wallet line with the balance after both', () => {
    const meta = { message_id: 'm1', message_text: 'ข้าว 100 เงินเดือน 500' }
    useData.setState({ transactions: [tx({ account_id: 'ew', amount: 100, metadata: meta }), tx({ type: 'INCOME', category: 'รายรับ', account_id: 'ew', amount: 500, metadata: meta })] })
    const html = render()
    expect(html.match(/จ่ายจาก วอลเล็ต/g)).toHaveLength(1)
    expect(html).toContain('เหลือ ฿700')
  })

  it('puts an old row with no account under the default wallet', () => {
    useData.setState({ transactions: [tx({ account_id: null, amount: 100, metadata: { message_id: 'm1', message_text: 'ข้าว 100' } })] })
    const html = render()
    expect(html).toContain('จ่ายจาก บัญชีหลัก')
    expect(html).toContain('เหลือ ฿900')
  })

  it('shows a card message with no wallet line', () => {
    useData.setState({ cards: [card({})], transactions: [tx({ payment_method: 'CREDIT_CARD', card_id: 'c1', card_name_snapshot: 'บัตรทดสอบ', metadata: { message_id: 'm1', message_text: 'ข้าว 40' } })] })
    const html = render()
    expect(html).not.toContain('จ่ายจาก บัญชีหลัก')
    expect(html).not.toContain('เหลือ ฿')
  })

  it('shows a move between wallets with no zero, in the row and in its label', () => {
    useData.setState({ transactions: [tx({ type: 'TRANSFER', item_title: 'โอนจาก บัญชีหลัก ไป วอลเล็ต', amount: 150.5, account_id: 'main', to_account_id: 'ew', metadata: { transfer: 'wallet' } })] })
    const html = render()
    expect(html).toContain('฿150.50')
    expect(html).not.toContain('+฿0')
    expect(html).not.toContain('−฿0')
    expect(html).toContain('แก้ไขหรือลบ โอนจาก บัญชีหลัก ไป วอลเล็ต ฿150.50')
    expect(html).toContain('บัญชีหลัก ตอนนี้ ฿849.50')
    expect(html).toContain('วอลเล็ต ตอนนี้ ฿450.50')
  })

  it('says so when a wallet of a move was deleted', () => {
    useData.setState({ transactions: [tx({ type: 'TRANSFER', item_title: 'โอน', amount: 10, account_id: 'main', to_account_id: 'gone', metadata: { transfer: 'wallet' } })] })
    expect(render()).toContain('กระเป๋าที่ลบแล้ว')
  })

  it('still shows a saving deposit as before', () => {
    useData.setState({ transactions: [tx({ type: 'TRANSFER', item_title: 'ฝาก', amount: 200, account_id: 'save', metadata: { transfer: 'deposit' } })] })
    const html = render()
    expect(html).toContain('−฿200')
    expect(html).toContain('หักจากเงินสดคงเหลือ')
  })

  it('shows the total of all wallets, with savings but not investments', () => {
    useData.setState({ accounts: [main, ew, hidden, wallet({ id: 'fund', kind: 'invest', name: 'กองทุน', base_amount: 90000 })] })
    expect(render()).toContain('฿6,300')
  })
})

describe('ChatTab suggestions (JJ-11)', () => {
  it('shows no popover with empty input, even with frequent names, and marks the input as collapsed', () => {
    const rows = Array.from({ length: 6 }, () => tx({ item_title: 'Grabwin', metadata: { message_id: 'm' } }))
    useData.setState({ transactions: rows })
    const html = render()
    expect(html).not.toContain('รายการที่จดบ่อย')
    expect(html).toContain('aria-expanded="false"')
  })
})
