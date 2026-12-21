export interface SlipFields {
  amount?: number
  date?: Date
  payee?: string
  /** Last four digits of the credit card the money came from. Undefined when it came from a bank account. */
  payerCard?: string
  /** Last four digits of a credit card whose bill this slip pays. */
  billCard?: string
}

const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const THAI_MONTHS_FULL = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
const EN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

// OCR often reads the dots in "ก.ย." as a comma, vowel or tone mark ("กุย."), so accept those too.
const DOT_LIKE = '[\\s.,\\u0E31\\u0E34-\\u0E3A\\u0E47-\\u0E4E]{0,2}'
const loose = (abbr: string) => abbr.replace(/\./g, '').split('').join(DOT_LIKE) + DOT_LIKE

const MONTH_PATTERNS: [string, number][] = [
  ...THAI_MONTHS_FULL.map((name, i): [string, number] => [name, i]),
  ...THAI_MONTHS.map((abbr, i): [string, number] => [loose(abbr), i]),
  ...EN_MONTHS.map((name, i): [string, number] => [`${name}[a-z]*\\.?`, i]),
  ['5\\s?\\.\\s?(?:[a-z]\\s?\\.?|\\d\\s?\\.)', 11], // "ธ.ค." misread as "5.A." or "5.0."
]

function parseDate(text: string, now: Date): Date | undefined {
  const found = MONTH_PATTERNS.flatMap(([month, index]) => {
    const m = new RegExp(`(?<!\\d)(\\d{1,2})\\s*(${month})\\s*(\\d{4}|\\d{2})(?!\\d)(.*)`, 'i').exec(text)
    return m ? [{ day: Number(m[1]), month: index, length: m[2].length, pattern: month.length, year: Number(m[3]), rest: m[4] }] : []
  }).sort((a, b) => b.length - a.length || b.pattern - a.pattern)[0] // the most specific, so "มี.ค." beats "ม.ค."
  if (!found) return undefined
  let { year } = found
  if (year < 100) year += year > 50 ? 2500 : 2000 // "69" is BE 2569, "26" is CE 2026
  if (year > 2400) year -= 543
  const time = found.rest.match(/(?<!\d)([01]?\d|2[0-3])\s*[:.]\s*([0-5]\d)(?!\d)/)
  const date = new Date(year, found.month, found.day, time ? Number(time[1]) : 12, time ? Number(time[2]) : 0)
  // A misread day or year: better to ask than to file it in the wrong month.
  const tomorrow = now.getTime() + 86_400_000
  return date.getDate() === found.day && year > 2000 && date.getTime() < tomorrow ? date : undefined
}

const MONEY = '(?<![\\d.,])(\\d{1,3}(?:,\\s?\\d{3})+|\\d+)\\.(\\d{2})(?!\\d)'
const toMoney = (m: RegExpMatchArray) => Number(`${m[1].replace(/[,\s]/g, '')}.${m[2]}`)

function parseAmount(text: string): number | undefined {
  // The QR code beside the amount can leave noise between the label and the number.
  const labelled = text.match(new RegExp(`(?:จำนวน|amount|ยอดเงิน|ยอดโอน)(?:(?!ค่าธรรมเนียม|fee).){0,60}?${MONEY}`, 'i'))
  const amounts = labelled ? [toMoney(labelled)] : [...text.matchAll(new RegExp(MONEY, 'g'))].map(toMoney)
  const amount = Math.max(0, ...amounts)
  return amount > 0 ? amount : undefined
}

// "1234-56XX-XXXX-7890", read with stray spaces and the X as % or *.
const CARD_NUMBER = /(?<!\d)\d{4}\s?-\s?\d{2}\s?[x%*\d]{2}\s?-\s?[x%*\d]{4}\s?-\s?(\d{4})(?!\d)/i
const CREDIT_CARD = /บัตรเครดิต|หมายเลขบัตร|credit\s?card|card\s?no/i

