// Krungsri (First Choice). Most Thai text in these files comes out garbled, as the fonts carry no
// Unicode table, so every rule here leans on dates, amounts, English labels and where a line sits.
// Rows run tx date first, then post date, as DD/MM/YY with a two-digit Buddhist-era year.
// After the card's total the file goes on with loans in the same row shape: those are not read.
import { KIND_LABEL, StatementError, type LineKind, type ParsedStatement, type StatementCard, type StatementLine } from './types'

export const isKrungsri = (text: string) => /Total Payment Due For Credit Card|Service Code : AYCAP/.test(text)

const AMOUNT = String.raw`-?[\d,]+\.\d{2}`
const DATE = String.raw`(\d{2})/(\d{2})/(\d{2})`
const ROW = new RegExp(String.raw`^${DATE} \| ${DATE} \| (.+?) \| (${AMOUNT})$`)
// tx | post | FIRST CHOICE PLAN ON DEMAND | principal | period/of | this period
const PLAN_ROW = new RegExp(String.raw`^${DATE} \| ${DATE} \| (.+?) \| (${AMOUNT}) \| (\d{1,3})/(\d{1,3}) \| (${AMOUNT})$`)
const CARD = /^(\d{4}) \d{2}XX XXXX (\d{4})\s*\(/
const ENDS_WITH_AMOUNT = new RegExp(String.raw`\| (${AMOUNT})$`)
/** Where the loans start, or their total. Not just any "Loan": ads in the file use the word too. */
const LOAN = /Loan \/ Cash Credit Line|Total Payment Due For .*Loan/

const satang = (text: string) => Math.round(Number(text.replace(/,/g, '')) * 100)
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
/** "07/10/69": 2569 BE is 2026. */
const rowDate = (d: string, m: string, y: string) => iso(1957 + Number(y), Number(m), Number(d))

/** Letters outside ASCII and Thai: what the fonts turn Thai into. */
const GARBLED = /[^\s -~\u0E00-\u0E7F]/
/**
 * The readable part of a name, or null when nothing is left to read. Garbled text can hold a few
 * real Thai code points and ASCII signs, so only English words count once a name is garbled.
 */
function readable(text: string): string | null {
  const t = text.trim()
  if (!GARBLED.test(t)) return t || null
  const ascii = t
    .replace(/\(\s*[^()]*?[\d,]+\.\d{2}\s*\)/g, ' ')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s*\([^()]*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
  return /[A-Za-z]{2}/.test(ascii) ? ascii : null
}

/**
 * "SHOP CO., BAN (<garbled> 3,000.00)": the shop, without the bracket at the end, whether it holds
 * an amount or is cut off before one.
 */
const shopOf = (line: string) => readable(line.replace(/\s*\([^()]*[\d,]+\.\d{2}\s*\)\s*$/, '').replace(/\s*\([^()]*$/, ''))

function kindOf(description: string, amount: number): LineKind {
  if (/^REV-FC\b/i.test(description)) return 'credit'
  if (amount < 0) return /^PAYMENT/i.test(description) ? 'payment' : 'credit'
  if (/^CASH ADVANCE/i.test(description)) return 'cash_advance'
  if (/INTEREST/i.test(description)) return 'interest'
  if (/\bFEE\b/i.test(description)) return 'fee'
  return 'purchase'
}

type Dmy = { d: number; y: number }
/** "01 <garbled month> 2569": the day and the Christian-era year. The month can't be read. */
function headerDate(cell: string): Dmy | null {
  const m = /^(\d{1,2}) .+ (\d{4})$/.exec(cell.trim())
  return m ? { d: Number(m[1]), y: Number(m[2]) - 543 } : null
}

/** The first day `d` in year `y`, from the month of `from` on, that is not before `from` (or after, if `strict`). */
function firstOnOrAfter(from: string, { d, y }: Dmy, strict: boolean): string | null {
  let year = Number(from.slice(0, 4))
  let month = Number(from.slice(5, 7))
  for (let i = 0; i < 36; i++) {
    const valid = new Date(Date.UTC(year, month - 1, d)).getUTCDate() === d
    const date = iso(year, month, d)
    if (valid && year === y && (strict ? date > from : date >= from)) return date
    if (year > y) return null
    month++
    if (month > 12) {
      month = 1
      year++
    }
  }
  return null
}

type Phase = 'header' | 'previous' | 'payments' | 'purchases' | 'others' | 'done'

export function parseKrungsri(lines: string[]): ParsedStatement {
  let phase: Phase = 'header'
  let closing: Dmy | null = null
  let due: Dmy | null = null
  let refDate: string | null = null
  let creditLimit: number | undefined
  let previous: number | null = null
  let total: number | null = null
  let minimum: number | undefined
  let last4 = ''
  let hasLoanSection = false
  const rows: StatementLine[] = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]

    // A reference such as "..._KFV_01112026_000002": the statement date, to check against.
    refDate ??= (() => {
      const m = /_(\d{2})(\d{2})(\d{4})_\d+/.exec(line)
      return m ? iso(Number(m[3]), Number(m[2]), Number(m[1])) : null
    })()

    if (phase === 'done') {
      if (minimum === undefined && /Minimum Payment Amount For Credit Card/.test(line)) {
        const m = ENDS_WITH_AMOUNT.exec(line)
        if (m) minimum = satang(m[1]) / 100
      }
      if (LOAN.test(line)) hasLoanSection = true
      continue
    }

    // Loans without a card total before them: stop all the same, and say so below.
    if (LOAN.test(line)) {
      hasLoanSection = true
      phase = 'done'
      continue
    }

    if (/Total Payment Due For Credit Card/.test(line)) {
      const m = ENDS_WITH_AMOUNT.exec(line)
      if (m) total = satang(m[1])
      phase = 'done'
      continue
    }

    // The dates sit on the line above their English labels.
    if (!closing && /Statement Closing Date/.test(line) && i > 0) {
      const cells = lines[i - 1].split(' | ')
      closing = headerDate(cells[0] ?? '')
      due = headerDate(cells[1] ?? '')
      continue
    }
    // So does the credit line: "<label> | limit | <label> | outstanding".
    if (creditLimit === undefined && /^Credit Line \| Outstanding Balance/.test(line) && i > 0) {
      const m = /\| ([\d,]+(?:\.\d{2})?)(?: \||$)/.exec(lines[i - 1])
      if (m) creditLimit = satang(m[1]) / 100
      continue
    }
    if (phase === 'header') {
      if (/^Available Credit Line/.test(line)) phase = 'previous'
      continue
    }
    if (phase === 'previous') {
      // "<garbled label> | amount": the balance brought forward.
      const m = new RegExp(String.raw`^[^|]+ \| (${AMOUNT})$`).exec(line)
      if (m && !ROW.test(line)) {
        previous = satang(m[1])
        phase = 'payments'
        continue
      }
      if (!ROW.test(line)) continue
      phase = 'payments'
    }

    if (/\/ Total Payments \|/.test(line)) {
      phase = 'purchases'
      continue
    }
    const card = CARD.exec(line)
    if (card) {
      last4 ||= card[2]
      phase = 'purchases'
      continue
    }
    // A card's subtotal: rows after it, outside a card's block, are interest, fees and credits.
    if (/^SUBTOTAL (?:FOR|OF) /.test(line)) {
      phase = 'others'
      continue
    }

    const plan = PLAN_ROW.exec(line)
    if (plan) {
      const next = lines[i + 1] ?? ''
      // The shop: a line of text alone, not another row, a card, a subtotal or the totals.
      const isText = !!next && !next.includes(' | ') && !CARD.test(next) && !/^SUBTOTAL |Total Payment Due/.test(next)
      const shop = isText ? shopOf(next) : null
      if (isText) i++
      const base = readable(plan[7]) ?? KIND_LABEL.installment
      const period = Number(plan[9])
      const of = Number(plan[10])
      rows.push({
        txDate: rowDate(plan[1], plan[2], plan[3]),
        postDate: rowDate(plan[4], plan[5], plan[6]),
        description: shop ? `${base}: ${shop}` : base,
        amount: satang(plan[11]) / 100,
        kind: 'installment',
        ...(period >= 1 && period <= of ? { installment: { period, of, part: 'principal' as const } } : {}),
      })
      continue
    }

    const row = ROW.exec(line)
    if (!row) continue
    const amount = satang(row[8]) / 100
    const name = readable(row[7])
    let kind: LineKind
    if (phase === 'payments' && amount < 0) kind = 'payment'
    else if (phase === 'others' && !(name && /^REV-FC\b/i.test(name))) kind = amount < 0 ? 'credit' : 'interest'
    else kind = kindOf(name ?? '', amount)
    rows.push({
      txDate: rowDate(row[1], row[2], row[3]),
      postDate: rowDate(row[4], row[5], row[6]),
      description: name ?? (kind === 'interest' ? 'ดอกเบี้ยและค่าธรรมเนียม' : KIND_LABEL[kind]),
      amount,
      kind,
    })
  }

  // Without the card's total there is nothing to check the rows against, and a balance of 0
  // would be taken as the card's.
  if (!rows.length || total === null) throw new StatementError('no_lines')

  // The month of the header's dates is garbled: the statement closes on the first such day not
  // before the last row booked, and is due on the first such day after that.
  const lastPost = rows.reduce((a, r) => (r.postDate > a ? r.postDate : a), rows[0].postDate)
  const statementDate = (closing && firstOnOrAfter(lastPost, closing, false)) ?? refDate ?? lastPost
  const dueDate = (due && firstOnOrAfter(statementDate, due, true)) ?? undefined

  const card: StatementCard = {
    last4,
    previousBalance: previous === null ? null : previous / 100,
    totalBalance: (total ?? 0) / 100,
    minimumPayment: minimum,
    balanceChecks: previous === null || total === null ? null : rows.reduce((n, r) => n + Math.round(r.amount * 100), previous) === total,
    lines: rows,
  }
  return { bank: 'krungsri', statementDate, dueDate, creditLimit, cards: [card], hasLoanSection }
}
