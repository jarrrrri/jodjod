// Pieces both bank parsers use. All money is worked in satang (integers).
import type { BankLine, BankLineKind } from './types'

export const AMOUNT = String.raw`-?[\d,]+\.\d{2}`

export const satang = (text: string) => Math.round(Number(text.replace(/,/g, '')) * 100)
export const baht = (s: number) => s / 100
export const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`

/** "ํา" (nikhahit + sara aa) as one "ำ", so words can be matched. */
export const normalizeThai = (s: string) => s.replace(/\u0E4D\u0E32/g, '\u0E33')

/** The last four digits of an account number such as 123-456789-0. */
export const last4 = (account: string) => account.replace(/\D/g, '').slice(-4)

/**
 * "01/12/2026 - 15/12/2026" (CE; a Buddhist-era year is turned into CE). `century` is what a
 * two-digit row year is added to.
 */
export function readPeriod(text: string): { from: string; to: string; century: number; buddhist: boolean } | null {
  const m = /(\d{2})\/(\d{2})\/(\d{4})\s*-\s*(\d{2})\/(\d{2})\/(\d{4})/.exec(text)
  if (!m) return null
  const buddhist = Number(m[3]) > 2400
  const ce = (y: string) => Number(y) - (buddhist ? 543 : 0)
  return { from: iso(ce(m[3]), Number(m[2]), Number(m[1])), to: iso(ce(m[6]), Number(m[5]), Number(m[4])), century: Math.floor(Number(m[3]) / 100) * 100, buddhist }
}

/** A two-digit row year in the same era as the header period. */
export function rowYear(yy: string, period: { century: number; buddhist: boolean } | null): number {
  return (period?.century ?? 2000) + Number(yy) - (period?.buddhist ? 543 : 0)
}

export interface RawRow {
  date: string
  time?: string
  description: string
  /** Unsigned, satang. */
  amount: number
  /** Satang, after this row. */
  balance: number
  /** What the bank's own code or words say, when they say it. Only a cross-check. */
  hint?: 'in' | 'out'
  interest?: boolean
}

export interface Totals {
  /** Satang. */
  in?: number
  out?: number
  inCount?: number
  outCount?: number
}

/**
 * Signs each row from the running balance: balance − previous balance must be +amount (in) or
 * −amount (out), to the satang. Previous balance of the first row is the opening balance.
 */
export function buildLines(rows: RawRow[], opening: number, closing: number, totals: Totals): { lines: BankLine[]; balanceChecks: boolean } {
  let ok = true
  let previous = opening
  let ins = 0
  let outs = 0
  let inCount = 0
  let outCount = 0
  const lines = rows.map((r): BankLine => {
    const change = r.balance - previous
    let direction: 'in' | 'out'
    if (r.amount !== 0 && change === r.amount) direction = 'in'
    else if (r.amount !== 0 && change === -r.amount) direction = 'out'
    else {
      ok = false
      direction = r.hint ?? (change >= 0 ? 'in' : 'out')
    }
    if (r.hint && r.hint !== direction) ok = false
    previous = r.balance
    if (direction === 'in') {
      ins += r.amount
      inCount++
    } else {
      outs += r.amount
      outCount++
    }
    const signed = direction === 'in' ? r.amount : -r.amount
    const kind: BankLineKind = direction === 'in' ? (r.interest ? 'interest' : 'in') : 'out'
    return {
      date: r.date,
      ...(r.time ? { time: r.time } : {}),
      description: r.description,
      amount: baht(signed),
      balance: baht(r.balance),
      kind,
      key: `${r.date}|${r.time ?? ''}|${signed}|${r.balance}`,
    }
  })
  if (opening + ins - outs !== closing) ok = false
  if (rows.length && previous !== closing) ok = false
  // Both banks print the totals: a missing one means the file wasn't read as expected.
  if (totals.in !== ins || totals.out !== outs) ok = false
  if (totals.inCount !== undefined && totals.inCount !== inCount) ok = false
  if (totals.outCount !== undefined && totals.outCount !== outCount) ok = false
  return { lines, balanceChecks: ok }
}
