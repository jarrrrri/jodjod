import { INCOME_CATEGORY, type Category, type CustomCategory, type ExpenseCategory } from '../types/database'
import { matchCustom } from './categories'

export interface ParsedItem {
  title: string
  amount: number
  category: Category
  /** One of the user's own categories. */
  category_id?: string | null
}

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙'
const arabicDigits = (text: string) => text.replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d)))

const INCOME_WORDS = [
  'ได้เงิน', 'เงินเดือน', 'รายได้', 'รายรับ', 'รับเงิน', 'ได้รับ', 'เงินคืน', 'คืนเงิน', 'ได้คืน', 'โบนัส',
  'ขายของ', 'ขายได้', 'ค่าจ้าง', 'ปันผล', 'โอนเข้า', 'เงินเข้า', 'ได้ค่า', 'ได้ทิป', 'รับทิป', 'ฟรีแลนซ์',
]

const KEYWORDS: Record<Exclude<ExpenseCategory, 'อื่นๆ'>, string[]> = {
  อาหาร: [
    'ข้าว', 'กาแฟ', 'ลาเต้', 'ชา', 'ชานม', 'บุฟเฟต์', 'ก๋วยเตี๋ยว', 'ขนม', 'ชาบู', 'หมูกระทะ', 'อาหาร', 'น้ำ', 'ส้มตำ',
    'พิซซ่า', 'เค้ก', 'มื้อ', 'ไก่', 'หมู', 'ปลา', 'ไข่', 'ผลไม้', 'กับข้าว', 'ราเมง', 'ซูชิ', 'เบียร์', 'เหล้า', 'นม',
    'ไอติม', 'ไอศกรีม', 'แซนวิช', 'เบอร์เกอร์', 'สเต็ก', 'ยำ', 'กินข้าว', 'grabfood', 'lineman', 'foodpanda', 'starbucks', 'kfc',
  ],
  เดินทาง: [
    'รถ', 'bts', 'mrt', 'แท็กซี่', 'taxi', 'grab', 'bolt', 'น้ำมัน', 'น้ำมันรถ', 'ทางด่วน', 'วิน', 'เรือ', 'ตั๋ว',
    'เครื่องบิน', 'ที่จอด', 'ค่าจอด', 'รถไฟ', 'โรงแรม',
  ],
  ช้อปปิ้ง: [
    'ช็อป', 'ช้อป', 'ชอป', 'เสื้อ', 'กางเกง', 'รองเท้า', 'กระเป๋า', 'shopee', 'lazada', 'tiktok', 'ของใช้', 'เครื่องสำอาง',
    'ห้าง', 'ครีม', 'ลิปสติก', 'หนังสือ', 'uniqlo', 'เคสโทรศัพท์',
  ],
  บิล: [
    'ค่าไฟ', 'ค่าน้ำ', 'เน็ต', 'ค่าเน็ต', 'ค่าโทร', 'ค่าโทรศัพท์', 'netflix', 'spotify', 'youtube', 'icloud', 'chatgpt',
    'บิล', 'ประกัน', 'ค่าห้อง', 'ค่าเช่า', 'ค่าส่วนกลาง', 'ภาษี',
  ],
}

export function detectCategory(title: string): Category {
  const text = title.toLowerCase()
  return INCOME_WORDS.some((w) => text.includes(w)) ? INCOME_CATEGORY : detectExpenseCategory(title)
}

interface Hit {
  category: ExpenseCategory
  start: number
  end: number
}

/** Keywords found in `title`, without those inside a longer one: "น้ำมันรถ" hides "น้ำ" and "รถ". */
function keywordHits(title: string): Hit[] {
  const text = title.toLowerCase()
  const all: Hit[] = []
  for (const [category, words] of Object.entries(KEYWORDS)) {
    for (const word of words) {
      for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) {
        all.push({ category: category as ExpenseCategory, start: at, end: at + word.length })
      }
    }
  }
  return all.filter((h) => !all.some((o) => o !== h && o.end - o.start > h.end - h.start && o.start <= h.start && h.end <= o.end))
}

/** The longest matching keyword wins, so "น้ำมันรถ" beats "น้ำ" and "ค่าน้ำ" beats "น้ำ". */
export function detectExpenseCategory(title: string): ExpenseCategory {
  let best: Hit | null = null
  for (const hit of keywordHits(title)) if (!best || hit.end - hit.start > best.end - best.start) best = hit
  return best?.category ?? 'อื่นๆ'
}

// A number followed by one of these is a quantity ("2 จาน"), not an amount.
const UNIT_AFTER = /^\s*(จาน|แก้ว|ชิ้น|อัน|ขวด|คน|ห่อ|ถุง|กล่อง|ตัว|ครั้ง|ชั่วโมง|ลิตร|กก|กิโล|x\b|ใบ|เล่ม|ลูก|แพ็ค|ชุด|คู่|ม้วน)/i
// "1,200" is one number, but "40,65" and "40, 200" are not.
const AMOUNT = /(\d{1,3}(?:,\d{3})+(?!\d)|\d+)(?:\.(\d{1,2}))?\s*(k(?![a-z])|พัน|หมื่น)?/gi
const LEAD = /^(?:กับ(?!ข้าว)|และ|แล้วก็|แล้ว|ส่วน|อีก|[,+&/\s])+/
// "+500" marks income. Not "iCloud+ 99", where the plus belongs to the name.
const PLUS = /(?:^|[\s,])\+\s*$|\+$/
const TRAIL = /(?:บาท|฿|[\s,=:-])+$/

