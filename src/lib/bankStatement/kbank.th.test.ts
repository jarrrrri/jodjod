import { describe, expect, it } from 'vitest'
import { parseBankLines } from './parse'
import { KBANK_EN_HEAD, KBANK_EN_ROWS, KBANK_EN_FOOT } from './kbank.fixtures'

const KBANK_TH = [
  'หน้าที่ (PAGE/OF) 1/1',
  'Ref. No. DD.000 : N00000000000000000000I/0000',
  'ชื่อบัญชี นาย ทดสอบ ตัวอย่าง | เลขที่อ้างอิง | 00000000000000000000',
  '1 ถนนตัวอย่าง กรุงเทพ 10000 | เลขที่บัญชีเงินฝาก 123-4-56789-0',
  'รอบระหว่างวันที่ | 01/12/2026 - 15/12/2026',
  'Owner Branch | Sample Branch',
  'ยอดยกไป | 1,416.35',
  'รวมถอนเงิน 3 รายการ | 585.00',
  'รวมฝากเงิน 2 รายการ | 501.35',
  'Date | Descriptions | Withdrawal / Deposit | Channel | Details',
  '01-12-26 | ยอดยกมา | 1,500.00',
  '03-12-26 | 10:20 โอนเงิน | 85.00 | 1,415.00 K PLUS | โอนไป พร้อมเพย์ X3333 นาย ทดสอบ ตัวอย',
  '+',
  '05-12-26 | 14:05 รับโอนเงิน | 500.25 | 1,915.25 Internet/Mobile SCB | From SCB X4444 MR. SAMPLE TEST+',
  '07-12-26 | 08:00 หักบัญชี | 200.00 | 1,715.25 Online Direct Debit | To X6666 SAMPLE WALLET CO.,LTD. F+ Ref',
  'X7777 SAMPLE WALLET CO., LTD (ODD)',
  '09-12-26 | 19:45 ชำระเงิน | 300.00 | 1,415.25 EDC/K SHOP/MYQR | Paid for Ref X5555 SAMPLE SHOP',
  'BRANCH+',
  '12-12-26 | 06:00 รับดอกเบี้ยเงินฝาก | 1.10 | 1,416.35 Automatic Transfer | Ref Code TEST0001',
  'KBPDF-FM000-CA_SA-V.0-00-00',
  'สอบถามข้อมูลเพิ่มเติม บุคคลธรรมดา K-Contact Center 00-0000000',
  'ออกโดย K PLUS',
]

describe('KBank Thai statement parsing', () => {
  const thResult = parseBankLines(KBANK_TH)
  const enResult = parseBankLines([...KBANK_EN_HEAD, ...KBANK_EN_ROWS, ...KBANK_EN_FOOT])

  it('parses basic metadata correctly', () => {
    expect(thResult.bank).toBe('kbank')
    expect(thResult.accountLast4).toBe('7890')
    expect(thResult.holderName).toBe('นาย ทดสอบ ตัวอย่าง')
    expect(thResult.openingBalance).toBe(1500)
    expect(thResult.closingBalance).toBe(1416.35)
    expect(thResult.balanceChecks).toBe(true)
    expect(thResult.lines).toHaveLength(5)
    expect(thResult.lines[thResult.lines.length - 1].kind).toBe('interest')
  })

  it('matches EN parsed data for keys, amounts, balances, dates, times, kinds', () => {
    const pick = (r: typeof thResult) => r.lines.map(({ key, date, time, amount, balance, kind }) => ({ key, date, time, amount, balance, kind }))
    expect(pick(thResult)).toEqual(pick(enResult))
  })

  it('first line description is correct without trailing plus', () => {
    const first = thResult.lines[0]
    expect(first.description).toBe('โอนเงิน · K PLUS · โอนไป พร้อมเพย์ X3333 นาย ทดสอบ ตัวอย')
  })

  it('does not contain unwanted footer text in any description', () => {
    for (const line of thResult.lines) {
      expect(line.description).not.toMatch(/KBPDF|สอบถามข้อมูล|ออกโดย/)
    }
  })
})
