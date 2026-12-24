import { describe, expect, it } from 'vitest'
import { accountDeleteBody, accountLabel, cardEffects, cardLabel, deletedCardName, goneLabel, linkedCount, linkedLine, linkedRows } from './deletedLabel'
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
  it('card effects: all lines with linked rows, plans and debt', () => {
    const l = cardEffects({ linked: 12, installments: 2, subscriptions: 1, owed: 1500 }, (n) => `฿${n}`)
    expect(l.map((e) => e.stays)).toEqual([true, false, false])
    expect(l[0].text).toContain('12 รายการยังอยู่')
    expect(l[1].text).toBe('รายการผ่อน 2 รายการ และ รายจ่ายประจำ 1 รายการของบัตรนี้จะถูกลบด้วย')
    expect(l[2].text).toBe('ยอดค้าง ฿1500 ของบัตรนี้จะไม่นับในหนี้บัตรอีก')
  })
  it('card effects: lines with nothing to say are hidden', () => {
    expect(cardEffects({ linked: 0, installments: 0, subscriptions: 0, owed: 0 }, String)).toEqual([])
    const l = cardEffects({ linked: 0, installments: 0, subscriptions: 3, owed: 0 }, String)
    expect(l).toHaveLength(1)
    expect(l[0].text).toBe('รายจ่ายประจำ 3 รายการของบัตรนี้จะถูกลบด้วย')
  })
  it('linkedRows: only this card, income included, newest first', () => {
    const rows = [
      { card_id: 'c1', account_id: null, to_account_id: null, tx_date: '2026-01-01T00:00:00Z' },
      { card_id: 'c2', account_id: null, to_account_id: null, tx_date: '2026-03-01T00:00:00Z' },
      { card_id: 'c1', account_id: null, to_account_id: null, tx_date: '2026-02-01T00:00:00Z' },
    ]
    expect(linkedRows(rows, 'c1').map((t) => t.tx_date)).toEqual(['2026-02-01T00:00:00Z', '2026-01-01T00:00:00Z'])
    expect(linkedRows(rows, 'c1')).toHaveLength(linkedCount(rows, 'card', 'c1'))
  })
  it('account: 12 shows the line, 0 none', () => {
    expect(accountDeleteBody(12)).toContain('มี 12 รายการผูกกับบัญชีนี้ รายการจะยังอยู่')
    expect(accountDeleteBody(0)).not.toContain('รายการผูกกับ')
  })
})
