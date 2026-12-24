import { describe, expect, it } from 'vitest'
import { accountDeleteBody, accountLabel, cardDeleteBody, cardLabel, deletedCardName, goneLabel, linkedCount, linkedLine } from './deletedLabel'
import { walletLabel } from './wallets'

const live = [{ id: 'c1', card_name: 'บัตรทดสอบ' }]
const gone = [{ id: 'c2', card_name: 'บัตรเก่า' }]
const row = (card_id: string | null, card_name_snapshot: string | null = null) => ({ card_id, card_name_snapshot })

describe('cardLabel (JJ-82)', () => {
  it('names a live card without a marker', () => expect(cardLabel(row('c1', 'ชื่อเดิม'), live, gone)).toBe('บัตรทดสอบ'))
  it('prefers the deleted row, then the snapshot, then the fallback', () => {
    expect(cardLabel(row('c2', 'ชื่อเดิม'), live, gone)).toBe('บัตรเก่า (ลบแล้ว)')
    expect(cardLabel(row('c9', 'ชื่อเดิม'), live, gone)).toBe('ชื่อเดิม (ลบแล้ว)')
    expect(cardLabel(row(null, 'ชื่อเดิม'), live)).toBe('ชื่อเดิม (ลบแล้ว)')
    expect(cardLabel(row(null), live)).toBe('บัตรที่ลบแล้ว')
    expect(cardLabel(row('c9', '  '), live, gone)).toBe('บัตรที่ลบแล้ว')
  })
  it('deletedCardName is undefined when nothing is left', () => {
    expect(deletedCardName(row('c2'), gone)).toBe('บัตรเก่า')
    expect(deletedCardName(row(null, ' '), gone)).toBeUndefined()
  })
})

describe('accountLabel and walletLabel', () => {
  it('marks archived ones and falls back when gone', () => {
    expect(accountLabel({ name: 'พอร์ต', archived_at: null })).toBe('พอร์ต')
    expect(accountLabel({ name: 'พอร์ต', archived_at: '2026-12-24' })).toBe('พอร์ต (ลบแล้ว)')
    expect(accountLabel(undefined)).toBe('บัญชีที่ลบแล้ว')
    expect(walletLabel({ name: 'ออม', archived_at: '2026-12-24' })).toBe('ออม (ลบแล้ว)')
    expect(walletLabel(undefined)).toBe('กระเป๋าที่ลบแล้ว')
    expect(goneLabel('', 'account')).toBe('บัญชีที่ลบแล้ว')
  })
})

describe('linkedCount / linkedLine', () => {
  const rows = [
    { card_id: 'c1', account_id: null, to_account_id: null },
    { card_id: 'c1', account_id: null, to_account_id: null },
    { card_id: null, account_id: 'a1', to_account_id: null },
    { card_id: null, account_id: 'w', to_account_id: 'a1' },
  ]
  it('counts card_id for cards, both ends for accounts', () => {
    expect(linkedCount(rows, 'card', 'c1')).toBe(2)
    expect(linkedCount(rows, 'account', 'a1')).toBe(2)
    expect(linkedCount(rows, 'card', 'none')).toBe(0)
  })
  it('states the count, or nothing with none', () => {
    expect(linkedLine(12, 'card')).toBe('มี 12 รายการผูกกับบัตรนี้ รายการจะยังอยู่')
    expect(linkedLine(12, 'account')).toBe('มี 12 รายการผูกกับบัญชีนี้ รายการจะยังอยู่')
    expect(linkedLine(0, 'card')).toBe('')
  })
})

describe('delete confirm bodies', () => {
  it('card: 12 linked shows the count line, the plans and the debt sentences', () => {
    const b = cardDeleteBody(12)
    expect(b).toContain('มี 12 รายการผูกกับบัตรนี้ รายการจะยังอยู่')
    expect(b).toContain('รายการผ่อนและรายจ่ายประจำ')
    expect(b).toContain('ยอดค้างของบัตรนี้จะไม่นับในหนี้บัตรอีก')
  })
  it('card: 0 linked has no count line', () => {
    expect(cardDeleteBody(0)).not.toContain('รายการผูกกับ')
    expect(cardDeleteBody(0).startsWith('รายการผ่อน')).toBe(true)
  })
  it('account: 12 shows the line, 0 none', () => {
    expect(accountDeleteBody(12)).toContain('มี 12 รายการผูกกับบัญชีนี้ รายการจะยังอยู่')
    expect(accountDeleteBody(0)).not.toContain('รายการผูกกับ')
  })
})
