// KBank (Kasikornbank) savings account statement, English or Thai copy.
// Row: "DD-MM-YY | HH:MM type | amount | balance channel | details". Time and type share the 2nd
// cell; balance and channel share the 4th. Long details wrap onto lines without a date.
import { StatementError } from '../statement/types'
import { AMOUNT, buildLines, iso, last4, normalizeThai, readPeriod, rowYear, satang, type RawRow, type Totals } from './shared'
import type { ParsedBankStatement } from './types'

export const isKbank = (text: string) => /KBPDF-|K-Contact Center/.test(text)

const DATE = String.raw`(\d{2})-(\d{2})-(\d{2})`
const ROW = new RegExp(String.raw`^${DATE} \| (\d{2}:\d{2}) (.+?) \| (${AMOUNT}) \| (${AMOUNT})(?: (.*))?$`)
const OPENING = new RegExp(String.raw`^${DATE} \| (?:Beginning Balance|ยอดยกมา) \| (${AMOUNT})$`, 'i')
/** Any other line starting with a date: not a row we know, and not part of the row above. */
const DATED = new RegExp(String.raw`^${DATE} \|`)
const HOLDER = /^(?:Account|ชื่อบัญชี) (.+?) \| (?:Reference Code|เลขที่อ้างอิง)/
const ACCOUNT = /(?:Account Number|เลขที่บัญชีเงินฝาก) (\d{3}-\d-\d{5}-\d)/
const PERIOD = /^(?:Period|รอบระหว่างวันที่) \|/
const CLOSING = new RegExp(String.raw`^(?:Ending Balance|ยอดยกไป) \| (${AMOUNT})`)
const WITHDRAWAL = new RegExp(String.raw`^(?:Total Withdrawal|รวมถอนเงิน) (\d+) (?:Items?|รายการ) \| (${AMOUNT})`, 'i')
const DEPOSIT = new RegExp(String.raw`^(?:Total Deposit|รวมฝากเงิน) (\d+) (?:Items?|รายการ) \| (${AMOUNT})`, 'i')
/** Bottom of a page, or the top of the next one: no row continues past these. */
const PAGE_EDGE = /^KBPDF-|For more information|สอบถามข้อมูล|^Issued by|^ออกโดย|PAGE\/OF|^หน้าที่|^Ref\. No\.|^ที่ DD\./i

const IN_TYPES = new Set(['transfer deposit', 'รับโอนเงิน'])
const INTEREST_TYPES = new Set(['interest deposit', 'รับดอกเบี้ยเงินฝาก'])
const OUT_TYPES = new Set(['transfer withdrawal', 'payment', 'direct debit', 'โอนเงิน', 'ชำระเงิน', 'หักบัญชี'])

interface Pending extends Omit<RawRow, 'description'> {
  type: string
  channel: string
  details: string
}

export function parseKbank(raw: string[]): ParsedBankStatement {
  const lines = raw.map(normalizeThai)
  const period = readPeriod(lines.find((l) => PERIOD.test(l)) ?? '')
  let account = ''
  let holderName: string | undefined
  let opening: number | null = null
  let closing: number | null = null
  const totals: Totals = {}
  const rows: Pending[] = []
  /** The row the next undated line belongs to. */
  let current: Pending | null = null

  for (const line of lines) {
    const row = ROW.exec(line)
    if (row) {
      const [, d, m, y, time, typeText, amount, balance, rest = ''] = row
      const type = typeText.trim()
      const cut = rest.indexOf(' | ')
      const lower = type.toLowerCase()
      current = {
        date: iso(rowYear(y, period), Number(m), Number(d)),
        time,
        type,
        channel: (cut < 0 ? rest : rest.slice(0, cut)).trim(),
        details: cut < 0 ? '' : rest.slice(cut + 3).trim(),
        amount: Math.abs(satang(amount)),
        balance: satang(balance),
        hint: IN_TYPES.has(lower) || INTEREST_TYPES.has(lower) ? 'in' : OUT_TYPES.has(lower) ? 'out' : undefined,
        interest: INTEREST_TYPES.has(lower),
      }
      rows.push(current)
      continue
    }
    const open = OPENING.exec(line)
    if (open) {
      // Later pages may repeat it: only the first one is the opening balance.
      opening ??= satang(open[4])
      current = null
      continue
    }
    const header = matchHeader(line)
    if (header || PAGE_EDGE.test(line) || DATED.test(line)) {
      current = null
      continue
    }
    if (current) current.details = line === '+' ? current.details + line : `${current.details} ${line}`.trim()
  }

  function matchHeader(line: string): boolean {
    const holder = HOLDER.exec(line)
    if (holder) {
      holderName ??= holder[1].trim()
      return true
    }
    const acc = ACCOUNT.exec(line)
    if (acc) {
      account ||= acc[1]
      return true
    }
    if (PERIOD.test(line)) return true
    const close = CLOSING.exec(line)
    if (close) {
      closing ??= satang(close[1])
      return true
    }
    const out = WITHDRAWAL.exec(line)
    if (out) {
      totals.outCount = Number(out[1])
      totals.out = satang(out[2])
      return true
    }
    const dep = DEPOSIT.exec(line)
    if (dep) {
      totals.inCount = Number(dep[1])
      totals.in = satang(dep[2])
      return true
    }
    return false
  }

  // No savings account number: another KBank document (a card statement, say).
  if (!account) throw new StatementError('unknown_bank')
  if (opening === null || closing === null || !period) throw new StatementError('no_lines')
  const raws: RawRow[] = rows.map(({ type, channel, details, ...r }) => ({
    ...r,
    // "+" is the bank's mark for a cut name.
    description: [type, channel, details.replace(/\s*\+$/, '')].filter(Boolean).join(' · '),
  }))
  const { lines: bankLines, balanceChecks } = buildLines(raws, opening, closing, totals)
  return {
    bank: 'kbank',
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
