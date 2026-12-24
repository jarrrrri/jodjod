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
/** Everything in a group section before its first row. */
const groupHeader = (html: string, label: string) => html.match(new RegExp(`aria-label="${label}"[^>]*>(.*?)<button`))?.[1] ?? ''

beforeEach(() => {
  useUi.setState({ today, accountTab: 'wallets', sheets: [], walletDetailId: null })
  useData.setState({ accounts: [saved, ew, main, fund], transactions: [], cards: [], loans: [], subscriptions: [], status: 'ready' } as never)
})

describe('WalletList', () => {
  it('shows every row closed when the tab is shown', () => {
    const html = render()
    expect(expanded(html)).toEqual(['false', 'false', 'false'])
    // The first row of the spending group, in sort order, is the default wallet.
    expect(html.indexOf('บัญชีหลัก')).toBeLessThan(html.indexOf('วอลเล็ต'))
    expect(html).not.toContain('ดูรายละเอียดทั้งหมด')
    expect(html).not.toContain('จ่ายออก')
    expect(html).toContain('สรุปกระเป๋าเงิน')
    expect(html).toContain('เพิ่มบัญชีธนาคาร / วอลเล็ต / เงินสด')
  })

  it('closes every row again on a new visit (state is not kept)', () => {
    render()
    expect(expanded(render())).toEqual(['false', 'false', 'false'])
  })

  it('keeps at most one row open: another row replaces it, the open one closes', () => {
    expect(toggleRow('main', 'ew')).toBe('ew')
    expect(toggleRow('ew', 'ew')).toBeNull()
    expect(toggleRow(null, 'sv')).toBe('sv')
  })

  it('opens the tapped row when all rows start closed', () => {
    expect(toggleRow(null, 'main')).toBe('main')
    expect(toggleRow(toggleRow(null, 'main'), 'main')).toBeNull()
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

  it('puts net worth on its own line under the title and the add button, not in their row (375px)', () => {
    // Open elements around a piece of text, outermost first. Each element gets its own number.
    const ancestors = (html: string, text: string) => {
      const stack: string[] = []
      let n = 0
      for (const m of html.slice(0, html.indexOf(text)).matchAll(/<(\/?)([a-z0-9]+)[^>]*?(\/?)>/g)) {
        if (m[1]) stack.pop()
        else if (!m[3] && !['br', 'img', 'input', 'hr'].includes(m[2])) stack.push(`${m[2]}#${n++}`)
      }
      return stack
    }
    for (const accountTab of ['wallets', 'cards', 'invest'] as const) {
      useUi.setState({ accountTab })
      const html = renderToStaticMarkup(<CardsTab />)
      const net = ancestors(html, 'ทรัพย์สินสุทธิ')
      const add = ancestors(html, ['เพิ่มบัญชี / วอลเล็ต', 'เพิ่มบัตร &amp; สินเชื่อ', 'เพิ่มพอร์ต'].find((t) => html.includes(t))!)
      const shared = net.filter((el, i) => add[i] === el)
      // The closest element holding both is the header itself, not the flex row of title and button.
      expect(shared.at(-1)).toMatch(/^header#/)
      expect(html).not.toMatch(/whitespace-nowrap[^"]*"[^>]*>\s*ทรัพย์สินสุทธิ/)
    }
  })
})

// Edge cases (tester).
const netOf = (html: string) => html.match(/ทรัพย์สินสุทธิ <b[^>]*>([^<]*)<\/b>/)?.[1]
const aCard = { id: 'c1', user_id: 'u', bank_name: 'ธนาคารตัวอย่าง', card_name: 'บัตรทดลอง', last_four_digits: null, card_color: '#4f46e5', credit_limit: 50000, initial_balance: 0, interest_rate: 16, statement_day: 5, due_day: 25, is_pinned: false, sort_order: 0, limit_group: null, created_at: '' }
const aLoan = { id: 'l1', user_id: 'u', type: 'personal', name: 'สินเชื่อทดลอง', lender: null, base_balance: 0, monthly_amount: 1000, due_day: 25, interest_rate: null, total_months: null, paid_months: 0, sort_order: 0, created_at: '' }

describe('WalletList edge cases', () => {
  it('works with only the main wallet: one closed row, add row, no savings group', () => {
    useData.setState({ accounts: [main] })
    const html = render()
    expect(expanded(html)).toEqual(['false'])
    expect(html).toContain('aria-label="กระเป๋าใช้จ่าย"')
    expect(html).not.toContain('aria-label="เงินเก็บ"')
    expect(html).toContain('เพิ่มบัญชีธนาคาร / วอลเล็ต / เงินสด')
    expect(html).not.toContain('ยังไม่มีกระเป๋าเงิน')
  })

  it('shows the empty state and no rows when there are no wallets (only investments)', () => {
    useData.setState({ accounts: [fund] })
    const html = render()
    expect(html).toContain('ยังไม่มีกระเป๋าเงิน')
    expect(expanded(html)).toEqual([])
    expect(html).not.toContain('พอร์ต')
    expect(html).toContain('฿0')
  })

  it('keeps the savings row closed when savings is the only group', () => {
    useData.setState({ accounts: [saved] })
    const html = render()
    expect(expanded(html)).toEqual(['false'])
    expect(html).not.toContain('เพิ่มบัญชีธนาคาร / วอลเล็ต / เงินสด')
  })

  it('shows a negative balance with a minus sign, in red, in the row and total but not the group header', () => {
    useData.setState({ accounts: [main], transactions: [tx({ type: 'EXPENSE', amount: 1500, account_id: 'main' })] })
    const html = render()
    expect(html).toContain('−฿500')
    expect(html).not.toContain('฿-')
    expect(html).toContain('text-rose-700')
    expect(html.match(/−฿500/g)).toHaveLength(2) // the row and the total
    expect(groupHeader(html, 'กระเป๋าใช้จ่าย')).toContain('กระเป๋าใช้จ่าย')
    expect(groupHeader(html, 'กระเป๋าใช้จ่าย')).not.toContain('฿')
  })

  it('shows only the name in both group headers, with a positive, zero or negative group total', () => {
    for (const transactions of [[], [tx({ type: 'EXPENSE', amount: 1000, account_id: 'main' })], [tx({ type: 'EXPENSE', amount: 1500, account_id: 'main' })]]) {
      useData.setState({ accounts: [saved, ew, main, fund], transactions })
      const html = render()
      for (const label of ['กระเป๋าใช้จ่าย', 'เงินเก็บ']) {
        const header = groupHeader(html, label)
        expect(header).toMatch(new RegExp(`<h2[^>]*>${label}</h2>`))
        expect(header).not.toContain('฿')
      }
    }
  })

  it('shows a wallet without a bank as just the kind, with no trailing separator', () => {
    useData.setState({ accounts: [wallet({ id: 'x', name: 'เงินสดในกระเป๋า', kind: 'cash', institution: '' })] })
    const html = render()
    expect(html).toMatch(/>เงินสด<\/span>/)
    expect(html).not.toContain('เงินสด ·')
  })

  it('does not crash on a colour index out of range, and on a negative one', () => {
    useData.setState({ accounts: [wallet({ id: 'a', name: 'สีเกิน', color: 99 }), wallet({ id: 'b', name: 'สีลบ', color: -1, sort_order: 2 })] })
    const html = render()
    expect(html).toContain('สีเกิน')
    expect(html).toContain('สีลบ')
  })

  it('lists the wallets of a group by sort_order, with no group total in the header', () => {
    useData.setState({ accounts: [wallet({ id: 'z', name: 'ท้าย', sort_order: 9, base_amount: 10 }), wallet({ id: 'y', name: 'หน้า', sort_order: 1, base_amount: 20 })] })
    const html = render()
    expect(html.indexOf('หน้า')).toBeLessThan(html.indexOf('ท้าย'))
    expect(html.match(/฿30/g)).toHaveLength(1) // the summary total only
    expect(groupHeader(html, 'กระเป๋าใช้จ่าย')).not.toContain('฿')
  })

  it('rounds cents without float noise', () => {
    useData.setState({ accounts: [wallet({ id: 'a', base_amount: 0.1 }), wallet({ id: 'b', base_amount: 0.2, sort_order: 2 })] })
    const html = render()
    expect(html).toContain('฿0.30')
    expect(html).not.toContain('0.30000')
  })

  it('does not count transfers between wallets as money in or out, and does not change the total', () => {
    useData.setState({ transactions: [tx({ type: 'TRANSFER', amount: 400, account_id: 'main', to_account_id: 'ew', metadata: { transfer: 'wallet' } })] })
    const html = render()
    expect(html).toContain('฿1,000') // total unchanged
    expect(html).toContain('+฿0')
    expect(html).toContain('−฿0')
    expect(html).toContain('โอนระหว่างกระเป๋า ฿400 เดือนนี้')
  })

  it('does not count an investment account in the wallet total or flow', () => {
    useData.setState({ transactions: [tx({ type: 'TRANSFER', amount: 300, account_id: 'main', to_account_id: 'fund', metadata: { transfer: 'deposit' } })] })
    const html = render()
    expect(html).not.toContain('พอร์ต')
    expect(html).not.toContain('โอนระหว่างกระเป๋า')
  })

  it('has no real-looking card numbers or names in the markup (fake data only)', () => {
    expect(render()).not.toMatch(/\d{4}[ -]\d{4}[ -]\d{4}/)
  })
})

describe('Net worth and the other tabs', () => {
  it('is wallets + investments - card debt - loan balance together', () => {
    useUi.setState({ accountTab: 'cards' })
    useData.setState({
      accounts: [main, saved, { ...fund, base_amount: 400 }],
      cards: [{ ...aCard, initial_balance: 300 }],
      loans: [{ ...aLoan, base_balance: 200 }],
    } as never)
    expect(netOf(renderToStaticMarkup(<CardsTab />))).toBe('฿900') // 1000 + 400 - 300 - 200
  })

  it('shows a negative net worth with a minus sign', () => {
    useData.setState({ accounts: [main], loans: [{ ...aLoan, base_balance: 5000 }] } as never)
    expect(netOf(renderToStaticMarkup(<CardsTab />))).toBe('−฿4,000')
  })

  it('does not count an investment as a wallet, and does not count the same money twice', () => {
    useData.setState({ accounts: [main, { ...fund, base_amount: 400 }], transactions: [tx({ type: 'TRANSFER', amount: 100, account_id: 'fund', metadata: { transfer: 'deposit' } })] })
    const html = renderToStaticMarkup(<CardsTab />)
    expect(netOf(html)).toBe('฿1,400')
  })

  it('shows the net worth on every tab', () => {
    for (const t of ['wallets', 'cards', 'invest'] as const) {
      useUi.setState({ accountTab: t })
      expect(netOf(renderToStaticMarkup(<CardsTab />))).toBe('฿1,000')
    }
  })

  it('keeps the investment list on the invest tab, with its own buttons and no wallet list', () => {
    useUi.setState({ accountTab: 'invest' })
    useData.setState({ accounts: [main, { ...fund, base_amount: 400 }] })
    const html = renderToStaticMarkup(<CardsTab />)
    expect(html).toContain('พอร์ตลงทุน')
    expect(html).toContain('พอร์ต') // fund name
    expect(html).toContain('ซื้อเพิ่ม')
    expect(html).toContain('ขาย/ถอน')
    expect(html).toContain('แก้มูลค่า')
    expect(html).toContain('เพิ่มพอร์ตลงทุน')
    expect(html).not.toContain('เงินในทุกกระเป๋ารวมกัน')
    expect(html).not.toContain('บัญชีหลัก')
  })

  it('shows the empty investment state', () => {
    useUi.setState({ accountTab: 'invest' })
    useData.setState({ accounts: [main] })
    expect(renderToStaticMarkup(<CardsTab />)).toContain('ยังไม่มีพอร์ตลงทุน')
  })

  it('keeps the cards and loans content on the cards tab, and not the wallet list', () => {
    useUi.setState({ accountTab: 'cards', debtTab: 'card' })
    useData.setState({ cards: [aCard], loans: [aLoan] } as never)
    const html = renderToStaticMarkup(<CardsTab />)
    for (const label of ['บัตรเครดิต', 'สินเชื่อ', 'บิลที่ยังต้องจ่าย']) expect(html).toContain(label)
    // "หนี้ & แผน" moved to the goals tab (JJ-84).
    expect(html).not.toContain('>หนี้ &amp; แผน<')
    expect(html).not.toContain('เงินในทุกกระเป๋ารวมกัน')
    expect(html).not.toContain('พอร์ตลงทุน')
  })

  it('keeps the card and loan sub-tabs working, and an old "debt" value shows the cards', () => {
    useData.setState({ cards: [aCard], loans: [{ ...aLoan, base_balance: 2000 }] } as never)
    useUi.setState({ accountTab: 'cards', debtTab: 'loan' })
    expect(renderToStaticMarkup(<CardsTab />)).toContain('สินเชื่อทดลอง')
    useUi.setState({ debtTab: 'card' })
    expect(renderToStaticMarkup(<CardsTab />)).toContain('บัตรทดลอง')
    useUi.setState({ debtTab: 'debt' as never })
    const html = renderToStaticMarkup(<CardsTab />)
    expect(html).toContain('บัตรทดลอง')
    expect(html).not.toContain('หนี้คงเหลือทั้งหมด')
  })

  it('falls back to the wallet tab for an unknown tab value', () => {
    useUi.setState({ accountTab: 'nope' as never })
    expect(renderToStaticMarkup(<CardsTab />)).toContain('เงินในทุกกระเป๋ารวมกัน')
  })

  it('shows the subscriptions button with its totals on every tab, and counts only active ones', () => {
    useData.setState({
      subscriptions: [
        { id: 's1', kind: 'out', is_active: true, monthly_amount: 100, cycle_months: 1 },
        { id: 's2', kind: 'in', is_active: true, monthly_amount: 250, cycle_months: 1 },
        { id: 's3', kind: 'out', is_active: false, monthly_amount: 999, cycle_months: 1 },
      ],
    } as never)
    for (const t of ['wallets', 'cards', 'invest'] as const) {
      useUi.setState({ accountTab: t })
      const html = renderToStaticMarkup(<CardsTab />)
      expect(html).toContain('รายการประจำ 2 รายการ')
      expect(html).toContain('จ่าย ฿100')
      expect(html).toContain('รับ ฿250')
    }
  })

  it('puts the subscriptions button after the tabs and before the content', () => {
    const html = renderToStaticMarkup(<CardsTab />)
    expect(html.indexOf('role="tablist"')).toBeLessThan(html.indexOf('รายการประจำ'))
    expect(html.indexOf('รายการประจำ')).toBeLessThan(html.indexOf('เงินในทุกกระเป๋ารวมกัน'))
  })

  it('has no counts in the tab labels', () => {
    const html = renderToStaticMarkup(<CardsTab />)
    const labels = [...html.matchAll(/role="tab"[^>]*>(.*?)<\/button>/g)].map((m) => m[1])
    expect(labels).toEqual(['กระเป๋าเงิน', 'บัตร &amp; สินเชื่อ', 'ลงทุน'])
  })
})
