// SCB savings account statement (Thai template; the English labels it carries are accepted too).
// Row: "DD/MM/YY HH:MM | code | channel | amount | balance description". The balance and the
// description share one cell. Rows carry a two-digit CE year; the header period a four-digit one.
import { StatementError } from '../statement/types'
import { AMOUNT, buildLines, last4, normalizeThai, readPeriod, rowYear, satang, iso, type RawRow, type Totals } from './shared'
import type { ParsedBankStatement } from './types'

/** The bank's name alone could also be on an SCB card statement: a savings statement brings its balance forward. */
export const isScb = (text: string) => /STATEMENT OF SAVING ACCOUNT/i.test(text) || (/THE SIAM COMMERCIAL BANK/i.test(text) && /BALANCE BROUGHT FORWARD/i.test(text))

const ROW = new RegExp(String.raw`^(\d{2})/(\d{2})/(\d{2}) (\d{2}:\d{2}) \| ([^|]+?) \| ([^|]+?) \| (${AMOUNT}) \| (${AMOUNT})(?: (.*))?$`)
const OPENING = new RegExp(String.raw`BALANCE BROUGHT FORWARD\)? \| (${AMOUNT})`, 'i')
const ACCOUNT = /(?:เลขที่บัญชี|Account No\.?) \| (\d{3}-\d{6}-\d)/i
const HOLDER = /^(?:ชื่อ - สกุล|Name) \| (.+)$/
const DEBIT = new RegExp(String.raw`TOTAL AMOUNTS \(Debit\) \| (${AMOUNT})`, 'i')
const CREDIT = new RegExp(String.raw`TOTAL AMOUNTS \(Credit\) \| (${AMOUNT})`, 'i')
const ITEMS = /TOTAL ITEMS \| (\d+) \| (\d+)/i

export function parseScb(raw: string[]): ParsedBankStatement {
  const lines = raw.map(normalizeThai)
  let account = ''
  let holderName: string | undefined
  const period = readPeriod(lines.find((l) => /^(?:วันที่|Date) \|/.test(l) && readPeriod(l)) ?? '')
  let opening: number | null = null
  const totals: Totals = {}
  const rows: RawRow[] = []

  for (const line of lines) {
    const row = ROW.exec(line)
    if (row) {
      const [, d, m, y, time, code, , amount, balance, description = ''] = row
      rows.push({
        date: iso(rowYear(y, period), Number(m), Number(d)),
        time,
        description: description.trim(),
        amount: Math.abs(satang(amount)),
        balance: satang(balance),
        // X1 in, X2 out in the samples.
        hint: code === 'X1' ? 'in' : code === 'X2' ? 'out' : undefined,
        interest: /ดอกเบี้ย|interest/i.test(description),
      })
      continue
    }
    // On a second page the brought-forward line may repeat: only the first one is the opening.
    const open = OPENING.exec(line)
    if (open) {
      opening ??= satang(open[1])
      continue
    }
    account ||= ACCOUNT.exec(line)?.[1] ?? ''
    holderName ??= HOLDER.exec(line)?.[1].trim()
    const debit = DEBIT.exec(line)
    if (debit) totals.out = satang(debit[1])
    const credit = CREDIT.exec(line)
    if (credit) totals.in = satang(credit[1])
    const items = ITEMS.exec(line)
    if (items) {
      totals.outCount = Number(items[1])
      totals.inCount = Number(items[2])
    }
  }

  // No account number: not the savings template this reads.
  if (!account) throw new StatementError('unknown_bank')
  if (opening === null || !period) throw new StatementError('no_lines')
  // The closing balance is not printed: the last row's balance, checked against the totals.
  const closing = rows.length ? rows[rows.length - 1].balance : opening
  const { lines: bankLines, balanceChecks } = buildLines(rows, opening, closing, totals)
  return {
    bank: 'scb',
    accountLast4: last4(account),
    ...(holderName ? { holderName } : {}),
    periodFrom: period.from,
    periodTo: period.to,
    openingBalance: opening / 100,
    closingBalance: closing / 100,
    lines: bankLines,
    balanceChecks,
  }
}
