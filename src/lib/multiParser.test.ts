import { describe, expect, it } from 'vitest'
import { detectCategory, parseMessage } from './multiParser'

const brief = (text: string) => parseMessage(text).map((i) => [i.title, i.amount, i.category])

describe('parseMessage', () => {
  it('splits by comma and newline', () => {
    const want = [['ข้าว', 40, 'อาหาร'], ['กาแฟ', 65, 'อาหาร']]
    expect(brief('ข้าว 40, กาแฟ 65')).toEqual(want)
    expect(brief('ข้าว 40,กาแฟ 65')).toEqual(want)
    expect(brief('ข้าว 40\nกาแฟ 65')).toEqual(want)
  })
  it('keeps thousands separators together', () => {
    expect(brief('ค่าห้อง 5,000, ค่าไฟ 1,250.50 บาท')).toEqual([['ค่าห้อง', 5000, 'บิล'], ['ค่าไฟ', 1250.5, 'บิล']])
  })
  it('handles connectors, number-first order, Thai digits and units', () => {
    expect(brief('แท็กซี่ 120 กับลาเต้ 75')).toEqual([['แท็กซี่', 120, 'เดินทาง'], ['ลาเต้', 75, 'อาหาร']])
    expect(brief('50 ข้าวมันไก่')).toEqual([['ข้าวมันไก่', 50, 'อาหาร']])
    expect(brief('50 ข้าว, 60 กาแฟ')).toEqual([['ข้าว', 50, 'อาหาร'], ['กาแฟ', 60, 'อาหาร']])
    expect(brief('ข้าว ๔๐')).toEqual([['ข้าว', 40, 'อาหาร']])
    expect(brief('ข้าว 2 จาน 100')).toEqual([['ข้าว 2 จาน', 100, 'อาหาร']])
    expect(brief('กาแฟ 40, กับข้าว 200')).toEqual([['กาแฟ', 40, 'อาหาร'], ['กับข้าว', 200, 'อาหาร']])
  })
  it('recognises income and messages without an amount', () => {
    expect(brief('เงินเดือน 35000')).toEqual([['เงินเดือน', 35000, 'รายรับ']])
    expect(parseMessage('สวัสดี')).toEqual([])
  })
  it('reads "+500" as income, but not a plus that joins items or ends a name', () => {
    expect(brief('ข้าว +500')).toEqual([['ข้าว', 500, 'รายรับ']])
    expect(brief('+500 ค่าขนม')).toEqual([['ค่าขนม', 500, 'รายรับ']])
    expect(brief('ข้าว 40, เพื่อนคืน + 200')).toEqual([['ข้าว', 40, 'อาหาร'], ['เพื่อนคืน', 200, 'รายรับ']])
    expect(brief('ข้าว 40 + กาแฟ 65')).toEqual([['ข้าว', 40, 'อาหาร'], ['กาแฟ', 65, 'อาหาร']])
    expect(brief('ข้าว 40+65').map((i) => i[2])).not.toContain('รายรับ')
    expect(brief('iCloud+ 99')).toEqual([['iCloud+', 99, 'บิล']])
  })
})

describe('detectCategory', () => {
  it('prefers the most specific word', () => {
    expect(detectCategory('น้ำมันรถ')).toBe('เดินทาง')
    expect(detectCategory('ค่าน้ำ')).toBe('บิล')
    expect(detectCategory('น้ำเปล่า')).toBe('อาหาร')
    expect(detectCategory('Shopee')).toBe('ช้อปปิ้ง')
    expect(detectCategory('ทำบุญ')).toBe('อื่นๆ')
  })
})
