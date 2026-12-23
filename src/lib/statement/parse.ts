// Reads the lines of a credit card statement (see lines.ts) into a Statement.
// Thai text in these PDFs is often garbled, so only dates, amounts and English words are relied on.
import { isBankStatement } from '../bankStatement/parse'
import { isCardx, parseCardx } from './cardx'
import { isKrungsri, parseKrungsri } from './krungsri'
import { StatementError, type ParsedStatement, type StatementCard, type StatementLine } from './types'

export { KIND_LABEL, type ParsedStatement } from './types'

const satang = (text: string) => Math.round(Number(text.replace(/,/g, '')) * 100)
const baht = (s: number) => s / 100
const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

export function parseLines(lines: string[]): ParsedStatement {
  const text = lines.join('\n')
  // Before ttb, whose test is loose.
  if (isCardx(text)) return parseCardx(lines)
  if (isKrungsri(text)) return parseKrungsri(lines)
  if (/STATEMENT DATE \|/.test(text) && /UOB/.test(text)) return parseUob(lines)
  // A bank account statement can name other banks ("from TTB"): never let the loose ttb test take it.
  if (isBankStatement(text)) throw new StatementError('unknown_bank')
  if (lines.some((l) => TTB_ROW.test(normalizeThai(l))) || /\d{6}X{6}\d{4}/.test(text) || /ttb/i.test(text)) return parseTtb(lines)
  throw new StatementError('unknown_bank')
}

// ttb ------------------------------------------------------------------------

const THAI_MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const TTB_ROW = /^(\d{2} \S+ \d{2}) \| (\d{2} \S+ \d{2}) \| (.+?) \| (-?[\d,]+\.\d{2}) THB$/

/** "ํา" (nikhahit + sara aa) as one "ำ", so words can be matched. */
const normalizeThai = (s: string) => s.replace(/\u0E4D\u0E32/g, '\u0E33')

/** "10 ธ.ค. 69": a Buddhist-era year of two digits. */
function thaiDate(text: string): string | null {
  const m = /^(\d{1,2}) (\S+) (\d{2})$/.exec(text.trim())
  if (!m) return null
  // Garbled letters fall outside Thai and ASCII.
  const month = THAI_MONTHS.indexOf(m[2].replace(/[^\u0E00-\u0E7F.]/g, ''))
  if (month < 0) return null
  return iso(2500 + Number(m[3]) - 543, month + 1, Number(m[1]))
}

function ttbKind(description: string, amount: number): Pick<StatementLine, 'kind' | 'installment'> {
  const principal = /^(?:Cash Chill Chill via MIB|SC (?:IPP|IL) PRINCIPLE (\S+)) (\d{3})\/(\d{3})$/i.exec(description)
  if (principal) return { kind: 'installment', installment: { ref: principal[1], period: Number(principal[2]), of: Number(principal[3]), part: 'principal' } }
  if (amount < 0) return { kind: /payment/i.test(description) ? 'payment' : 'credit' }
  if (/^cash advance/i.test(description)) return { kind: 'cash_advance' }
  if (/interest/i.test(description)) return { kind: 'interest' }
  if (/\bfee\b|ค่าธรรมเนียม/i.test(description)) return { kind: 'fee' }
  return { kind: 'purchase' }
}

function parseTtb(raw: string[]): ParsedStatement {
  const lines = raw.map(normalizeThai)
  let last4 = ''
  let statementDate: string | null = null
  let dueDate: string | undefined
  let creditLimit: number | undefined
  let total: number | null = null
  let minimum: number | undefined
  const rows: StatementLine[] = []

  for (const line of lines) {
    const row = TTB_ROW.exec(line)
    if (row) {
      const txDate = thaiDate(row[1])
      const postDate = thaiDate(row[2])
      if (!txDate || !postDate) continue
      const description = row[3].trim()
      const amount = baht(satang(row[4]))
      const kind = ttbKind(description, amount)
      if (/^LOAN INSTALMENT INTEREST$/i.test(description)) {
        // Follows the principal of the same installment, booked the same day.
        const principal = rows.findLast((r) => r.installment?.part === 'principal' && r.postDate === postDate)
        rows.push({ txDate, postDate, description, amount, kind: 'installment', installment: principal?.installment && { ...principal.installment, part: 'interest' } })
      } else {
        rows.push({ txDate, postDate, description, amount, ...kind })
      }
      continue
    }
    last4 ||= /\d{6}X{6}(\d{4})/.exec(line)?.[1] ?? ''
    const cells = line.split(' | ')
    cells.forEach((cell, i) => {
      const next = cells[i + 1]
      if (next === undefined) return
      if (cell.includes('สรุปยอด')) statementDate ??= thaiDate(next)
      else if (cell.includes('ครบกำหนด')) dueDate ??= thaiDate(next) ?? undefined
      else if (cell.includes('วงเงินบัตร') && /^[\d,]+(\.\d{2})?$/.test(next)) creditLimit ??= baht(satang(next))
      else if (cell.includes('ยอดชำระขั') && /^[\d,]+\.\d{2}$/.test(next)) minimum ??= baht(satang(next))
      else if (cell.includes('ต้องชำระ') && /^[\d,]+\.\d{2}$/.test(next)) total ??= baht(satang(next))
    })
  }

  if (!rows.length) throw new StatementError('no_lines')
  const card: StatementCard = {
    last4,
    previousBalance: null,
    totalBalance: total ?? 0,
    minimumPayment: minimum,
    balanceChecks: null,
    lines: rows,
  }
  return { bank: 'ttb', statementDate: statementDate ?? rows[0].postDate, dueDate, creditLimit, cards: [card] }
}

