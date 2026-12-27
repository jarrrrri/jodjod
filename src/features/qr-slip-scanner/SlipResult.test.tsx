import { renderToStaticMarkup } from 'react-dom/server'
import type { Slip } from './readSlip'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

const { SlipPicks } = await import('./SlipPicks')
const { SlipResult } = await import('./SlipResult')
const { PayRemark } = await import('./PayRemark')

// Made-up slip.
const data = {
  custom: [{ id: 'c1', user_id: 'u', label: 'สัตว์เลี้ยง', kind: 'out' as const, color: 0, keywords: [], created_at: '' }],
  cards: [],
  accounts: [{ id: 'main', user_id: 'u', kind: 'bank' as const, type: 'บัญชีธนาคาร', name: 'บัญชีหลัก', institution: null, base_amount: 0, value_updated_at: null, sort_order: 0, color: 0, show_in_chat: true, is_default: true, created_at: '' }],
  payWith: null,
  chatWalletId: null,
}
const rows = (picked = {}) => <SlipPicks slip={{ amount: 350, date: new Date(2026, 11, 22, 14, 5) } as Slip} title="ค่าช็อป" picked={picked} data={data} onPick={() => {}} />
const props = {
  amount: 350,
  date: new Date(2026, 11, 22, 14, 5),
  payee: 'ร้านค้า (QR พร้อมเพย์)',
  caption: 'อันนี้ค่าช็อป',
  onCaption: () => {},
  picks: rows(),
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
    expect(html).toContain('>ช้อปปิ้ง<')
    expect(html).toContain('จ่ายด้วย')
    expect(html).toContain('>บัญชีหลัก<')
    expect(html.match(/<button type="button" aria-expanded="false"/g)).toHaveLength(2)
    expect(html).not.toContain('สัตว์เลี้ยง')
  })

  it('no longer says "found" once the category was picked by hand', () => {
    const picked = renderToStaticMarkup(rows({ category: { category: 'อาหาร', category_id: null } }))
    expect(picked).toContain('>หมวด<')
    expect(picked).not.toContain('หมวดที่ตรวจพบ')
  })
})

describe('SlipResult remark (JJ-165)', () => {
  const out = (card: boolean) => renderToStaticMarkup(<SlipResult {...props} remark={<PayRemark card={card} />} />)
  it('shows the account note once, between the picks and the save button', () => {
    const o = out(false)
    expect(o.match(/เช็กอีกครั้งว่าจ่ายจากบัญชีนี้ใช่ไหม แตะเพื่อเปลี่ยนได้/g)).toHaveLength(1)
    expect(o.indexOf('จ่ายด้วย')).toBeLessThan(o.indexOf('เช็กอีกครั้ง'))
    expect(o.indexOf('เช็กอีกครั้ง')).toBeLessThan(o.indexOf('บันทึกสลิปเข้าแชท'))
  })
  it('says "บัตรนี้" for a card', () => {
    expect(out(true)).toContain('จ่ายจากบัตรนี้ใช่ไหม')
  })
  it('has no note without a remark', () => {
    expect(html).not.toContain('เช็กอีกครั้ง')
  })
})
