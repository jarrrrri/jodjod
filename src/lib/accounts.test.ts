import { describe, expect, it } from 'vitest'
import type { Account, Transaction } from '../types/database'
import { accountBalance, accountMonthFlow, baseFor, netTransfers, transferTitle } from './accounts'
import { cashSummary, monthSummary } from './calculators'

const today = new Date(2026, 11, 20, 12)
const account: Account = { id: 'a1', user_id: 'u', kind: 'save', type: 'ออมทรัพย์', name: 'บัญชีเงินเก็บ', institution: 'KBank', base_amount: 85000, value_updated_at: null, sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '' }
const tx = (over: Partial<Transaction>): Transaction => ({
  id: crypto.randomUUID(), user_id: 'u', tx_date: today.toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const transfer = (amount: number, transfer: 'deposit' | 'withdraw', over: Partial<Transaction> = {}) =>
  tx({ type: 'TRANSFER', category: 'ออม/ลงทุน', amount, account_id: 'a1', metadata: { transfer }, ...over })

describe('accounts', () => {
  const list = [
    transfer(5000, 'deposit'),
    transfer(1000, 'withdraw'),
    transfer(2000, 'deposit', { tx_date: new Date(2026, 10, 5).toISOString() }),
    transfer(9999, 'deposit', { account_id: 'other' }),
  ]
  it('adds deposits and takes away withdrawals', () => {
    expect(accountBalance(account, list)).toBe(91000)
    expect(accountMonthFlow(account, list, today)).toBe(4000)
    expect(netTransfers(list)).toBe(15999)
  })
  it('keeps recorded transfers when the balance is typed in', () => {
    expect(baseFor(100000, account, list)).toBe(94000)
    expect(accountBalance({ ...account, base_amount: baseFor(100000, account, list) }, list)).toBe(100000)
    expect(baseFor(500, null, list)).toBe(500)
  })
  it('names transfers by kind', () => {
    expect(transferTitle(account, 'deposit')).toBe('ฝากเข้า บัญชีเงินเก็บ')
    expect(transferTitle({ kind: 'invest', name: 'พอร์ต' }, 'withdraw')).toBe('ขาย/ถอนจาก พอร์ต')
  })
  it('takes deposits out of cash without counting them as spending', () => {
    const month = [tx({ type: 'INCOME', category: 'รายรับ', amount: 30000 }), tx({ amount: 500 }), transfer(5000, 'deposit'), transfer(1000, 'withdraw')]
    expect(cashSummary(month, [], today)).toMatchObject({ income: 30000, cashLeft: 25500 })
    expect(monthSummary(month, 2026, 11, today)).toMatchObject({ income: 30000, expense: 500, net: 29500, transferred: 4000, transferCount: 2 })
    expect(monthSummary(month, 2026, 11, today).days[19].expense).toBe(500)
  })
})
