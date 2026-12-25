import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { walletMonthFlow } from '../../lib/wallets'
import type { Account, Transaction } from '../../types/database'
import { dayLabel, groupByDay, matchesFilter, openingRow, walletRows } from './WalletDetailRows'

// Made-up wallets and rows.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '2026-11-01T00:00:00', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0 })
const ew = wallet({ id: 'ew', kind: 'ewallet', name: 'วอลเล็ต' })
const saved = wallet({ id: 'save', kind: 'save', type: 'ออมทรัพย์', name: 'เงินเก็บ' })
const accounts = [main, ew, saved]

let n = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`, user_id: 'u', tx_date: '2026-12-20T10:00:00', type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false,
  metadata: {}, created_at: '2026-12-20T10:00:00', ...over,
})

const income = tx({ id: 'inc', type: 'INCOME', category: 'รายรับ', item_title: 'เงินเดือน', amount: 3000 })
const spend = tx({ id: 'exp', item_title: 'ข้าว', amount: 61, tx_date: '2026-12-19T12:00:00' })
const bill = tx({ id: 'bill', type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', item_title: 'ชำระบัตร', amount: 500, tx_date: '2026-12-18T09:00:00' })
const toEw = tx({ id: 'x1', type: 'TRANSFER', category: 'อื่นๆ', item_title: 'โอนจาก บัญชีหลัก ไป วอลเล็ต', amount: 1500, account_id: 'main', to_account_id: 'ew', metadata: { transfer: 'wallet' }, tx_date: '2026-12-20T08:00:00' })
const deposit = tx({ id: 'dep', type: 'TRANSFER', category: 'ออม/ลงทุน', item_title: 'ฝากเข้า เงินเก็บ', amount: 5000, account_id: 'save', metadata: { transfer: 'deposit' }, tx_date: '2026-12-17T08:00:00' })
const withdraw = tx({ id: 'wd', type: 'TRANSFER', category: 'ออม/ลงทุน', item_title: 'ถอนจาก เงินเก็บ', amount: 200, account_id: 'save', metadata: { transfer: 'withdraw' }, tx_date: '2026-12-17T09:00:00' })
const onCard = tx({ id: 'card', payment_method: 'CREDIT_CARD', card_id: 'c1', card_name_snapshot: 'บัตร', amount: 99 })
const ewSpend = tx({ id: 'ewx', account_id: 'ew', amount: 40 })
const all = [income, spend, bill, toEw, deposit, withdraw, onCard, ewSpend]

const ids = (rows: { tx: Transaction }[]) => rows.map((r) => r.tx.id)

describe('filters', () => {
  it('sorts rows into in, out and transfers', () => {
    const filters = (row: Parameters<typeof matchesFilter>[0]) => (['all', 'in', 'out', 'xfer'] as const).filter((f) => matchesFilter(row, f))
    expect(filters({ kind: 'in', amount: 5 })).toEqual(['all', 'in'])
    expect(filters({ kind: 'out', amount: -5 })).toEqual(['all', 'out'])
    expect(filters({ kind: 'xfer', amount: 5 })).toEqual(['all', 'in', 'xfer'])
    expect(filters({ kind: 'xfer', amount: -5 })).toEqual(['all', 'out', 'xfer'])
  })

  it('shows only the rows of the wallet, newest first, under each filter', () => {
    expect(ids(walletRows(main, all, accounts, [], 'all'))).toEqual(['inc', 'x1', 'exp', 'bill', 'wd', 'dep'])
    expect(ids(walletRows(main, all, accounts, [], 'in'))).toEqual(['inc', 'wd'])
    expect(ids(walletRows(main, all, accounts, [], 'out'))).toEqual(['x1', 'exp', 'bill', 'dep'])
    expect(ids(walletRows(main, all, accounts, [], 'xfer'))).toEqual(['x1', 'wd', 'dep'])
    expect(ids(walletRows(ew, all, accounts, [], 'all'))).toEqual(['ewx', 'x1'])
  })

  it('lists a move between wallets as in on one side and out on the other', () => {
    expect(ids(walletRows(ew, [toEw], accounts, [], 'in'))).toEqual(['x1'])
    expect(walletRows(ew, [toEw], accounts, [], 'out')).toEqual([])
    expect(ids(walletRows(main, [toEw], accounts, [], 'out'))).toEqual(['x1'])
    expect(walletRows(main, [toEw], accounts, [], 'in')).toEqual([])
    expect(ids(walletRows(saved, [deposit, withdraw], accounts, [], 'in'))).toEqual(['dep'])
  })

  it('leaves out card spending and other wallets', () => {
    const rows = ids(walletRows(main, all, accounts, [], 'all'))
    expect(rows).not.toContain('card')
    expect(rows).not.toContain('ewx')
  })
})

describe('row text', () => {
  it('names a transfer by its other side', () => {
    const [mainSide] = walletRows(main, [toEw], accounts, [], 'all')
    const [ewSide] = walletRows(ew, [toEw], accounts, [], 'all')
    expect(mainSide).toMatchObject({ kind: 'xfer', title: 'โอนไป วอลเล็ต', amount: -1500 })
    expect(ewSide).toMatchObject({ kind: 'xfer', title: 'รับโอนจาก บัญชีหลัก', amount: 1500 })
    expect(mainSide.detail).toBe('โอนระหว่างกระเป๋า · ไม่นับเป็นรายรับ/รายจ่าย')
  })

  it('names old deposits and withdrawals the same way', () => {
    const rows = (w: Account) => walletRows(w, [deposit, withdraw], accounts, [], 'all').map((r) => [r.title, r.amount])
    expect(rows(main)).toEqual([['รับโอนจาก เงินเก็บ', 200], ['โอนไป เงินเก็บ', -5000]])
    expect(rows(saved)).toEqual([['โอนไป บัญชีหลัก', -200], ['รับโอนจาก บัญชีหลัก', 5000]])
  })

  it('treats a transfer with no account as the default wallet’s', () => {
    const fromMain = tx({ type: 'TRANSFER', amount: 10, account_id: null, to_account_id: 'ew', metadata: { transfer: 'wallet' } })
    expect(walletRows(ew, [fromMain], accounts, [], 'all')[0].title).toBe('รับโอนจาก บัญชีหลัก')
  })

  it('keeps the saved title when the other wallet is gone', () => {
    const gone = tx({ type: 'TRANSFER', item_title: 'โอนจาก วอลเล็ต ไป เก่า', amount: 10, account_id: 'ew', to_account_id: null, metadata: { transfer: 'wallet' } })
    expect(walletRows(ew, [gone], accounts, [], 'all')[0]).toMatchObject({ title: 'โอนจาก วอลเล็ต ไป เก่า', amount: -10 })
  })

  it('shows income and spending with their category', () => {
    const custom = [{ id: 'cat1', label: 'กาแฟ', color: 0, kind: 'out' } as never]
    const coffee = tx({ id: 'cof', category: 'อื่นๆ', category_id: 'cat1', item_title: 'ลาเต้', amount: 60 })
    const rows = walletRows(main, [income, bill, coffee], accounts, custom, 'all')
    expect(rows.map((r) => [r.kind, r.title, r.detail, r.amount])).toEqual([
      ['in', 'เงินเดือน', 'รายรับ · รายรับ', 3000],
      ['out', 'ลาเต้', 'รายจ่าย · กาแฟ', -60],
      ['out', 'ชำระบัตร', 'รายจ่าย · ชำระบัตรเครดิต', -500],
    ])
  })
})

describe('days', () => {
  const today = new Date('2026-12-20T15:00:00')

  it('labels today, this year and other years', () => {
    expect(dayLabel(new Date('2026-12-20T01:00:00'), today)).toBe('วันนี้ · 20 ธ.ค.')
    expect(dayLabel(new Date('2026-12-18T01:00:00'), today)).toBe('18 ธ.ค.')
    expect(dayLabel(new Date('2025-12-18T01:00:00'), today)).toBe('18 ธ.ค. 68')
  })

  it('puts rows of the same day together, in order', () => {
    const days = groupByDay(walletRows(main, all, accounts, [], 'all'), today)
    expect(days.map((d) => [d.label, ids(d.rows)])).toEqual([
      ['วันนี้ · 20 ธ.ค.', ['inc', 'x1']],
      ['19 ธ.ค.', ['exp']],
      ['18 ธ.ค.', ['bill']],
      ['17 ธ.ค.', ['wd', 'dep']],
    ])
  })
})

describe('opening balance', () => {
  it('shows under "ทั้งหมด" when the wallet started with money', () => {
    expect(openingRow(wallet({ base_amount: 42000, created_at: '2026-11-01T00:00:00' }), 'all')).toEqual({ label: 'ยอดยกมา 1 พ.ย. 69', amount: 42000 })
  })

  it('does not show under other filters, or when it started at 0 or below', () => {
    expect(openingRow(wallet({ base_amount: 42000 }), 'in')).toBeNull()
    expect(openingRow(wallet({ base_amount: 42000 }), 'xfer')).toBeNull()
    expect(openingRow(wallet({ base_amount: 0 }), 'all')).toBeNull()
    expect(openingRow(wallet({ base_amount: -5 }), 'all')).toBeNull()
  })

  it('leaves the date out when it is unknown', () => {
    expect(openingRow(wallet({ base_amount: 10, created_at: '' }), 'all')).toEqual({ label: 'ยอดยกมา', amount: 10 })
  })
})

describe('edge cases', () => {
  // Rows are saved as UTC (`toISOString`), so the day they belong to depends on the phone's zone.
  const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env
  const zone = env.TZ
  beforeAll(() => {
    env.TZ = 'Asia/Bangkok'
  })
  afterAll(() => {
    if (zone === undefined) delete env.TZ
    else env.TZ = zone
  })

  it('shows the year on the day heading when the row is from another year', () => {
    const today = new Date('2026-01-02T10:00:00')
    const rows = walletRows(main, [tx({ id: 'a', tx_date: '2026-01-01T10:00:00' }), tx({ id: 'b', tx_date: '2025-12-31T10:00:00' })], accounts, [], 'all')
    expect(groupByDay(rows, today).map((d) => d.label)).toEqual(['1 ม.ค.', '31 ธ.ค. 68'])
  })

  it('does not call the same day a year ago "วันนี้"', () => {
    const today = new Date('2026-12-20T10:00:00')
    expect(dayLabel(new Date('2025-12-20T10:00:00'), today)).toBe('20 ธ.ค. 68')
    expect(dayLabel(new Date('2027-12-20T10:00:00'), today)).toBe('20 ธ.ค. 70')
  })

  it('keeps rows either side of midnight on their own day (UTC+7)', () => {
    const today = new Date('2026-12-21T12:00:00+07:00')
    const late = tx({ id: 'late', tx_date: '2026-12-20T16:59:59.000Z' }) // 20 Dec 23:59:59
    const early = tx({ id: 'early', tx_date: '2026-12-20T17:00:00.000Z' }) // 21 Dec 00:00:00
    const days = groupByDay(walletRows(main, [late, early], accounts, [], 'all'), today)
    expect(days.map((d) => [d.label, ids(d.rows)])).toEqual([
      ['วันนี้ · 21 ธ.ค.', ['early']],
      ['20 ธ.ค.', ['late']],
    ])
  })

  it('counts a row just after midnight on the 1st in the new month', () => {
    const today = new Date('2026-12-15T12:00:00+07:00')
    const nov = tx({ type: 'INCOME', amount: 7, tx_date: '2026-11-30T16:59:59.000Z' })
    const dec = tx({ type: 'INCOME', amount: 11, tx_date: '2026-11-30T17:00:00.000Z' })
    expect(walletMonthFlow(main, [nov, dec], today)).toEqual({ in: 11, out: 0 })
  })

  it('shows no opening row when it started at 0 or below, whatever the date', () => {
    for (const base_amount of [0, -0, -1, -0.01]) expect(openingRow(wallet({ base_amount }), 'all')).toBeNull()
    expect(openingRow(wallet({ base_amount: 0.01, created_at: '2026-11-01T00:00:00' }), 'all')).toMatchObject({ amount: 0.01 })
  })

  it('shows an old deposit or withdrawal with no account on the default wallet only, under its saved title', () => {
    const dep = tx({ id: 'd0', type: 'TRANSFER', item_title: 'ฝากเงิน', amount: 300, account_id: null, metadata: { transfer: 'deposit' } })
    const wd = tx({ id: 'w0', type: 'TRANSFER', item_title: 'ถอนเงิน', amount: 80, account_id: null, metadata: { transfer: 'withdraw' } })
    expect(walletRows(main, [dep, wd], accounts, [], 'all').map((r) => [r.tx.id, r.title, r.amount])).toEqual(
      expect.arrayContaining([['d0', 'ฝากเงิน', -300], ['w0', 'ถอนเงิน', 80]]),
    )
    expect(walletRows(ew, [dep, wd], accounts, [], 'all')).toEqual([])
    expect(walletRows(saved, [dep, wd], accounts, [], 'all')).toEqual([])
  })

  it('a transfer with no metadata is listed as a deposit, the same as the balance counts it', () => {
    const bare = tx({ type: 'TRANSFER', amount: 10, account_id: 'ew', metadata: {} })
    const rows = walletRows(ew, [bare], accounts, [], 'all')
    expect(rows.map((r) => r.amount)).toEqual([10])
  })

  it('keeps the saved title when the destination was deleted (null or dangling id)', () => {
    for (const to_account_id of [null, 'deleted']) {
      const t = tx({ type: 'TRANSFER', item_title: 'โอนจาก บัญชีหลัก ไป เก่า', amount: 25, account_id: 'main', to_account_id, metadata: { transfer: 'wallet' } })
      expect(walletRows(main, [t], accounts, [], 'all')[0]).toMatchObject({ title: 'โอนจาก บัญชีหลัก ไป เก่า', amount: -25 })
      expect(walletRows(ew, [t], accounts, [], 'all')).toEqual([])
    }
  })

  it('lists a card bill under "เงินออก" and not under "เงินเข้า" or "โอน"', () => {
    const paid = tx({ id: 'pay', type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount: 900, account_id: 'ew', payment_method: 'CASH_TRANSFER' })
    expect(ids(walletRows(ew, [paid], accounts, [], 'out'))).toEqual(['pay'])
    expect(walletRows(ew, [paid], accounts, [], 'in')).toEqual([])
    expect(walletRows(ew, [paid], accounts, [], 'xfer')).toEqual([])
    expect(walletRows(main, [paid], accounts, [], 'all')).toEqual([])
    expect(walletRows(ew, [paid], accounts, [], 'out')[0]).toMatchObject({ kind: 'out', amount: -900 })
  })

  it('never lists credit card rows, under any filter or wallet', () => {
    const rows = [
      tx({ id: 'c1', payment_method: 'CREDIT_CARD', card_id: 'c', amount: 10 }),
      tx({ id: 'c2', type: 'INCOME', payment_method: 'CREDIT_CARD', card_id: 'c', amount: 10 }),
      tx({ id: 'c3', payment_method: 'CREDIT_CARD', card_id: 'c', account_id: 'ew', amount: 10 }),
    ]
    for (const w of [main, ew, saved]) for (const f of ['all', 'in', 'out', 'xfer'] as const) expect(walletRows(w, rows, accounts, [], f)).toEqual([])
  })

  it('shows nothing for an investment account', () => {
    const inv = wallet({ id: 'inv', kind: 'invest', name: 'กองทุน' })
    expect(walletRows(inv, [tx({ account_id: 'inv' }), deposit], [...accounts, inv], [], 'all')).toEqual([])
  })

  it('orders rows at the same moment by when they were made, and keeps cents', () => {
    const a = tx({ id: 'a', amount: 0.1, tx_date: '2026-12-20T10:00:00', created_at: '2026-12-20T10:00:01' })
    const b = tx({ id: 'b', amount: 0.2, tx_date: '2026-12-20T10:00:00', created_at: '2026-12-20T10:00:02' })
    const rows = walletRows(main, [a, b], accounts, [], 'all')
    expect(ids(rows)).toEqual(['b', 'a'])
    expect(rows.map((r) => r.amount)).toEqual([-0.2, -0.1])
  })

  it('has no rows for an empty list', () => {
    expect(walletRows(main, [], accounts, [], 'all')).toEqual([])
    expect(groupByDay([], new Date())).toEqual([])
  })
})
