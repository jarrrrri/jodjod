import { describe, expect, it } from 'vitest'
import type { Account, Transaction } from '../types/database'
import { WALLET_PRESETS, walletUseCount } from './walletSort'

const w = (id: string, name: string, base: number): Account => ({ id, name, base_amount: base, kind: 'bank', is_default: false, sort_order: 1 }) as Account
const tx = (account_id: string, type: 'INCOME' | 'EXPENSE' = 'INCOME'): Transaction =>
  ({ type, account_id, amount: 10, payment_method: 'CASH_TRANSFER', metadata: {} }) as unknown as Transaction
const sortBy = (label: string, ws: Account[], t: Transaction[] = []) => WALLET_PRESETS.find((p) => p.label === label)!.sort(ws, t).map((x) => x.id)

describe('wallet sort presets', () => {
  const ws = [w('a', 'ข', 100), w('b', 'ก', 500), w('c', 'ค', 100)]

  it('balance: biggest first, ties keep the current order', () => {
    expect(sortBy('ยอดเงินมากก่อน', ws)).toEqual(['b', 'a', 'c'])
  })

  it('use: most rows that move the wallet first, ties keep the current order', () => {
    const t = [tx('c'), tx('c', 'EXPENSE'), tx('b')]
    expect(walletUseCount(ws[2], t)).toBe(2)
    expect(sortBy('ใช้บ่อยก่อน', ws, t)).toEqual(['c', 'b', 'a'])
    expect(sortBy('ใช้บ่อยก่อน', ws, [])).toEqual(['a', 'b', 'c'])
  })

  it('name: Thai alphabet', () => {
    expect(sortBy('ชื่อ ก–ฮ / A–Z', ws)).toEqual(['b', 'a', 'c'])
  })

  it('does not change the input', () => {
    sortBy('ยอดเงินมากก่อน', ws)
    expect(ws.map((x) => x.id)).toEqual(['a', 'b', 'c'])
  })
})
