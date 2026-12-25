import { describe, expect, it, vi } from 'vitest'
import type { Account, CustomCategory } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

const { pickedCategory, pickedPayMethod, slipCategory, slipCategoryChoices, slipMessage, slipNeedsForm, slipPayMethod, slipTitle } = await import('./slipCaption')

// Made-up slips, cards and wallets.
const day = new Date(2026, 11, 22, 14, 5)
const clean = { amount: 350, date: day, payee: 'ร้านค้า (QR พร้อมเพย์)', ref: 'demo:0001' }
const cards = [
  { id: 'k1', last_four_digits: '1234', card_name: 'บัตรเอ', card_color: '#111111' },
  { id: 'k2', last_four_digits: '5678', card_name: 'บัตรบี', card_color: '#222222' },
]
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true })
const ew = wallet({ id: 'ew', kind: 'ewallet', name: 'วอลเล็ต', color: 1 })
const pet: CustomCategory = { id: 'c1', user_id: 'u', label: 'สัตว์เลี้ยง', kind: 'out', color: 0, keywords: ['อาหารแมว'], created_at: '' }
const side: CustomCategory = { id: 'c2', user_id: 'u', label: 'งานเสริม', kind: 'in', color: 1, keywords: ['ค่าช็อป'], created_at: '' }

describe('slipTitle', () => {
  it.each([
    ['อันนี้ค่าช็อป', 'ค่าช็อป'],
    ['นี่คือค่าข้าว', 'ค่าข้าว'],
    ['นี่ค่ารถ', 'ค่ารถ'],
    ['  อันนี้   ค่าน้ำ ', 'ค่าน้ำ'],
    ['ข้าวอันนี้', 'ข้าวอันนี้'],
    ['ข้าว 50', 'ข้าว 50'],
    ['อันนี้อันนี้ค่าช็อป', 'อันนี้ค่าช็อป'],
  ])('%s → %s', (caption, title) => expect(slipTitle(caption, 'ผู้รับ')).toBe(title))

  it('falls back to the payee, then to "โอนผ่าน QR"', () => {
    expect(slipTitle('  อันนี้  ', 'ร้านค้า')).toBe('ร้านค้า')
    expect(slipTitle('', undefined)).toBe('โอนผ่าน QR')
    expect(slipTitle('', '  ')).toBe('โอนผ่าน QR')
  })
})

describe('slipMessage', () => {
  it('is the caption as typed, trimmed, or "สลิปโอนเงิน"', () => {
    expect(slipMessage('  อันนี้ค่าช็อป ')).toBe('อันนี้ค่าช็อป')
    expect(slipMessage('   ')).toBe('สลิปโอนเงิน')
  })
})

describe('slipCategory', () => {
  it('uses the built-in words, else อื่นๆ, never income', () => {
    expect(slipCategory('ค่าช็อป', [])).toEqual({ category: 'ช้อปปิ้ง', category_id: null })
    expect(slipCategory('', [])).toEqual({ category: 'อื่นๆ', category_id: null })
    expect(slipCategory('เงินเดือน', []).category).toBe('อื่นๆ')
  })

  it("prefers the user's own expense category and ignores income ones", () => {
    expect(slipCategory('อาหารแมว', [pet])).toEqual({ category: 'อื่นๆ', category_id: 'c1' })
    expect(slipCategory('ค่าช็อป', [side])).toEqual({ category: 'ช้อปปิ้ง', category_id: null })
  })
})

