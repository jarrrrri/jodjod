import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

const { useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { WalletDetail } = await import('./WalletDetail')
const { PAGE_SIZE } = await import('./WalletDetailRows')

// Made-up wallets and rows.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '2026-11-01T00:00:00', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', institution: 'ธนาคารตัวอย่าง', is_default: true, sort_order: 0, base_amount: 1000 })
const ew = wallet({ id: 'ew', kind: 'ewallet', name: 'วอลเล็ต' })

let n = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`, user_id: 'u', tx_date: '2026-12-20T10:00:00', type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false,
  metadata: {}, created_at: '2026-12-20T10:00:00', ...over,
})

/**
 * Server rendering reads a store's initial state, not its current one, so the test writes to both.
 * Each test file runs on its own copy of the stores, so this does not reach other files.
 */
function set<T extends object>(store: { setState: (p: Partial<T>) => void; getInitialState: () => T }, patch: Partial<T>) {
  store.setState(patch)
  Object.assign(store.getInitialState(), patch)
}

const render = (walletId: string, filter?: 'all' | 'in' | 'out' | 'xfer') => renderToStaticMarkup(<WalletDetail walletId={walletId} initialFilter={filter} />)
const count = (html: string, re: RegExp) => html.match(re)?.length ?? 0

beforeEach(() => {
  set(useUi, { today: new Date('2026-12-20T15:00:00'), sheets: [] })
  set(useData, {
    accounts: [main, ew],
    categories: [],
    transactions: [
      tx({ type: 'INCOME', category: 'รายรับ', item_title: 'เงินเดือน', amount: 3000 }),
      tx({ item_title: 'ข้าว', amount: 61, tx_date: '2026-12-18T12:00:00' }),
      tx({ type: 'TRANSFER', category: 'อื่นๆ', item_title: 'โอน', amount: 500, account_id: 'main', to_account_id: 'ew', metadata: { transfer: 'wallet' } }),
    ],
  })
})

describe('WalletDetail', () => {
  it('shows the header, the balance, this month and the three buttons', () => {
    const html = render('main')
    expect(html).toContain('aria-label="กลับไปหน้ากระเป๋าเงิน"')
    expect(html).toContain('<h1 class="truncate text-lg font-bold">บัญชีหลัก</h1>')
    expect(html).toContain('บัญชีธนาคาร · ธนาคารตัวอย่าง · คงเหลือ')
    expect(html).toContain('฿3,439') // 1,000 + 3,000 − 61 − 500
    expect(html).toContain('เงินเข้าเดือนนี้')
    expect(html).toContain('฿3,000')
    expect(html).toContain('เงินออกเดือนนี้')
    expect(html).toContain('฿61')
    for (const label of ['เงินเข้า', 'จ่ายออก', 'โอน']) expect(html).toMatch(new RegExp(`</svg> ${label}</button>`))
  })

  it('has an edit button named after the wallet, which a long name does not push out', () => {
    const name = 'ชื่อยาวมาก'.repeat(3)
    set(useData, { accounts: [{ ...main, name }, ew] })
    const header = render('main').match(/<header.*?<\/header>/s)![0]
    expect(header).toContain(`<h1 class="truncate text-lg font-bold">${name}</h1>`)
    const button = header.match(new RegExp(`<button[^>]*aria-label="แก้ไขบัญชี ${name}"[^>]*>.*?</button>`, 's'))![0]
    expect(button).toMatch(/class="[^"]*h-11 shrink-0[^"]*text-\[#4338CA\]"/)
    expect(button).toMatch(/<\/svg> แก้ไข<\/button>$/)
    expect(render('nope')).not.toContain('แก้ไข')
  })

  it('groups rows by day with signed amounts, and ends with the opening balance', () => {
    const html = render('main')
    expect(html.indexOf('วันนี้ · 20 ธ.ค.')).toBeLessThan(html.indexOf('18 ธ.ค.'))
    expect(html).toContain('+฿3,000')
    expect(html).toContain('−฿61')
    expect(html).toContain('โอนไป วอลเล็ต')
    expect(html).toContain('−฿500')
    expect(html).toMatch(/data-row="opening".*ยอดยกมา 1 พ\.ย\. 69.*฿1,000/s)
    expect(html.lastIndexOf('data-row=')).toBe(html.indexOf('data-row="opening"'))
  })

  it('makes money in and out tappable, but not transfers', () => {
    const html = render('main')
    expect(html).toMatch(/<button data-row="in"/)
    expect(html).toMatch(/<button data-row="out"/)
    expect(html).toMatch(/<div data-row="xfer"/)
  })

  it('names the transfer from the other side too', () => {
    const html = render('ew')
    expect(html).toContain('รับโอนจาก บัญชีหลัก')
    expect(html).toContain('+฿500')
    expect(html).not.toContain('data-row="opening"')
  })

  it('shows only the rows of the filter, and no opening balance', () => {
    const html = render('main', 'out')
    expect(count(html, /data-row="/g)).toBe(2)
    expect(html).toContain('−฿61')
    expect(html).toContain('โอนไป วอลเล็ต')
    expect(html).not.toContain('เงินเดือน')
    expect(html).not.toContain('ยอดยกมา')
    expect(html).toContain('aria-checked="true"')
    expect(html).toMatch(/aria-checked="true"[^>]*>เงินออก</)
  })

  it('lists money moved in under "เงินเข้า", and says the month total leaves it out', () => {
    const html = render('ew', 'in')
    expect(html).toContain('รับโอนจาก บัญชีหลัก')
    expect(html).toMatch(/เงินเข้าเดือนนี้<\/span><span[^>]*>฿0(\.00)?<\/span>/)
    expect(html).toContain('รับโอนอีก ฿500 ไม่นับรวม')
    expect(html).not.toContain('โอนออกอีก')
    expect(render('main')).toContain('โอนออกอีก ฿500 ไม่นับรวม')
  })

  it('says so when there is nothing', () => {
    set(useData, { transactions: [] })
    const html = render('ew', 'in')
    expect(html).toContain('ยังไม่มีรายการในหมวดนี้')
    expect(html).toContain('กด “เงินเข้า” หรือ “จ่ายออก” ด้านบนเพื่อบันทึก')
  })

  it('shows the first page and a button for the rest', () => {
    const many = Array.from({ length: PAGE_SIZE + 3 }, (_, i) => tx({ amount: 1, tx_date: new Date(2026, 11, 20, 12, 0, i).toISOString() }))
    set(useData, { transactions: many })
    const html = render('main')
    expect(count(html, /data-row="out"/g)).toBe(PAGE_SIZE)
    expect(html).toContain('ดูเพิ่ม (3 รายการ)')
    expect(html).not.toContain('data-row="opening"')
  })

  it('copes with a wallet that is gone', () => {
    expect(render('nope')).toContain('ไม่พบกระเป๋านี้')
  })

  it('shows exactly one page of 50 with no "ดูเพิ่ม", and the opening balance', () => {
    const rows = Array.from({ length: PAGE_SIZE }, (_, i) => tx({ amount: 1, tx_date: new Date(2026, 11, 20, 12, 0, i).toISOString() }))
    set(useData, { transactions: rows })
    const html = render('main')
    expect(count(html, /data-row="out"/g)).toBe(PAGE_SIZE)
    expect(html).not.toContain('ดูเพิ่ม')
    expect(html).toContain('data-row="opening"')
  })

  it('with 51 rows shows 50, "ดูเพิ่ม (1 รายการ)" and holds back the opening balance', () => {
    const rows = Array.from({ length: PAGE_SIZE + 1 }, (_, i) => tx({ item_title: `รายการ-${i}`, amount: 1, tx_date: new Date(2026, 11, 20, 12, 0, i).toISOString() }))
    set(useData, { transactions: rows })
    const html = render('main')
    expect(count(html, /data-row="out"/g)).toBe(PAGE_SIZE)
    expect(html).toContain('ดูเพิ่ม (1 รายการ)')
    expect(html).not.toContain('data-row="opening"')
    // The oldest row (i = 0) is the one held back.
    expect(html).not.toContain('รายการ-0<')
    expect(html).toContain('รายการ-1<')
  })

  it('counts pages after the filter, not before', () => {
    const outs = Array.from({ length: 30 }, (_, i) => tx({ amount: 1, tx_date: new Date(2026, 11, 20, 12, 0, i).toISOString() }))
    const ins = Array.from({ length: 30 }, (_, i) => tx({ type: 'INCOME', amount: 1, tx_date: new Date(2026, 11, 19, 12, 0, i).toISOString() }))
    set(useData, { transactions: [...outs, ...ins] })
    expect(render('main', 'out')).not.toContain('ดูเพิ่ม')
    expect(render('main')).toContain('ดูเพิ่ม (10 รายการ)')
  })

  it('shows the empty message and the opening balance together when there are no rows', () => {
    set(useData, { transactions: [] })
    const html = render('main')
    expect(html).toContain('ยังไม่มีรายการในหมวดนี้')
    expect(html).toContain('ยอดยกมา')
  })

  it('does not show the opening balance of a wallet that started at 0 or below', () => {
    for (const base_amount of [0, -500]) {
      set(useData, { accounts: [{ ...main, base_amount }, ew] })
      expect(render('main')).not.toContain('ยอดยกมา')
    }
  })

  it('shows no credit card rows, and counts a card bill as money out', () => {
    set(useData, {
      transactions: [
        tx({ item_title: 'ร้านบัตร', payment_method: 'CREDIT_CARD', card_id: 'c', amount: 999 }),
        tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', item_title: 'ชำระบัตร', amount: 400 }),
      ],
    })
    const html = render('main', 'out')
    expect(html).not.toContain('ร้านบัตร')
    expect(html).toContain('ชำระบัตร')
    expect(html).toContain('−฿400')
    expect(count(html, /data-row="/g)).toBe(1)
  })

  it('shows an old deposit with no account and a transfer whose destination was deleted', () => {
    set(useData, {
      transactions: [
        tx({ type: 'TRANSFER', item_title: 'ฝากเก่า', amount: 70, account_id: null, metadata: { transfer: 'deposit' } }),
        tx({ type: 'TRANSFER', item_title: 'โอนไปปลายทางที่ลบแล้ว', amount: 30, account_id: 'main', to_account_id: null, metadata: { transfer: 'wallet' } }),
      ],
    })
    const html = render('main', 'xfer')
    expect(html).toContain('ฝากเก่า')
    expect(html).toContain('โอนไปปลายทางที่ลบแล้ว')
    expect(html).toContain('−฿70')
    expect(html).toContain('−฿30')
  })

  // Rendering to a string cannot press a button. By the code, `pickFilter` sets the filter and the
  // page size together, so a filter change goes back to the first page.
  it.todo('goes back to the first page when the filter changes (needs a DOM to click in)')
})
