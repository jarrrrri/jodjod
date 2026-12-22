// CardX (the cards SCB used to issue). Dates are D/M/Y with a two-digit Christian-era year, and
// rows run post date first. Money coming in carries no minus sign or CR: it is told by its name.
import { StatementError, type LineKind, type StatementCard, type StatementLine } from './types'
import type { ParsedStatement } from './parse'

export const isCardx = (text: string) => /CardX CREDIT CARD STATEMENT/i.test(text)

const AMOUNT = String.raw`\(?-?[\d,]+\.\d{2}\)?(?: ?CR)?`
const CARD = /^(\d{4}) \d{2}XX XXXX (\d{4})$/
const SUMMARY = new RegExp(String.raw`^(\d{2})/(\d{2})/(\d{2}) \| (${AMOUNT}) \| (${AMOUNT}) \| (\d{2})/(\d{2})/(\d{2})$`)
const ROW = new RegExp(String.raw`^(\d{2})/(\d{2}) \| (\d{2})/(\d{2}) \| (.+?)(?: \| ([A-Z]{3})(?: \| | )([\d,]+\.\d{2}))?(?: \| (\d{3})/(\d{3}))? \| (${AMOUNT})$`)
const PERIOD = /^(.+?) (\d{3})\/(\d{3})$/

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

/** Satang, signed: "(1,234.00)", "-1,234.00" and "1,234.00 CR" are all money owed back. */
function signed(text: string): number {
  const negative = /^\(.*\)$|^-|CR$/.test(text.trim())
  const n = Math.round(Number(text.replace(/[(),\-\sCR]/g, '')) * 100)
  return negative ? -n : n
}

const isPayment = (d: string) => /^Payment received/i.test(d)
const isCredit = (d: string) => /^REFUND\b|Rebate|^REVERSAL/i.test(d)

function kindOf(description: string, amount: number): LineKind {
  if (isPayment(description)) return 'payment'
  if (isCredit(description) || amount < 0) return 'credit'
  if (/^Cash Adv Fee/i.test(description)) return 'fee'
  if (/^Cash Adv/i.test(description)) return 'cash_advance'
  if (/INTEREST/i.test(description)) return 'interest'
  if (/\bFEE\b/i.test(description)) return 'fee'
  return 'purchase'
}

export function parseCardx(lines: string[]): ParsedStatement {
  let last4 = ''
  let product: string | undefined
  let creditLimit: number | undefined
  let summary: RegExpExecArray | null = null
  let closingSeen = false
  let started = false
  let previous: number | null = null
  let total: number | null = null
  const rows: StatementLine[] = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (!last4 && /CARD NUMBER \| CARD TYPE \| TOTAL CREDIT LIMIT/.test(line)) {
      // Only the card in the header: the payment slip has a reference number that looks the same.
      // A few lines of other text can sit between the header and the card's row.
      for (const next of lines.slice(i + 1, i + 6)) {
        if (/CLOSING DATE/.test(next)) break
        const cells = next.split(' | ')
        const card = CARD.exec(cells[0] ?? '')
        if (!card) continue
        last4 = card[2]
        product = cells[1]?.trim() || undefined
        const limit = cells.at(-1)
        if (cells.length > 2 && limit && /^[\d,]+(\.\d{2})?$/.test(limit)) creditLimit = Math.round(Number(limit.replace(/,/g, '')) * 100) / 100
        break
      }
      continue
    }
    if (/CLOSING DATE/.test(line)) closingSeen = true
    if (closingSeen && !summary) {
      summary = SUMMARY.exec(line)
      if (summary) continue
    }
    if (!started) {
      // Rows start here. Without an amount we can read, the file still imports, unchecked.
      if (/^PREVIOUS BALANCE\b/.test(line)) {
        started = true
        const prev = new RegExp(String.raw`^PREVIOUS BALANCE \| (${AMOUNT})$`).exec(line)
        if (prev) previous = signed(prev[1])
      }
      continue
    }
    if (total !== null) continue
    const end = new RegExp(String.raw`^TOTAL BALANCE \| (${AMOUNT})$`).exec(line)
    if (end) {
      total = signed(end[1])
      continue
    }
    const row = ROW.exec(line)
    if (row) rows.push(rowOf(row))
  }

  // A CardX file, but not one we can read rows from.
  if (!summary) throw new StatementError('no_lines')
  const stmt = { y: 2000 + Number(summary[3]), m: Number(summary[2]), d: Number(summary[1]) }
  // Rows carry no year: a month after the statement's is from the year before.
  const rowDate = (d: string, m: string) => iso(Number(m) > stmt.m ? stmt.y - 1 : stmt.y, Number(m), Number(d))
  for (const r of rows) {
    r.txDate = rowDate(...(r.txDate.split('/') as [string, string]))
    r.postDate = rowDate(...(r.postDate.split('/') as [string, string]))
  }

  if (!rows.length) throw new StatementError('no_lines')
  const totalBalance = (total ?? signed(summary[4])) / 100
  const card: StatementCard = {
    last4,
    product,
    previousBalance: previous === null ? null : previous / 100,
    totalBalance,
    minimumPayment: signed(summary[5]) / 100,
    balanceChecks: previous === null || total === null ? null : rows.reduce((n, r) => n + Math.round(r.amount * 100), previous) === total,
    lines: rows,
  }
  return {
    bank: 'cardx',
    statementDate: iso(stmt.y, stmt.m, stmt.d),
    dueDate: iso(2000 + Number(summary[8]), Number(summary[7]), Number(summary[6])),
    creditLimit,
    cards: [card],
  }
}

/** Dates are left as "DD/MM" here and given a year once the statement date is known. */
function rowOf(row: RegExpExecArray): StatementLine {
  let description = row[5].trim()
  const interest = /^IPP Interest\b/i.test(description)
  // The principal's period has a column of its own; the interest's is part of its name. A shop
  // whose name ends in "101/202" is not an installment.
  const found = interest ? PERIOD.exec(description)?.slice(2) : row[8] ? [row[8], row[9]] : undefined
  let period = found ? { period: Number(found[0]), of: Number(found[1]) } : null
  if (period && !(period.period >= 1 && period.period <= period.of)) {
    if (!interest) description = `${description} ${row[8]}/${row[9]}`
    period = null
  }
  let s = signed(row[10])
  if (s > 0 && (isPayment(description) || isCredit(description))) s = -s
  const amount = s / 100
  const base = {
    txDate: `${row[3]}/${row[4]}`,
    postDate: `${row[1]}/${row[2]}`,
    description,
    amount,
    ...(row[6] ? { foreign: { currency: row[6], amount: Math.round(Number(row[7].replace(/,/g, '')) * 100) / 100 } } : {}),
  }
  // "IPP Interest 008/010" carries the period of its plan, and is booked the same day as the
  // principal with that period: two plans with the same name keep apart by period.
  if (period && amount > 0) return { ...base, kind: 'installment', installment: { ...period, part: interest ? 'interest' : 'principal' } }
  return { ...base, kind: kindOf(description, amount) }
}

