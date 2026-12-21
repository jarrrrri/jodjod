import { describe, expect, it } from 'vitest'
import { parseSlipQr, parseSlipText } from './parseSlip'

const now = new Date(2026, 11, 20, 23, 0)
const read = (text: string) => parseSlipText(text, now)

// Layouts and misreadings from real OCR output, with made-up names and numbers.
describe('parseSlipText', () => {
  it('reads a K PLUS slip', () => {
    expect(
      read(`ชําระเงินสําเร็จ    I<+\n20 ธ.ค. 69 11:33 น.\n© น.ส. สมหญิง ใ\nธ.กสิกรไทย\nง   XXX-X-X1234-x\nEY โรงหนังตัวอย่าง 1001\nบมจ. ตัวอย่าง\n202612200000000\nจํานวน:\n25.00 vm [car\nค่าธรรมเนียม:   ปรณาชั\n0.00 บาท   ha`),
    ).toEqual({ amount: 25, date: new Date(2026, 11, 20, 11, 33), payee: 'โรงหนังตัวอย่าง 1001' })
  })

  it('reads a MAKE slip with noise between the label and the amount', () => {
    expect(
      read(`PAYMENT COMPLETED จค ดแอ\n08 Dec 2026 18:34   Bonk\n69 SOMYING C\nXXX-X-X1234-X\nร้านตัวอย่าง ใจดี\n(สาขาหนึ่ง)\nXXX-X-XXXXXX5678-x\nAmount   .\nเศรไข 7\n1,110.00 Baht   i  EW  oe\nFee\n0.00 Baht`),
    ).toEqual({ amount: 1110, date: new Date(2026, 11, 8, 18, 34), payee: 'ร้านตัวอย่าง ใจดี' })
  })

  it('reads an SCB slip', () => {
    expect(
      read(`@ โอนเงินสําเร็จ\n20 ธ.ค, 2569 - 22:28\nรหัสอ้างอิง: 202600000AbCdEfGh\nจาก    @ ua. สมหญิง ใ.\n%%%-%%%123-4\nไปยัง      ปมิ น.ส. สมหญิง ใจดี\n%%%-%%%-5678\nจํานวนเงิน      1.00\nผู้รับเงินสามารถสแกน`),
    ).toEqual({ amount: 1, date: new Date(2026, 11, 20, 22, 28), payee: 'น.ส. สมหญิง ใจดี' })
  })

  it('reads a ttb bill paid with a credit card', () => {
    expect(
      read(`ย   [    [4\nจ่ายบิลสําเร็จ\n20 ธ.ค. 69, 09:24 น.\n534.20\nค่าธรรมเนียม 0.00\nย ๒ S. JAIDEE\n4111-11 XX-XXXX-1234\ntth\n เอไอเอส ธายเดือน/เอไอเอส ไฟเบอร์\n~~ AIS\n(2218)\nรายละเอียด\nเบอร์มือถือ/อินเทอร์เน็ต           081-234-5678\nธหัสอ้างอิง: 261220092454000000`),
    ).toEqual({ amount: 534.2, date: new Date(2026, 11, 20, 9, 24), payee: 'เอไอเอส ธายเดือน/เอไอเอส ไฟเบอร์', payerCard: '1234' })
  })

  it('reads a ttb card bill paid from a bank account', () => {
    expect(
      read(`จ่ายบิลสําเร็จ\n205.A.69, 09:18 น.\n51.93\nค่าธรรมเนียม 0.00\nLb  น.ส. สมหญิง ใจดี\n%%%-%-%%123-4\ntth\nPeis   บัตรเครดิต ตัวอย่าง\n(0013)\n4184-48%%-%%%%-5678\nธหัสอ้างอิง: 261220091813000000`),
    ).toMatchObject({ amount: 51.93, date: new Date(2026, 11, 20, 9, 18), payerCard: undefined, billCard: '5678' })
    // The paid card can also be under "หมายเลขบัตร" in the details.
    expect(
      read(`จ่ายบิลสําเร็จ\n20 ธ.ค. 69, 09:27 น.\nค่าธรรมเนียม 0.00\nLb u.d. สมหญิง ใจดี\nXXX-X-XX123-4\ntth\nบัตรเครดิต nnd\nป b (0699)\nรายละเอียด\nหมายเลขบัตร           4111-11 XX-XXXX-1234\nธหัสอ้างอิง: 261220092722000000`),
    ).toEqual({ amount: undefined, date: new Date(2026, 11, 20, 9, 27), payee: 'บัตรเครดิต nnd', payerCard: undefined, billCard: '1234' })
  })

  it('accepts a misread ธ.ค. and tells similar months apart', () => {
    expect(read('20 5.A. 69 11:33').date).toEqual(new Date(2026, 11, 20, 11, 33))
    expect(read('20 5.0. 2569 - 22:28').date).toEqual(new Date(2026, 11, 20, 22, 28))
    expect(read('5 มี.ค. 69 09:05').date).toEqual(new Date(2026, 2, 5, 9, 5))
    expect(read('5 ม.ค. 69 09:05').date).toEqual(new Date(2026, 0, 5, 9, 5))
  })

  it('leaves out what it cannot trust', () => {
    expect(read('31 ก.พ. 69 10:00').date).toBeUndefined()
    expect(read('20 ธ.ค. 2589 10:00').date).toBeUndefined()
    expect(read('จำนวน: ?? ค่าธรรมเนียม: 0.00 บาท').amount).toBeUndefined()
    expect(read('แมวนอนหลับ')).toEqual({ amount: undefined, date: undefined, payee: undefined })
  })
})

describe('parseSlipQr', () => {
  it('reads the bank and reference', () => {
    expect(parseSlipQr('0041000600000101030040220016000000000BQR000005102TH91040000')).toBe('004:016000000000BQR00000')
  })
  it('ignores other QR codes', () => {
    expect(parseSlipQr('https://example.com')).toBeUndefined()
    expect(parseSlipQr('00020101021129370016A000000677010111')).toBeUndefined()
    expect(parseSlipQr('')).toBeUndefined()
  })
})
