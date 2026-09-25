import { normalizeDigits } from './parse'

export interface SlipFields {
  amount?: number
  date?: string
  payee?: string
  bank?: string
  memo?: string
  isIncoming: boolean
}

/** Downscales an image file to a JPEG data URL small enough to keep in localStorage. */
export async function makeThumbnail(file: Blob, maxSide = 720, quality = 0.72): Promise<string | undefined> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    return canvas.toDataURL('image/jpeg', quality)
  } catch {
    return undefined
  }
}

/** Runs Thai + English OCR on the image. Language data is fetched on first use. */
export async function readSlipText(file: Blob, onProgress: (p: number) => void): Promise<string> {
  const { createWorker } = await import('tesseract.js')
  const worker = await createWorker(['tha', 'eng'], 1, {
    logger: (m) => {
      if (m.status === 'recognizing text') onProgress(0.3 + m.progress * 0.7)
      else if (m.status.startsWith('loading')) onProgress(Math.min(0.3, m.progress * 0.3))
    },
  })
  try {
    const { data } = await worker.recognize(file)
    return data.text
  } finally {
    await worker.terminate()
  }
}

const BANKS: [RegExp, string][] = [
  [/กสิกร|kasikorn|k\s?plus|kbank|make by kbank/i, 'กสิกรไทย'],
  [/ไทยพาณิชย์|\bscb\b|scb easy/i, 'ไทยพาณิชย์'],
  [/กรุงเทพ|bangkok bank|bualuang|\bbbl\b/i, 'กรุงเทพ'],
  [/กรุงไทย|krungthai|krung thai|\bktb\b|เป๋าตัง/i, 'กรุงไทย'],
  [/กรุงศรี|krungsri|\bkma\b|ayudhya/i, 'กรุงศรี'],
  [/ทหารไทยธนชาต|\bttb\b|tmbthanachart/i, 'ttb'],
  [/ออมสิน|\bgsb\b|mymo/i, 'ออมสิน'],
  [/ธ\.?ก\.?ส|\bbaac\b/i, 'ธ.ก.ส.'],
  [/ยูโอบี|\buob\b/i, 'UOB'],
  [/ซีไอเอ็มบี|\bcimb\b/i, 'CIMB'],
  [/แลนด์\s?แอนด์\s?เฮ้าส์|lh bank/i, 'LH Bank'],
  [/truemoney|ทรูมันนี่/i, 'TrueMoney'],
]

// Thai month abbreviations as they appear on slips, with dots optional because OCR drops them.
const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const THAI_MONTH_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
const EN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

// OCR often reads the dots in "ก.ย." as a vowel or tone mark ("กุย."), so accept those too.
const DOT_LIKE = '[\\s.\\u0E31\\u0E34-\\u0E3A\\u0E47-\\u0E4E]{0,2}'

function monthPattern(abbr: string) {
  return abbr.replace(/\./g, '').split('').join(DOT_LIKE) + DOT_LIKE
}

function findMonth(text: string): { index: number; month: number; length: number } | undefined {
  const candidates: { index: number; month: number; length: number; letters: number }[] = []
  const add = (re: RegExp, month: number, letters: number) => {
    const m = re.exec(text)
    if (m) candidates.push({ index: m.index, month, length: m[0].length, letters })
  }
  THAI_MONTH_FULL.forEach((name, i) => add(new RegExp(name), i, name.length))
  THAI_MONTHS.forEach((abbr, i) =>
    add(new RegExp(`(?<=\\d\\s*)${monthPattern(abbr)}(?=\\s*\\d)`), i, abbr.replace(/\./g, '').length),
  )
  EN_MONTHS.forEach((name, i) => add(new RegExp(`(?<=\\d\\s*)${name}[a-z]*\\.?(?=\\s*\\d)`, 'i'), i, 3))
  // Prefer the longest, most specific match so "มี.ค." wins over "ม.ค." on the same text.
  return candidates.sort((a, b) => b.length - a.length || b.letters - a.letters || a.index - b.index)[0]
}

