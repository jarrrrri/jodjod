import { describe, expect, it } from 'vitest'
import type { Data } from '../store/data'
import type { Account, CreditCard, Transaction } from '../types/database'
import { bkkDateTime, buildCsv, buildExportFiles, buildExportZip, exportFileName } from './exportCsv'

const EMPTY: Data = { accounts: [], loans: [], categories: [], cards: [], deletedCards: [], installments: [], subscriptions: [], transactions: [], goals: [], profile: null }

const card = (o: Partial<CreditCard>) => ({ id: 'c-id', user_id: 'u-id', bank_name: 'ธนาคาร', card_name: 'บัตรหนึ่ง', credit_limit: 1000, initial_balance: 0, interest_rate: 16, statement_day: 5, due_day: 25, limit_group: null, ...o }) as CreditCard
const wallet = (o: Partial<Account>) => ({ id: 'a-id', user_id: 'u-id', kind: 'bank', type: 'ออมทรัพย์', name: 'กระเป๋า', base_amount: 10, is_default: true, show_in_chat: false, ...o }) as Account
const tx = (o: Partial<Transaction>) =>
  ({ id: 'tx-id', user_id: 'u-id', tx_date: '2025-12-24T11:30:00Z', type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'ข้าว', amount: 120.5, payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, is_edited: false, metadata: {}, ...o }) as Transaction

describe('buildCsv', () => {
  it('has BOM, CRLF and quotes comma, quote, newline', () => {
    const out = buildCsv(['a', 'b'], [['ข้าว, "ร้านตัวอย่าง"', 'x\ny']])
    expect(out.startsWith('﻿')).toBe(true)
    expect(out).toBe('﻿a,b\r\n"ข้าว, ""ร้านตัวอย่าง""","x\ny"\r\n')
  })
  it('handles null, booleans, numbers and injection', () => {
    expect(buildCsv(['a'], [[null, undefined, true, false, 120.5, -3, '=1+1', '@x', '-y']])).toContain('\r\n,,ใช่,ไม่ใช่,120.5,-3,\'=1+1,\'@x,\'-y\r\n')
  })
  it('empty list gives header only', () => {
    expect(buildCsv(['a', 'b'], [])).toBe('﻿a,b\r\n')
  })
})

describe('bkkDateTime', () => {
  it('converts to Bangkok around midnight', () => {
    expect(bkkDateTime('2025-12-24T17:30:00Z')).toBe('2025-12-25 00:30')
    expect(bkkDateTime('2025-12-24T16:59:00Z')).toBe('2025-12-24 23:59')
    expect(bkkDateTime(null)).toBe('')
  })
  it('names the zip by Bangkok date', () => {
    expect(exportFileName(new Date('2025-12-31T18:00:00Z'))).toBe('jodjai-export-2026-01-01.zip')
  })
})

describe('buildExportFiles', () => {
  it('has the 9 files with the agreed headers, header-only when empty', () => {
    const files = buildExportFiles(EMPTY)
    expect(files.map((f) => f.name)).toEqual(['รายการ.csv', 'กระเป๋าเงิน.csv', 'บัตรเครดิต.csv', 'ผ่อนชำระ.csv', 'สินเชื่อ.csv', 'รายการประจำ.csv', 'เป้าหมาย.csv', 'หมวดหมู่.csv', 'โปรไฟล์.csv'])
    expect(files[0].headers).toEqual(['วันที่เวลา', 'ประเภท', 'หมวด', 'ชื่อรายการ', 'จำนวนเงิน', 'วิธีจ่าย', 'บัตร', 'กระเป๋า', 'กระเป๋าปลายทาง', 'แก้ไขแล้ว', 'ข้อความที่พิมพ์', 'ที่มา'])
    expect(files[1].headers.length).toBe(10)
    expect(files[2].headers.length).toBe(13)
    expect(files[3].headers.length).toBe(6)
    expect(files[4].headers.length).toBe(9)
    expect(files[5].headers.length).toBe(10)
    expect(files[6].headers.length).toBe(10)
    expect(files[7].headers).toEqual(['ชื่อ', 'ชนิด', 'คำที่จัดเข้าหมวด'])
    expect(files[8].headers).toEqual(['ชื่อที่แสดง', 'รายได้ต่อเดือน'])
    files.slice(0, 8).forEach((f) => expect(f.rows).toEqual([]))
    expect(files[8].rows.length).toBe(1)
  })

  it('names wallets and cards (deleted and archived too), keeps ids out, row counts match', () => {
    const d: Data = {
      ...EMPTY,
      accounts: [wallet({ id: 'a1', name: 'เงินเดือน' }), wallet({ id: 'a2', name: 'เก่า', archived_at: '2025-12-01T00:00:00Z' })],
      cards: [card({ id: 'c1', card_name: 'ใช้อยู่' })],
      deletedCards: [card({ id: 'c2', card_name: 'ลบแล้ว', deleted_at: '2025-11-30T17:30:00Z' })],
      transactions: [
        tx({ card_id: 'c2', account_id: 'a2', metadata: { message_text: 'กิน', ai: true } }),
        tx({ card_id: 'gone', card_name_snapshot: 'บัตรเก่า', account_id: 'a1', to_account_id: 'a2', type: 'TRANSFER' }),
        tx({ metadata: { subscription_id: 's' } }),
      ],
      profile: { display_name: 'สมชาย', monthly_income: 30000 } as Data['profile'],
    }
    const files = buildExportFiles(d)
    expect(files[0].rows.length).toBe(3)
    expect(files[0].rows[0].slice(0, 2)).toEqual(['2025-12-24 18:30', 'รายจ่าย'])
    expect(files[0].rows[0].slice(6, 8)).toEqual(['ลบแล้ว', 'เก่า'])
    expect(files[0].rows[0].slice(10)).toEqual(['กิน', 'AI'])
    expect(files[0].rows[1].slice(6, 9)).toEqual(['บัตรเก่า', 'เงินเดือน', 'เก่า'])
    expect(files[0].rows[2][11]).toBe('รายจ่ายประจำ')
    expect(files[1].rows[1][9]).toBe('2025-12-01 07:00')
    expect(files[2].rows.length).toBe(2)
    expect(files[2].rows[1][12]).toBe('2025-12-01 00:30')
    expect(files[8].rows[0]).toEqual(['สมชาย', 30000])
    const all = files.map((f) => buildCsv(f.headers, f.rows)).join('')
    for (const id of ['tx-id', 'u-id', 'c-id', 'a-id', 'a1', 'c2']) expect(all).not.toContain(id)
  })

  it('builds a zip with 9 entries for a user with no data', () => {
    const zip = buildExportZip(EMPTY)
    const v = new DataView(zip.buffer)
    expect(v.getUint16(zip.length - 22 + 10, true)).toBe(9)
  })
})
