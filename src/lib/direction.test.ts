import { describe, expect, it } from 'vitest'
import type { Transaction } from '../types/database'
import { switchDirection } from './direction'

const tx = (over: Partial<Transaction>): Transaction => ({
  id: 't', user_id: 'u', tx_date: '2026-12-20T10:00:00Z', type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'เงินค่าข้าว', amount: 1500,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, is_edited: false, metadata: { message_id: 'm' }, created_at: '', ...over,
})
const flip = (t: Transaction, income: boolean, cards = [{ id: 'ktc' }]) => {
  const [change] = switchDirection([t], income, cards)
  return { ...t, ...change.patch }
}

describe('switchDirection', () => {
  it('turns an expense into income, off the card', () => {
    const t = flip(tx({ payment_method: 'CREDIT_CARD', card_id: 'ktc', card_name_snapshot: 'KTC' }), true)
    expect(t).toMatchObject({ type: 'INCOME', category: 'รายรับ', payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, is_edited: true })
  })
  it('brings back the category and card when switched back', () => {
    const before = tx({ category: 'ช้อปปิ้ง', payment_method: 'CREDIT_CARD', card_id: 'ktc', card_name_snapshot: 'KTC' })
    expect(flip(flip(before, true), false)).toEqual({ ...before, is_edited: true })
  })
  it('keeps only the name of a card deleted in between', () => {
    const t = flip(flip(tx({ payment_method: 'CREDIT_CARD', card_id: 'ktc', card_name_snapshot: 'KTC' }), true), false, [])
    expect(t).toMatchObject({ payment_method: 'CREDIT_CARD', card_id: null, card_name_snapshot: 'KTC' })
  })
  it('guesses an expense category for items that were logged as income', () => {
    const income = { type: 'INCOME', category: 'รายรับ' } as const
    expect(flip(tx({ ...income, item_title: 'ได้ค่าข้าว' }), false).category).toBe('อาหาร')
    expect(flip(tx({ ...income, item_title: 'เงินเดือน' }), false)).toMatchObject({ type: 'EXPENSE', category: 'อื่นๆ', card_id: null })
  })
  it('changes only the items that need it', () => {
    const items = [tx({ id: 'a' }), tx({ id: 'b', type: 'INCOME', category: 'รายรับ' }), tx({ id: 'c', type: 'CARD_BILL_PAYMENT' })]
    expect(switchDirection(items, true, []).map((c) => c.before.id)).toEqual(['a'])
    expect(switchDirection(items, false, []).map((c) => c.before.id)).toEqual(['b'])
  })
})