describe('slipNeedsForm', () => {
  const saved = [{ metadata: { slip: { ref: 'demo:9999' } } }]

  it('is false for a clean slip, with or without a known card', () => {
    expect(slipNeedsForm(clean, cards, saved)).toBe(false)
    expect(slipNeedsForm({ ...clean, payerCard: '1234' }, cards, saved)).toBe(false)
    expect(slipNeedsForm({ ...clean, ref: undefined }, cards, saved)).toBe(false)
  })

  it.each([
    ['no amount', { ...clean, amount: undefined }],
    ['amount 0', { ...clean, amount: 0 }],
    ['no date', { ...clean, date: undefined }],
    ['a card not in the app', { ...clean, payerCard: '9999' }],
    ['a bill of a card in the app', { ...clean, billCard: '1234' }],
    ['a bill of a card not in the app', { ...clean, billCard: '9999' }],
    ['a slip already saved', { ...clean, ref: 'demo:9999' }],
  ])('is true for %s', (_, slip) => expect(slipNeedsForm(slip, cards, saved)).toBe(true))
})

describe('slipPayMethod', () => {
  it('takes the card named on the slip over the card picked in the chat', () => {
    expect(slipPayMethod({ payerCard: '1234' }, cards, 'k2', null, [main])).toEqual({ to: { cardId: 'k1', walletId: null }, label: 'บัตรเอ', color: '#111111' })
  })

  it('takes the card picked in the chat over the wallet', () => {
    expect(slipPayMethod({}, cards, 'k2', 'ew', [main, ew])).toMatchObject({ to: { cardId: 'k2' }, label: 'บัตรบี' })
  })

  it('ignores a picked card that is gone', () => {
    expect(slipPayMethod({}, cards, 'gone', null, [main])).toMatchObject({ to: { cardId: null }, label: 'บัญชีหลัก' })
  })

  it("uses the chat's wallet, by name with its color, when no card", () => {
    expect(slipPayMethod({}, cards, null, 'ew', [main, ew])).toEqual({ to: { cardId: null, walletId: 'ew' }, label: 'วอลเล็ต', color: '#7C3AED' })
    expect(slipPayMethod({}, cards, null, null, [main, ew])).toMatchObject({ label: 'บัญชีหลัก' })
  })

  it('says โอน/เงินสด with a green dot when no wallet is loaded', () => {
    expect(slipPayMethod({}, cards, null, null, [])).toEqual({ to: { cardId: null, walletId: null }, label: 'โอน/เงินสด', color: '#059669' })
  })
})

describe('picking the category by hand', () => {
  it('offers money-out categories only, the user\'s own ones last', () => {
    const list = slipCategoryChoices([pet, side])
    expect(list.at(-1)).toMatchObject({ category_id: 'c1' })
    expect(list.some((c) => c.category === 'รายรับ' || c.category_id === 'c2')).toBe(false)
  })

  it('keeps the pick whatever the caption says, and goes back to the found one when it is deleted', () => {
    const pick = slipCategoryChoices([pet]).at(-1)!
    expect(pickedCategory(pick, 'ค่าข้าว', [pet])).toEqual(pick)
    expect(pickedCategory(pick, 'ค่าข้าว', [])).toEqual(slipCategory('ค่าข้าว', []))
    expect(pickedCategory(null, 'ค่าข้าว', [pet])).toEqual(slipCategory('ค่าข้าว', [pet]))
  })
})

describe('pickedPayMethod', () => {
  const hidden = wallet({ id: 'hidden', name: 'เงินสด', show_in_chat: false })

  it('takes the card or the wallet picked, also a wallet hidden from the chat', () => {
    expect(pickedPayMethod({ cardId: 'k2' }, cards, [main])).toEqual({ to: { cardId: 'k2', walletId: null }, label: 'บัตรบี', color: '#222222' })
    expect(pickedPayMethod({ walletId: 'hidden' }, cards, [main, hidden])).toMatchObject({ to: { cardId: null, walletId: 'hidden', exact: true }, label: 'เงินสด' })
  })

  it('is undefined when nothing was picked or it was deleted since', () => {
    expect(pickedPayMethod(null, cards, [main])).toBeUndefined()
    expect(pickedPayMethod({ cardId: 'gone' }, cards, [main])).toBeUndefined()
    expect(pickedPayMethod({ walletId: 'hidden' }, cards, [main, { ...hidden, archived_at: '2026-12-01' }])).toBeUndefined()
  })
})
