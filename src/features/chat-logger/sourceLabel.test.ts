import { describe, expect, it } from 'vitest'
import type { Transaction } from '../../types/database'
import { sourceLabel } from './sourceLabel'

type Row = Pick<Transaction, 'type' | 'metadata'>
const row = (metadata: Transaction['metadata'], type: Transaction['type'] = 'EXPENSE'): Row => ({ type, metadata })

describe('sourceLabel', () => {
  it('says "จากสลิป" for a slip, with or without a message id', () => {
    expect(sourceLabel(row({ message_id: 'm1', slip: { ref: 'demo:1' } }))).toBe('จากสลิป')
    expect(sourceLabel(row({ slip: { ref: 'demo:1' } }))).toBe('จากสลิป')
  })

  it('says "จากสลิป" even when the slip has no ref, and when ai or voice is also set', () => {
    expect(sourceLabel(row({ message_id: 'm1', slip: {}, ai: true }))).toBe('จากสลิป')
    expect(sourceLabel(row({ message_id: 'm1', slip: { ref: 'demo:1' }, voice: true }))).toBe('จากสลิป')
  })

  it('names the words the app knows for a plain chat message', () => {
    expect(sourceLabel(row({ message_id: 'm1' }))).toBe('จัดหมวดจากคำที่ระบบรู้จัก')
  })

  it('names AI and voice', () => {
    expect(sourceLabel(row({ message_id: 'm1', ai: true }))).toBe('AI จัดหมวดให้')
    expect(sourceLabel(row({ message_id: 'm1', voice: true }))).toBe('จากเสียงพูด · AI จัดหมวด')
    expect(sourceLabel(row({ message_id: 'm1', ai: true, voice: true }))).toBe('จากเสียงพูด · AI จัดหมวด')
  })

  it('puts a recurring item before a slip', () => {
    expect(sourceLabel(row({ subscription_id: 's1', slip: { ref: 'demo:1' }, message_id: 'm1' }))).toBe('บันทึกอัตโนมัติจากรายการประจำ')
  })

  it('names a card bill payment, whatever else the row holds', () => {
    expect(sourceLabel(row({}, 'CARD_BILL_PAYMENT'))).toBe('จากการชำระบิล')
    expect(sourceLabel(row({ message_id: 'm1', slip: { ref: 'demo:1' } }, 'CARD_BILL_PAYMENT'))).toBe('จากการชำระบิล')
  })

  it('says "เพิ่มเอง" when nothing says where the row came from', () => {
    expect(sourceLabel(row({}))).toBe('เพิ่มเอง')
    expect(sourceLabel(row({}, 'INCOME'))).toBe('เพิ่มเอง')
  })
})
