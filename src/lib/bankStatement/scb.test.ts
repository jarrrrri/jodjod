import { describe, expect, it } from 'vitest'
import { parseBankLines } from './parse'

// A made-up SCB savings statement in the shape pdf.js gives for real ones: names, numbers and amounts are fake.
const HEAD = [
  'ธนาคารไทยพาณิชย์ จำกัด (มหาชน)',
  'THE SIAM COMMERCIAL BANK PUBLIC COMPANY LIMITED',
  'ใบแจ้งรายการบัญชีออมทรัพย์',
  'ชื่อ - สกุล | นาย ทดสอบ ตัวอย่าง',
  'STATEMENT OF SAVING ACCOUNT',
  'เลขที่บัญชี | 123-456789-0',
  'วันที่ | 01/12/2026 - 15/12/2026',
  'Date | Time | Code | Channel | Debit/Credit | Balance/Baht | Description',
  'ยอดเงินคงเหลือยกมา (BALANCE BROUGHT FORWARD) | 2,500.00',
]
const ROWS = [
  '05/12/26 09:15 | X2 | ENET | 300.00 | 2,200.00 PromptPay x1111 นาย ทดสอบ ตัวอย่าง',
  '06/12/26 12:00 | X1 | ENET | 1,000.00 | 3,200.00 รับโอนจาก KBANK x2222 นาย ทดสอบ ตัวอย่าง',
  '08/12/26 18:30 | X2 | ENET | 450.50 | 2,749.50 จ่ายบิล ร้านตัวอย่าง',
]
const TOTALS = ['TOTAL AMOUNTS (Debit) | 750.50', 'TOTAL AMOUNTS (Credit) | 1,000.00', 'TOTAL ITEMS | 2 | 1']
const FOOT = ['เอกสารฉบับนี้ออกโดยระบบอัตโนมัติ จึงไม่ต้องมีการลงลายมือชื่อ วันที่ 16/12/2026 เวลา 08:00:00 น. | หน้า 1 / 1']
const SCB = [...HEAD, ...ROWS, ...TOTALS, ...FOOT]

describe('SCB savings', () => {
  it('reads the header, every row and checks the balance', () => {
    const s = parseBankLines(SCB)
    expect(s).toMatchObject({
      bank: 'scb',
      accountLast4: '7890',
      holderName: 'นาย ทดสอบ ตัวอย่าง',
      periodFrom: '2026-12-01',
      periodTo: '2026-12-15',
      openingBalance: 2500,
      closingBalance: 2749.5,
      balanceChecks: true,
    })
    expect(s.lines).toEqual([
      { date: '2026-12-05', time: '09:15', description: 'PromptPay x1111 นาย ทดสอบ ตัวอย่าง', amount: -300, balance: 2200, kind: 'out', key: '2026-12-05|09:15|-30000|220000' },
      { date: '2026-12-06', time: '12:00', description: 'รับโอนจาก KBANK x2222 นาย ทดสอบ ตัวอย่าง', amount: 1000, balance: 3200, kind: 'in', key: '2026-12-06|12:00|100000|320000' },
      { date: '2026-12-08', time: '18:30', description: 'จ่ายบิล ร้านตัวอย่าง', amount: -450.5, balance: 2749.5, kind: 'out', key: '2026-12-08|18:30|-45050|274950' },
    ])
  })

  it('a changed amount breaks the balance chain', () => {
    const lines = SCB.map((l) => l.replace('| 300.00 |', '| 301.00 |'))
    expect(parseBankLines(lines).balanceChecks).toBe(false)
  })

  it('a changed printed total or item count fails the check', () => {
    expect(parseBankLines(SCB.map((l) => l.replace('(Debit) | 750.50', '(Debit) | 750.00'))).balanceChecks).toBe(false)
    expect(parseBankLines(SCB.map((l) => l.replace('(Credit) | 1,000.00', '(Credit) | 999.00'))).balanceChecks).toBe(false)
    expect(parseBankLines(SCB.map((l) => l.replace('TOTAL ITEMS | 2 | 1', 'TOTAL ITEMS | 3 | 1'))).balanceChecks).toBe(false)
    expect(parseBankLines(SCB.filter((l) => !l.startsWith('TOTAL'))).balanceChecks).toBe(false)
  })

  it('a code that says the other direction fails the check', () => {
    const lines = SCB.map((l) => l.replace('09:15 | X2', '09:15 | X1'))
    const s = parseBankLines(lines)
    expect(s.lines[0].amount).toBe(-300)
    expect(s.balanceChecks).toBe(false)
  })

  it('an empty month closes on the opening balance', () => {
    const s = parseBankLines([...HEAD, 'TOTAL AMOUNTS (Debit) | 0.00', 'TOTAL AMOUNTS (Credit) | 0.00', 'TOTAL ITEMS | 0 | 0', ...FOOT])
    expect(s).toMatchObject({ openingBalance: 2500, closingBalance: 2500, lines: [], balanceChecks: true })
  })

  it('a second page repeating the header does not change the opening balance', () => {
    const s = parseBankLines([...HEAD, ROWS[0], FOOT[0].replace('1 / 1', '1 / 2'), ...HEAD.slice(0, -1), 'ยอดเงินคงเหลือยกมา (BALANCE BROUGHT FORWARD) | 2,200.00', ...ROWS.slice(1), ...TOTALS])
    expect(s.openingBalance).toBe(2500)
    expect(s.lines).toHaveLength(3)
    expect(s.balanceChecks).toBe(true)
  })

  it('marks deposit interest', () => {
    const lines = [...HEAD, '31/12/26 23:59 | IN | AUTO | 1.25 | 2,501.25 ดอกเบี้ยเงินฝาก', 'TOTAL AMOUNTS (Debit) | 0.00', 'TOTAL AMOUNTS (Credit) | 1.25', 'TOTAL ITEMS | 0 | 1']
    const s = parseBankLines(lines)
    expect(s.lines[0]).toMatchObject({ amount: 1.25, kind: 'interest' })
    expect(s.balanceChecks).toBe(true)
  })
})