function clean(text: string, stripLead: boolean) {
  const t = text.replace(/฿/g, '').replace(/^\s*(?:บาท|บ\.)/, '')
  return (stripLead ? t.replace(LEAD, '') : t).replace(TRAIL, '').trim()
}

function amountsIn(text: string) {
  const found: { start: number; end: number; value: number; income: boolean }[] = []
  for (const m of text.matchAll(AMOUNT)) {
    const start = m.index
    const before = text.slice(found.at(-1)?.end ?? 0, start)
    const end = start + m[0].length
    const after = text.slice(end)
    // Skip numbers inside codes, dates and times: "B12", "12:30", "1/2", "50%".
    if (/[-A-Za-z/:.]/.test(text[start - 1] ?? '')) continue
    if (/^[-A-Za-z/:%]/.test(after) && !m[3]) continue
    if (UNIT_AFTER.test(after)) continue
    const unit = m[3]?.toLowerCase()
    const multiplier = !unit ? 1 : unit === 'หมื่น' ? 10000 : 1000
    const value = Math.round(parseFloat(`${m[1].replace(/,/g, '')}.${m[2] ?? '0'}`) * multiplier * 100) / 100
    if (value > 0) found.push({ start, end, value, income: PLUS.test(before) && !(found.length && before.trim() === '+') })
  }
  return found
}

/** Whether `text` has this amount written as income: "+500". */
export function hasPlus(text: string, amount: number) {
  return amountsIn(arabicDigits(text).replace(/\s+/g, ' ')).some((a) => a.income && a.value === amount)
}

function parseLine(line: string, custom: CustomCategory[]): ParsedItem[] {
  const amounts = amountsIn(line)
  if (!amounts.length) return []
  const titles = amounts.map((a, i) => {
    const before = line.slice(i ? amounts[i - 1].end : 0, a.start)
    return clean(a.income ? before.replace(/\+\s*$/, '') : before, i > 0)
  })
  // "50 ข้าวมันไก่": the name comes after the number.
  const trailing = clean(line.slice(amounts[amounts.length - 1].end), true)
  if (trailing) {
    if (!titles[0] && amounts.length > 1) {
      titles.shift()
      titles.push(trailing)
    } else {
      const last = titles.length - 1
      titles[last] = titles[last] ? `${titles[last]} ${trailing}` : trailing
    }
  }
  return amounts.map((a, i) => {
    const title = titles[i] || 'รายการ'
    const own = matchCustom(title, custom, a.income ? 'in' : undefined)
    return { title, amount: a.value, ...(own ?? { category: a.income ? INCOME_CATEGORY : detectCategory(title) }) }
  })
}

/** "ข้าว 40, กาแฟ 65" → two items. Text without an amount gives none. */
export function parseMessage(input: string, custom: CustomCategory[] = []): ParsedItem[] {
  return arabicDigits(input)
    .split(/\n+/)
    .flatMap((line) => parseLine(line.replace(/\s+/g, ' ').trim(), custom))
}

/** What the user wrote or set up beats the AI's guess: "+500" is income, and their keywords pick the category. */
export function withOwnRules(items: ParsedItem[], text: string, custom: CustomCategory[]): ParsedItem[] {
  return items.map((item) => {
    if (!hasPlus(text, item.amount)) return { ...item, ...matchCustom(item.title, custom) }
    const own = matchCustom(item.title, custom, 'in')
    return { ...item, ...(own ?? (item.category === INCOME_CATEGORY ? {} : { category: INCOME_CATEGORY, category_id: null })) }
  })
}

// Amounts in words, which only the AI reads: "ข้าวสี่สิบ", but not "2 พัน". "แสน" and "ล้าน" always.
const AMOUNT_WORDS = /(?<![\d\s])\s*(?:สิบ|ร้อย|พัน|หมื่น)|แสน|ล้าน/

/**
 * Whether the keywords settle every item, so the message needn't go to the AI.
 * Not when nothing was found, an amount is in words, an item fell to "อื่นๆ",
 * or its name has keywords of different categories ("ข้าวกับค่ารถ").
 */
export function keywordsAreSure(text: string, items: ParsedItem[]): boolean {
  if (!items.length || AMOUNT_WORDS.test(arabicDigits(text))) return false
  return items.every((item) => {
    if (item.category_id || item.category === INCOME_CATEGORY || item.title === 'รายการ') return true
    if (item.category === 'อื่นๆ') return false
    return new Set(keywordHits(item.title).map((h) => h.category)).size === 1
  })
}

// Number words, as in "ข้าวสี่สิบ" or "ห้าร้อย". "ห้าง" also matches; that only costs one AI call.
const NUMBER_WORDS = /หนึ่ง|สอง|สาม|สี่|ห้า|หก|เจ็ด|แปด|เก้า|สิบ|ยี่|ร้อย|พัน|หมื่น|แสน|ล้าน/

/** Whether `text` has an amount in any form. Without one there is nothing to record, so no need to ask the AI. */
export function mayHaveAmount(text: string): boolean {
  return /\d/.test(arabicDigits(text)) || NUMBER_WORDS.test(text)
}
