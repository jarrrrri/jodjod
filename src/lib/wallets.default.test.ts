// JJ-38: moving the default wallet without moving any money. All wallets and amounts are made up.
import { describe, expect, it } from 'vitest'
import { PAYMENT_CATEGORY, type Account, type Transaction } from '../types/database'
import { nextDefaultWallet, pinDefaultRows, walletBalance, walletOf, walletsTotal } from './wallets'

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
let n = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++n}`, user_id: 'u', tx_date: '2026-12-20T10:00:00', type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, to_account_id: null, is_edited: false,
  metadata: {}, created_at: '2026-12-20T10:00:00', ...over,
})

/** Moves the default flag from `oldId` to `newId`, like set_default_wallet does after pinning. */
const switched = (accounts: Account[], oldId: string, newId: string) =>
  accounts.map((a) => (a.id === newId ? { ...a, is_default: true } : a.id === oldId ? { ...a, is_default: false } : a))
const balances = (accounts: Account[], rows: Transaction[]) => Object.fromEntries(accounts.filter((a) => a.kind !== 'invest').map((a) => [a.id, walletBalance(a, rows)]))

describe('nextDefaultWallet', () => {
  const main = wallet({ id: 'main', is_default: true, sort_order: 0 })

  it('takes the first spending wallet in sort order, past savings, investments and deleted ones', () => {
    const accounts = [
      main,
      wallet({ id: 'save', kind: 'save', sort_order: 1 }),
      wallet({ id: 'fund', kind: 'invest', sort_order: 2 }),
      wallet({ id: 'gone', kind: 'cash', sort_order: 3, archived_at: '2026-12-01T00:00:00Z' }),
      wallet({ id: 'ew', kind: 'ewallet', sort_order: 7 }),
      wallet({ id: 'cash', kind: 'cash', sort_order: 5 }),
    ]
    expect(nextDefaultWallet(accounts, 'main')?.id).toBe('cash')
  })

  it('takes a savings wallet when only savings are left', () => {
    const accounts = [main, wallet({ id: 's2', kind: 'save', sort_order: 9 }), wallet({ id: 's1', kind: 'save', sort_order: 4 }), wallet({ id: 'fund', kind: 'invest', sort_order: 0 })]
    expect(nextDefaultWallet(accounts, 'main')?.id).toBe('s1')
  })

  it('is none when only investments or deleted wallets are left', () => {
    expect(nextDefaultWallet([main, wallet({ id: 'fund', kind: 'invest' }), wallet({ id: 'gone', archived_at: '2026-12-01T00:00:00Z' })], 'main')).toBeUndefined()
  })

  it('keeps the order the accounts came in for the same sort_order', () => {
    expect(nextDefaultWallet([main, wallet({ id: 'b1' }), wallet({ id: 'b2' })], 'main')?.id).toBe('b1')
  })
})

describe('pinDefaultRows', () => {
  it('names the old default on every row that counted as its money by naming none', () => {
    const rows = [
      tx({ id: 'in', type: 'INCOME', category: 'รายรับ' }),
      tx({ id: 'out' }),
      tx({ id: 'bill', type: 'CARD_BILL_PAYMENT', category: PAYMENT_CATEGORY }),
      tx({ id: 'xfer', type: 'TRANSFER', to_account_id: 'b', metadata: { transfer: 'wallet' } }),
      tx({ id: 'dep', type: 'TRANSFER', account_id: 'fund', metadata: { transfer: 'deposit' } }),
      tx({ id: 'wd', type: 'TRANSFER', account_id: 'fund', metadata: { transfer: 'withdraw' } }),
      tx({ id: 'gonefund', type: 'TRANSFER', account_id: null, metadata: { transfer: 'deposit' } }),
    ]
    expect(pinDefaultRows(rows, 'main').map((t) => [t.id, t.account_id, t.to_account_id])).toEqual([
      ['in', 'main', null],
      ['out', 'main', null],
      ['bill', 'main', null],
      ['xfer', 'main', 'b'],
      ['dep', 'fund', 'main'],
      ['wd', 'fund', 'main'],
      ['gonefund', null, 'main'],
    ])
  })

  it('leaves card spending, rows naming a wallet and rows pinned before as the same objects', () => {
    const rows = [
      tx({ payment_method: 'CREDIT_CARD', card_id: 'c' }),
      tx({ type: 'INCOME', payment_method: 'CREDIT_CARD' }),
      tx({ account_id: 'b' }),
      tx({ type: 'TRANSFER', account_id: 'b', to_account_id: null, metadata: { transfer: 'wallet' } }),
      tx({ type: 'TRANSFER', account_id: 'fund', to_account_id: 'old', metadata: { transfer: 'deposit' } }),
    ]
    const pinned = pinDefaultRows(rows, 'main')
    pinned.forEach((t, i) => expect(t).toBe(rows[i]))
  })

  it('pins twice to the same result', () => {
    const rows = [tx({}), tx({ type: 'TRANSFER', account_id: 'fund', metadata: { transfer: 'deposit' } })]
    const once = pinDefaultRows(rows, 'main')
    expect(pinDefaultRows(once, 'other')).toEqual(once)
  })
})

describe('switching the default wallet keeps every balance', () => {
  const a = wallet({ id: 'a', name: 'เอ', is_default: true, base_amount: 1000, sort_order: 0 })
  const b = wallet({ id: 'b', name: 'บี', kind: 'ewallet', base_amount: 500, sort_order: 1 })
  const c = wallet({ id: 'c', name: 'ซี', kind: 'save', base_amount: 50, sort_order: 2 })
  const fund = wallet({ id: 'fund', kind: 'invest', base_amount: 0 })
  const accounts = [a, b, c, fund]
  const everyRow = () => [
    tx({ type: 'INCOME', category: 'รายรับ', amount: 2000 }),
    tx({ type: 'INCOME', category: 'รายรับ', amount: 30, account_id: 'b' }),
    tx({ amount: 300 }),
    tx({ amount: 40, account_id: 'c' }),
    tx({ amount: 999, payment_method: 'CREDIT_CARD', card_id: 'card' }),
    tx({ type: 'CARD_BILL_PAYMENT', category: PAYMENT_CATEGORY, amount: 250 }),
    tx({ type: 'CARD_BILL_PAYMENT', category: PAYMENT_CATEGORY, amount: 25, account_id: 'b' }),
    tx({ type: 'TRANSFER', amount: 70, to_account_id: 'b', metadata: { transfer: 'wallet' } }),
    tx({ type: 'TRANSFER', amount: 60, account_id: 'a', to_account_id: 'c', metadata: { transfer: 'wallet' } }),
    tx({ type: 'TRANSFER', amount: 20, account_id: 'b', to_account_id: 'a', metadata: { transfer: 'wallet' } }),
    tx({ type: 'TRANSFER', amount: 15, account_id: 'c', to_account_id: null, metadata: { transfer: 'wallet' } }),
    tx({ type: 'TRANSFER', amount: 200, account_id: 'fund', metadata: { transfer: 'deposit' } }),
    tx({ type: 'TRANSFER', amount: 80, account_id: 'fund', metadata: { transfer: 'withdraw' } }),
    tx({ type: 'TRANSFER', amount: 35, account_id: 'c', metadata: { transfer: 'deposit' } }),
    tx({ type: 'TRANSFER', amount: 45, account_id: null, metadata: { transfer: 'deposit' } }),
    tx({ type: 'TRANSFER', amount: 5, account_id: null, metadata: { transfer: 'withdraw' } }),
  ]

  it.each([['b'], ['c']])('to %s, for every kind of row', (to) => {
    const rows = everyRow()
    const before = balances(accounts, rows)
    const total = walletsTotal(accounts, rows)
    const after = switched(accounts, 'a', to)
    const pinned = pinDefaultRows(rows, 'a')
    expect(balances(after, pinned)).toEqual(before)
    expect(walletsTotal(after, pinned)).toBe(total)
    // Without pinning, money would follow the flag.
    expect(balances(after, rows)).not.toEqual(before)
  })

  it('and back again, twice', () => {
    const rows = everyRow()
    const before = balances(accounts, rows)
    const once = pinDefaultRows(rows, 'a')
    const twice = pinDefaultRows(once, 'b')
    expect(balances(switched(switched(accounts, 'a', 'b'), 'b', 'a'), twice)).toEqual(before)
  })

  it('keeps the wallet a row is shown in', () => {
    const rows = everyRow()
    const pinned = pinDefaultRows(rows, 'a')
    const after = switched(accounts, 'a', 'b')
    expect(pinned.map((t) => walletOf(t, after)?.id)).toEqual(rows.map((t) => walletOf(t, accounts)?.id))
  })

  it('A 1,000 with 300 spent in the chat, B 500: B made the default leaves A 700, B 500, 1,200 in all', () => {
    const rows = [tx({ amount: 300 })]
    const after = switched([a, b], 'a', 'b')
    const pinned = pinDefaultRows(rows, 'a')
    expect(balances(after, pinned)).toEqual({ a: 700, b: 500 })
    expect(walletsTotal(after, pinned)).toBe(1200)
    expect(pinned[0].account_id).toBe('a')
  })

  it('default 1,000, B 500, 200 moved into B: deleting the default leaves B 700 and 700 in all', () => {
    for (const move of [
      tx({ type: 'TRANSFER', amount: 200, account_id: 'b', metadata: { transfer: 'deposit' } }),
      tx({ type: 'TRANSFER', amount: 200, account_id: null, to_account_id: 'b', metadata: { transfer: 'wallet' } }),
      tx({ type: 'TRANSFER', amount: 200, account_id: 'a', to_account_id: 'b', metadata: { transfer: 'wallet' } }),
    ]) {
      expect(balances([a, b], [move])).toEqual({ a: 800, b: 700 })
      const next = nextDefaultWallet([a, b], 'a')!
      const after = switched([a, b], 'a', next.id).map((w) => (w.id === 'a' ? { ...w, archived_at: '2026-12-20T00:00:00Z' } : w))
      const pinned = pinDefaultRows([move], 'a')
      expect(next.id).toBe('b')
      expect(walletBalance(after[1], pinned)).toBe(700)
      expect(walletsTotal(after, pinned)).toBe(700)
    }
  })
})