function parseDate(text: string): string | undefined {
  const found = findMonth(text)
  if (!found) return undefined
  const day = text.slice(0, found.index).match(/(\d{1,2})\s*$/)
  const year = text.slice(found.index + found.length).match(/^\s*(\d{4}|\d{2})/)
  if (!day || !year) return undefined
  let y = Number(year[1])
  if (y < 100) y += y > 50 ? 2500 : 2000 // "69" is BE 2569, "26" is CE 2026
  if (y > 2400) y -= 543
  const rest = text.slice(found.index + found.length)
  const time = rest.match(/(\d{1,2})\s*:\s*(\d{2})/)
  const d = new Date(y, found.month, Number(day[1]), time ? Number(time[1]) : 12, time ? Number(time[2]) : 0)
  if (Number.isNaN(d.getTime()) || d.getDate() !== Number(day[1])) return undefined
  return d.toISOString()
}

function parseMoney(s: string) {
  return parseFloat(s.replace(/[,\s]/g, ''))
}

function parseAmount(text: string): number | undefined {
  const money = /(\d{1,3}(?:\s?,\s?\d{3})+|\d+)\s?\.\s?(\d{2})\b/
  const labelled = text.match(new RegExp(`(?:จำนวนเงิน|จำนวน|amount|ยอดเงิน|ยอดโอน)[^\\d]{0,20}${money.source}`, 'i'))
  if (labelled) return parseMoney(`${labelled[1]}.${labelled[2]}`)
  const all = [...text.matchAll(new RegExp(money.source, 'g'))]
    .map((m) => parseMoney(`${m[1]}.${m[2]}`))
    .filter((n) => n > 0)
  if (all.length) return Math.max(...all)
  return undefined
}

const NAME_PREFIX = /(นาย|นางสาว|นาง|น\.ส\.|ด\.ช\.|ด\.ญ\.|บจก|บริษัท|หจก|ร้าน|mr\.?|mrs\.?|ms\.?|miss)\s*\S+/i

/** `lines` are for matching labels; `display` keeps OCR spacing so names stay readable. */
function parsePayee(lines: string[], display: string[]): string | undefined {
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(?:ไปยัง|ไปที่|ถึง|ผู้รับ(?:เงิน)?|to)\s*[:：]?\s*(.*)$/i)
    if (m) {
      const same = m[1].trim()
      if (same && !/^\d/.test(same)) return display[i].replace(/^\S+\s*[:：]?\s*/, '') || same
      const next = display[i + 1]
      if (next) return next
    }
  }
  // Most slips list the sender first, then the receiver.
  const names = lines.flatMap((l, i) => (NAME_PREFIX.test(l) ? [display[i]] : []))
  return names.length ? names[Math.min(1, names.length - 1)] : undefined
}

function parseMemo(lines: string[]): string | undefined {
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/(?:บันทึกช่วยจำ|บันทึก|หมายเหตุ|memo|note)\s*[:：]?\s*(.*)$/i)
    if (m) return m[1].trim() || lines[i + 1]?.trim() || undefined
  }
  return undefined
}

export function parseSlipText(raw: string): SlipFields {
  // Thai OCR tends to split "ำ" into two marks and put spaces inside words.
  const display = normalizeDigits(raw)
    .replace(/\u0E4D\u0E32/g, '\u0E33')
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const lines = display.map((l) => l.replace(/(?<=[\u0E00-\u0E7F]) (?=[\u0E00-\u0E7F])/g, ''))
  const flat = lines.join(' ')
  return {
    amount: parseAmount(flat),
    date: parseDate(flat),
    payee: parsePayee(lines, display),
    bank: BANKS.find(([re]) => re.test(flat))?.[1],
    memo: parseMemo(lines),
    isIncoming: /รับเงิน(?:สำเร็จ)?|ได้รับเงิน|เงินเข้า/.test(flat),
  }
}
