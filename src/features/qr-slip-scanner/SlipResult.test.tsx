import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { SlipResult } from './SlipResult'

// Made-up slip.
const props = {
  amount: 350,
  date: new Date(2026, 11, 22, 14, 5),
  payee: 'ร้านค้า (QR พร้อมเพย์)',
  caption: 'อันนี้ค่าช็อป',
  onCaption: () => {},
  category: { label: 'ช้อปปิ้ง', fg: '#BE185D', bg: '#FCE7F3' },
  pay: { label: 'บัญชีหลัก', color: '#2563EB' },
  categoryPicked: false,
  categories: [{ id: 'ช้อปปิ้ง', label: 'ช้อปปิ้ง', active: true, onPick: () => {} }, { id: 'c1', label: 'สัตว์เลี้ยง', active: false, onPick: () => {} }],
  onNewCategory: () => {},
  payChoices: [{ id: 'main', label: 'บัญชีหลัก', active: true, onPick: () => {} }, { id: 'k1', label: 'บัตรเอ', active: false, onPick: () => {} }],
  onSave: () => {},
}
const html = renderToStaticMarkup(<SlipResult {...props} />)

describe('SlipResult', () => {
  it('labels the caption input and keeps autofill off', () => {
    expect(html).toMatch(/<label[^>]*for="slip-caption"[^>]*>คำอธิบายรายการ<\/label>/)
    const input = html.match(/<input[^>]*>/)![0]
    expect(input).toContain('id="slip-caption"')
    expect(input).toContain('placeholder="เช่น อันนี้ค่าช็อป"')
    expect(input).toMatch(/autocomplete="off"/i)
    expect(input).toContain('value="อันนี้ค่าช็อป"')
  })

  it('saves with a full-width submit button inside the form', () => {
    expect(html).toMatch(/^<form/)
    const button = html.match(/<button([^>]*type="submit"[^>]*)>([^<]*)<\/button>/)!
    expect(button[1]).toContain('type="submit"')
    expect(button[1]).toMatch(/\bw-full\b/)
    expect(button[1]).toContain('bg-emerald-700')
    expect(button[2]).toBe('บันทึกสลิปเข้าแชท')
  })

  it('shows what was read: amount, date, time and payee', () => {
    for (const text of ['โอนเงินสำเร็จ', 'อ่านสลิปสำเร็จ', '฿350', '22 ธ.ค. 69', '14:05', 'ผู้รับ', 'ร้านค้า (QR พร้อมเพย์)']) expect(html).toContain(text)
  })

  it('hides the payee row when the payee was not read', () => {
    const noPayee = renderToStaticMarkup(<SlipResult {...props} payee={undefined} />)
    expect(noPayee).not.toContain('ผู้รับ')
    expect(noPayee).toContain('เวลา')
  })

  it('shows the category and the payment as closed rows that open the choices', () => {
    expect(html).toContain('หมวดที่ตรวจพบ')
    expect(html).toContain('color:#BE185D;background:#FCE7F3')
    expect(html).toContain('>ช้อปปิ้ง<')
    expect(html).toContain('จ่ายด้วย')
    expect(html).toContain('background:#2563EB')
    expect(html).toContain('>บัญชีหลัก<')
    expect(html.match(/<button type="button" aria-expanded="false"/g)).toHaveLength(2)
    expect(html).not.toContain('สัตว์เลี้ยง')
    expect(html).not.toContain('บัตรเอ')
  })

  it('no longer says "found" once the category was picked by hand', () => {
    const picked = renderToStaticMarkup(<SlipResult {...props} categoryPicked />)
    expect(picked).toContain('>หมวด<')
    expect(picked).not.toContain('หมวดที่ตรวจพบ')
  })
})
