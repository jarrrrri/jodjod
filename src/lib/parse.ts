import { otherCategoryId } from './categories'
import type { Category, Kind } from './types'

export interface ParsedItem {
  note: string
  amount: number
  kind: Kind
  categoryId: string
}

export type ParsedCommand =
  | { type: 'items'; items: ParsedItem[] }
  | { type: 'add-category'; name: string; kind: Kind }
  | { type: 'summary' }
  | { type: 'help' }
  | { type: 'unknown' }

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙'

export function normalizeDigits(s: string) {
  return s.replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d)))
}

const INCOME_WORDS = [
  'ได้เงิน', 'เงินเดือน', 'รายได้', 'รับเงิน', 'ได้รับ', 'เงินคืน', 'คืนเงิน', 'ได้คืน', 'โบนัส',
  'ขายของ', 'ขายได้', 'ค่าจ้าง', 'ดอกเบี้ย', 'ปันผล', 'โอนเข้า', 'เงินเข้า', 'ได้ค่า', 'ได้ทิป', 'รับทิป',
]

// A number followed by one of these is a quantity ("2 จาน"), not an amount.
const UNIT_AFTER = /^\s*(จาน|แก้ว|ชิ้น|อัน|ขวด|คน|ห่อ|ถุง|กล่อง|ตัว|ครั้ง|ชั่วโมง|ลิตร|กก|กิโล|x\b|ใบ|เล่ม|ลูก|แพ็ค|ชุด|คู่|ม้วน)/i

const AMOUNT_RE = /(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s*(k(?![a-z])|พัน|หมื่น)?/gi

const LEAD_CONNECTOR = /^(?:กับ|และ|แล้วก็|แล้ว|ส่วน|อีก|,|\+|&|\/|\s)+/
const TRAIL_NOISE = /(?:บาท|฿|\s|,|=|:|-)+$/

function clean(s: string, stripLead = true) {
  const t = s.replace(/฿/g, '')
  return (stripLead ? t.replace(LEAD_CONNECTOR, '') : t.trimStart()).replace(TRAIL_NOISE, '').replace(/^(?:บาท|\s)+/, '').trim()
}

function matchLength(text: string, category: Category) {
  const t = text.toLowerCase()
  let best = 0
  for (const word of [category.name, ...category.keywords]) {
    const w = word.trim().toLowerCase()
    if (w && t.includes(w)) best = Math.max(best, w.length)
  }
  return best
}

export function bestCategory(text: string, kind: Kind, categories: Category[]) {
  let best: { id: string; score: number } = { id: otherCategoryId(kind), score: 0 }
  for (const c of categories) {
    if (c.kind !== kind) continue
    const score = matchLength(text, c)
    // On a tie, a category the user made beats a built-in one.
    if (score > best.score || (score > 0 && score === best.score && !c.isDefault)) best = { id: c.id, score }
  }
  return best
}

/** Categories of one kind scored against some text, best first. */
export function rankCategories(text: string, kind: Kind, categories: Category[]) {
  return categories
    .filter((c) => c.kind === kind)
    .map((c) => ({ id: c.id, score: matchLength(text, c) }))
    .sort((a, b) => b.score - a.score)
}

export function classify(text: string, categories: Category[]): { kind: Kind; categoryId: string } {
  const expense = bestCategory(text, 'expense', categories)
  const income = bestCategory(text, 'income', categories)
  const saysIncome = INCOME_WORDS.some((w) => text.includes(w))
  if (saysIncome || income.score > expense.score) return { kind: 'income', categoryId: income.id }
  return { kind: 'expense', categoryId: expense.id }
}

interface AmountToken {
  start: number
  end: number
  value: number
}

function findAmounts(text: string): AmountToken[] {
  const tokens: AmountToken[] = []
  for (const m of text.matchAll(AMOUNT_RE)) {
    const start = m.index
    const end = start + m[0].length
    const before = text[start - 1] ?? ''
    const after = text.slice(end)
    if (/[-A-Za-z/:.]/.test(before)) continue
    if (/^[-A-Za-z/:%]/.test(after) && !m[3]) continue
    if (UNIT_AFTER.test(after)) continue
    const mult = !m[3] ? 1 : m[3].toLowerCase() === 'หมื่น' ? 10000 : 1000
    const value = parseFloat(`${m[1].replace(/,/g, '')}.${m[2] ?? '0'}`) * mult
    if (value > 0) tokens.push({ start, end, value })
  }
  return tokens
}

export function parseEntries(input: string, categories: Category[]): ParsedItem[] {
  const text = normalizeDigits(input).replace(/\s+/g, ' ').trim()
  const tokens = findAmounts(text)
  if (tokens.length === 0) return []

  const notes = tokens.map((tok, i) => clean(text.slice(i === 0 ? 0 : tokens[i - 1].end, tok.start), i > 0))
  const trailing = clean(text.slice(tokens[tokens.length - 1].end))
  if (trailing) {
    const last = notes.length - 1
    // "50 ข้าวมันไก่" — the note comes after the number.
    notes[last] = notes[last] ? `${notes[last]} ${trailing}` : trailing
  }

  const wholeSaysIncome = tokens.length === 1 && INCOME_WORDS.some((w) => text.includes(w))
  return tokens.map((tok, i) => {
    const note = notes[i]
    const { kind, categoryId } = wholeSaysIncome
      ? { kind: 'income' as const, categoryId: bestCategory(note, 'income', categories).id }
      : classify(note, categories)
    return { note, amount: tok.value, kind, categoryId }
  })
}

export function parseMessage(input: string, categories: Category[]): ParsedCommand {
  const text = normalizeDigits(input).trim()
  const add = text.match(/^เพิ่มหมวด(?:หมู่)?\s*(รายรับ|รายจ่าย)?\s*(.+)$/)
  if (add) return { type: 'add-category', name: add[2].trim(), kind: add[1] === 'รายรับ' ? 'income' : 'expense' }
  if (/^สรุป/.test(text)) return { type: 'summary' }
  if (/^(ช่วย|help|วิธีใช้|ใช้ยังไง|\?)/i.test(text)) return { type: 'help' }
  const items = parseEntries(text, categories)
  return items.length ? { type: 'items', items } : { type: 'unknown' }
}
