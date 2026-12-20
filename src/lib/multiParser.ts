import { INCOME_CATEGORY, type Category, type ExpenseCategory } from '../types/database'

export interface ParsedItem {
  title: string
  amount: number
  category: Category
}

const THAI_DIGITS = '๐๑๒๓๔๕๖๗๘๙'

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

/** The longest matching keyword wins, so "น้ำมันรถ" beats "น้ำ" and "ค่าน้ำ" beats "น้ำ". */
export function detectExpenseCategory(title: string): ExpenseCategory {
  const text = title.toLowerCase()
  let best: ExpenseCategory = 'อื่นๆ'
  let length = 0
  for (const [category, words] of Object.entries(KEYWORDS)) {
    for (const word of words) {
      if (word.length > length && text.includes(word)) {
        best = category as ExpenseCategory
        length = word.length
      }
    }
  }
  return best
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

function parseLine(line: string): ParsedItem[] {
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
    return { title, amount: a.value, category: a.income ? INCOME_CATEGORY : detectCategory(title) }
  })
}

/** "ข้าว 40, กาแฟ 65" → two items. Text without an amount gives none. */
export function parseMessage(input: string): ParsedItem[] {
  return input
    .replace(/[๐-๙]/g, (d) => String(THAI_DIGITS.indexOf(d)))
    .split(/\n+/)
    .flatMap((line) => parseLine(line.replace(/\s+/g, ' ').trim()))
}