// UOB ------------------------------------------------------------------------

const EN_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const UOB_ROW = /^(\d{2}) ([A-Z]{3}) \| (\d{2}) ([A-Z]{3}) \| (.+?)(?: \| ([A-Z]{3}) ([\d,]+\.\d{2}))? \| ([\d,]+\.\d{2})( CR)?$/
const UOB_CARD = /(\d{4}) \d{2}XX XXXX (\d{4})/
const UOB_PRODUCT = /^(UOB [A-Z][A-Z ]*?)(?: \| .*)?$/

function uobKind(description: string, amount: number): Pick<StatementLine, 'kind' | 'installment'> {
  const inst = /^(\S+) MONTHLY (PRIN|INT) (\d{2,3})\/(\d{2,3})$/.exec(description)
  if (inst) return { kind: 'installment', installment: { ref: inst[1], period: Number(inst[3]), of: Number(inst[4]), part: inst[2] === 'PRIN' ? 'principal' : 'interest' } }
  if (amount < 0) return { kind: /^PAYMENT/.test(description) ? 'payment' : 'credit' }
  if (/^CASH ADVANCE/.test(description)) return { kind: 'cash_advance' }
  if (/^INTEREST/.test(description)) return { kind: 'interest' }
  if (/\bFEE\b/.test(description)) return { kind: 'fee' }
  return { kind: 'purchase' }
}

function parseUob(lines: string[]): ParsedStatement {
  const header = (label: string) => lines.map((l) => new RegExp(`${label} \\| (.+)$`).exec(l)?.[1]).find(Boolean)
  const date = (text: string | undefined) => {
    const m = text && /^(\d{2}) ([A-Z]{3}) (\d{4})$/.exec(text.trim())
    return m ? { y: Number(m[3]), m: EN_MONTHS.indexOf(m[2]) + 1, d: Number(m[1]) } : null
  }
  const stmt = date(header('STATEMENT DATE'))
  if (!stmt || stmt.m < 1) throw new StatementError('unknown_bank')
  const due = date(header('PAYMENT DUE DATE'))
  const limitText = header('TOTAL CREDIT LINE')
  // Rows carry no year: a month after the statement's is from the year before.
  const rowDate = (d: string, mon: string) => {
    const m = EN_MONTHS.indexOf(mon) + 1
    return iso(m > stmt.m ? stmt.y - 1 : stmt.y, m, Number(d))
  }

  const minimums = new Map<string, number>()
  const cards: StatementCard[] = []
  let current: StatementCard | null = null

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    // Account summary: "card | total | minimum". Not the start of a card's rows.
    const summary = /^(\d{4}) \d{2}XX XXXX (\d{4}) \| ([\d,]+\.\d{2}) \| ([\d,]+\.\d{2})$/.exec(line)
    if (summary) {
      minimums.set(summary[2], baht(satang(summary[4])))
      continue
    }
    const product = UOB_PRODUCT.exec(line)
    if (product) {
      // A card's rows start with its name, its number and PREVIOUS BALANCE. The payment slip
      // at the end repeats the name and number without it.
      const near = lines.slice(i, i + 3)
      const number = near.map((l) => UOB_CARD.exec(l)).find(Boolean)
      const previous = near.map((l) => /^PREVIOUS BALANCE \| ([\d,]+\.\d{2})$/.exec(l)).find(Boolean)
      if (number && previous) {
        current = { last4: number[2], product: product[1].trim(), previousBalance: baht(satang(previous[1])), totalBalance: 0, balanceChecks: null, lines: [] }
        cards.push(current)
      }
      continue
    }
    if (!current) continue
    const total = /^TOTAL BALANCE(?: - .+)? \| ([\d,]+\.\d{2})$/.exec(line)
    if (total) {
      current.totalBalance = baht(satang(total[1]))
      current = null
      continue
    }
    const row = UOB_ROW.exec(line)
    if (!row) continue
    const description = row[5].trim()
    const amount = baht(satang(row[8]) * (row[9] ? -1 : 1))
    current.lines.push({
      txDate: rowDate(row[3], row[4]),
      postDate: rowDate(row[1], row[2]),
      description,
      amount,
      ...(row[6] ? { foreign: { currency: row[6], amount: baht(satang(row[7])) } } : {}),
      ...uobKind(description, amount),
    })
  }

  if (!cards.some((c) => c.lines.length)) throw new StatementError('no_lines')
  for (const c of cards) {
    c.minimumPayment = minimums.get(c.last4)
    if (c.previousBalance !== null) {
      const sum = c.lines.reduce((n, l) => n + Math.round(l.amount * 100), Math.round(c.previousBalance * 100))
      c.balanceChecks = sum === Math.round(c.totalBalance * 100)
    }
  }
  return {
    bank: 'uob',
    statementDate: iso(stmt.y, stmt.m, stmt.d),
    dueDate: due && due.m > 0 ? iso(due.y, due.m, due.d) : undefined,
    creditLimit: limitText && /^[\d,]+(\.\d{2})?$/.test(limitText) ? baht(satang(limitText)) : undefined,
    cards,
  }
}
