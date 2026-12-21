import { INCOME_CATEGORY, type Category, type CustomCategory, type Transaction } from '../types/database'

export interface CategoryStyle {
  label: string
  fg: string
  bg: string
  pie: string
}

export const CATEGORY_STYLE: Record<Category, CategoryStyle> = {
  อาหาร: { label: 'อาหาร', fg: '#B45309', bg: '#FEF3C7', pie: '#F59E0B' },
  เดินทาง: { label: 'เดินทาง', fg: '#0369A1', bg: '#E0F2FE', pie: '#0284C7' },
  ช้อปปิ้ง: { label: 'ช้อปปิ้ง', fg: '#BE185D', bg: '#FCE7F3', pie: '#DB2777' },
  บิล: { label: 'บิล/ค่าบริการ', fg: '#4338CA', bg: '#E0E7FF', pie: '#4338CA' },
  อื่นๆ: { label: 'อื่นๆ', fg: '#475569', bg: '#F1F5F9', pie: '#94A3B8' },
  รายรับ: { label: 'รายรับ', fg: '#047857', bg: '#ECFDF5', pie: '#10B981' },
  ชำระบัตรเครดิต: { label: 'ชำระบัตรเครดิต', fg: '#4338CA', bg: '#EEF2FF', pie: '#6366F1' },
  'ออม/ลงทุน': { label: 'ออม/ลงทุน', fg: '#0F766E', bg: '#CCFBF1', pie: '#14B8A6' },
  ผ่อนสินเชื่อ: { label: 'ผ่อนสินเชื่อ', fg: '#C2410C', bg: '#FFEDD5', pie: '#F97316' },
}

/** Colors for the user's own categories; `color` is an index into this list. */
export const PALETTE = [
  { name: 'เขียวน้ำทะเล', fg: '#0F766E', bg: '#CCFBF1', pie: '#14B8A6' },
  { name: 'ม่วง', fg: '#6D28D9', bg: '#EDE9FE', pie: '#8B5CF6' },
  { name: 'ส้ม', fg: '#C2410C', bg: '#FFEDD5', pie: '#F97316' },
  { name: 'แดงกุหลาบ', fg: '#BE123C', bg: '#FFE4E6', pie: '#F43F5E' },
  { name: 'เขียวมะนาว', fg: '#4D7C0F', bg: '#ECFCCB', pie: '#84CC16' },
  { name: 'ฟ้า', fg: '#0E7490', bg: '#CFFAFE', pie: '#06B6D4' },
  { name: 'น้ำตาล', fg: '#92400E', bg: '#FEF3C7', pie: '#B45309' },
  { name: 'เขียว', fg: '#047857', bg: '#D1FAE5', pie: '#10B981' },
]

/** A built-in category, or one of the user's own when `category_id` is set. */
export type CategoryRef = Pick<Transaction, 'category' | 'category_id'>

/** `category` is what the item falls back to if the user's category is deleted. */
export const customRef = (c: Pick<CustomCategory, 'id' | 'kind'>): CategoryRef => ({
  category: c.kind === 'in' ? INCOME_CATEGORY : 'อื่นๆ',
  category_id: c.id,
})

export function categoryStyle(ref: CategoryRef, custom: CustomCategory[]): CategoryStyle {
  const own = ref.category_id && custom.find((c) => c.id === ref.category_id)
  if (own) return { label: own.label, ...(PALETTE[own.color] ?? PALETTE[0]) }
  return CATEGORY_STYLE[ref.category] ?? CATEGORY_STYLE['อื่นๆ']
}

/** The user's category with the longest keyword found in `title`, if any. */
export function matchCustom(title: string, custom: CustomCategory[], kind?: CustomCategory['kind']): CategoryRef | null {
  const text = title.toLowerCase()
  let best: CustomCategory | null = null
  let length = 0
  for (const c of custom) {
    if (kind && c.kind !== kind) continue
    for (const word of c.keywords) {
      if (word.length > length && text.includes(word.toLowerCase())) {
        best = c
        length = word.length
      }
    }
  }
  return best && customRef(best)
}

/** Why a name can't be used, or '' if it can. `id` is the category being edited. */
export function labelError(label: string, custom: CustomCategory[], id?: string) {
  const name = label.trim().toLowerCase()
  if (!name) return 'ตั้งชื่อหมวดก่อนบันทึก'
  const taken = [
    ...Object.entries(CATEGORY_STYLE).flatMap(([key, style]) => [key, style.label]),
    ...custom.filter((c) => c.id !== id).map((c) => c.label),
  ]
  return taken.some((t) => t.toLowerCase() === name) ? 'มีหมวดชื่อนี้อยู่แล้ว' : ''
}