/** The card that paid, if the sender's number is a card's, and the card whose bill was paid, if any. */
function parseCards(lines: string[]): Pick<SlipFields, 'payerCard' | 'billCard'> {
  // A card's last four digits, or '' for a bank account number.
  const numbers = lines.flatMap((l): string[] => {
    const card = CARD_NUMBER.exec(l)
    return card ? [card[1]] : MASKED_ACCOUNT.test(l) ? [''] : []
  })
  // The sender's number comes first; another card number is the one being paid.
  const payerCard = numbers[0] || undefined
  const billCard = numbers.find((n) => n && n !== payerCard)
  return { payerCard, billCard: billCard && lines.some((l) => CREDIT_CARD.test(l)) ? billCard : undefined }
}

const RECEIVER_LABEL = /^(?:ไปยัง|ไปที่|ผู้รับเงิน|ผู้รับ|ถึง|to\b)\s*:?\s*/i
const MASKED_ACCOUNT = /[x%*]{2,}[-=~]+[x%*\d=~-]*\d{3}/i
/** The bank's name under the sender's number, as on ttb slips; "ttb" is read as "tth". */
const BANK_ONLY = /^(?:tt[bh]|ttp|ktb|scb|kbank|bbl|gsb|bay|uob|cimb|kkp|lh ?bank)$/i

/** Icons beside a name are read as a stray symbol or one or two letters. */
const withoutIcon = (line: string) =>
  line
    .replace(/^[^\p{L}\p{N}(]+/u, '')
    .replace(/^(?:[a-z0-9]{1,2}|[\u0E00-\u0E7F]{1,2})\s+(?=[\u0E00-\u0E7F])/i, '')
    .replace(/^\S{1,4}\s+(?=น\.ส\.|นาย|นาง)/, '')
    .trim()

function parsePayee(lines: string[]): string | undefined {
  const labelled = lines.findIndex((l) => RECEIVER_LABEL.test(l))
  // Without a label, the receiver comes right after the sender's account number.
  const account = lines.findIndex((l) => MASKED_ACCOUNT.test(l))
  const candidates =
    labelled >= 0 ? [lines[labelled].replace(RECEIVER_LABEL, ''), lines[labelled + 1]] : account >= 0 ? lines.slice(account + 1, account + 3) : []
  return candidates
    .map((l) => withoutIcon(l ?? ''))
    .filter((l) => !BANK_ONLY.test(l) && !/ละเอียด|details/i.test(l))
    .find((l) => /\p{L}{2}/u.test(l) && !MASKED_ACCOUNT.test(l) && !CARD_NUMBER.test(l))
}

/** Picks the amount, date, receiver and cards out of the text read from a slip. */
export function parseSlipText(raw: string, now = new Date()): SlipFields {
  const lines = raw
    .replace(/[๐-๙]/g, (d) => String(d.charCodeAt(0) - 0x0e50))
    .replace(/\u0E4D\u0E32/g, '\u0E33') // OCR splits "ำ" into two marks
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
  const text = lines.join(' ')
  return { amount: parseAmount(text), date: parseDate(text, now), payee: parsePayee(lines), ...parseCards(lines) }
}

/** Tag-length-value fields, the format of Thai payment QR codes. */
function readTlv(data: string): Map<string, string> | undefined {
  const fields = new Map<string, string>()
  for (let i = 0; i < data.length; ) {
    const length = Number(data.slice(i + 2, i + 4))
    const value = data.slice(i + 4, i + 4 + length)
    if (!length || value.length !== length) return undefined
    fields.set(data.slice(i, i + 2), value)
    i += 4 + length
  }
  return fields
}

/** "bank:reference" from a slip's verification QR, which carries no amount. Undefined for any other QR. */
export function parseSlipQr(data: string): string | undefined {
  const slip = readTlv(readTlv(data)?.get('00') ?? '')
  const bank = slip?.get('01')
  const ref = slip?.get('02')
  return slip?.get('00') === '000001' && bank && ref ? `${bank}:${ref}` : undefined
}
