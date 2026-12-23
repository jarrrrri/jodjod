import type { Transaction } from '../types/database'
import { monthSpendSplit, type CycleView, type stillToPay } from './billingCycle'
import { isSameMonth, monthSummary, round2 } from './calculators'
import { nextDueLabel } from './cycleText'
import { baht } from './format'
import type { LoanView } from './loans'

/**
 * Top card of the monthly summary (JJ-53): three boxes, the spending split and the subtitle of the
 * "สรุปบัตรทุกใบ" button. Screens only render what this returns.
 */

/** R0b: no card, no loan · R0c: cards, no loan · R0: a loan (with or without cards). */
export type SummaryCase = 'save' | 'cards' | 'debt'

export const BOX3_LABEL: Record<SummaryCase, string> = {
  save: 'เก็บเงิน',
  cards: 'จ่ายบัตร + เก็บ',
  debt: 'จ่ายหนี้ + เก็บ',
}

export interface SplitPart {
  key: 'cash' | 'card' | 'unbilled'
  label: string
  value: number
  /** Not billed yet, so an estimate (`~`). */
  approx: boolean
  /** Share of ใช้ไป, 0 to 100. */
  percent: number
}

export function summaryCase(hasCards: boolean, hasLoans: boolean): SummaryCase {
  return hasLoans ? 'debt' : hasCards ? 'cards' : 'save'
}

/**
 * `toCome` is income expected later this month (`useIncomeToCome`); shown as "รอเข้า" for the
 * current month only and never added into เงินเข้า.
 */
export function summaryTop(
  transactions: Transaction[],
  cycleViews: CycleView[],
  loans: LoanView[],
  year: number,
  month: number,
  today: Date,
  toCome = 0,
) {
  const summary = monthSummary(transactions, year, month, today)
  const split = monthSpendSplit(transactions, cycleViews, year, month, today)
  const current = isSameMonth(new Date(year, month, 1), today)
  const hasCards = cycleViews.length > 0
  // A loan paid off this month still counts: its payment is in box 3.
  const hasLoans = loans.some((l) => !l.closed) || summary.loanPaid > 0
  const kind = summaryCase(hasCards, hasLoans)
  const saved = Math.max(0, summary.transferred)

  const share = (n: number) => (split.total > 0 ? (n / split.total) * 100 : 0)
  const parts: SplitPart[] = [
    { key: 'cash', label: 'จ่ายสด/โอน', value: split.cash, approx: false, percent: share(split.cash) },
    { key: 'card', label: 'รูดบัตร', value: round2(split.billed + split.installments), approx: false, percent: share(split.billed + split.installments) },
  ]
  // PO answer c: past months have no "ยังไม่ตัดรอบบิล". It counts this calendar month's charges only,
  // so it is less than the sum of the cards' 🛒 ยอดรูดรอบนี้ when a cycle started last month (rule 8
  // holds per calendar month; PO decision on JJ-53).
  if (current) parts.push({ key: 'unbilled', label: 'ยังไม่ตัดรอบบิล', value: split.unbilled, approx: true, percent: share(split.unbilled) })

  return {
    kind,
    /** INCOME rows of the month only. */
    income: summary.income,
    toCome: current ? Math.max(0, toCome) : 0,
    /** "ใช้ไป" = `monthSpendSplit.total`. */
    spent: split.total,
    split,
    parts,
    box3: {
      label: BOX3_LABEL[kind],
      value: round2(summary.cardPaid + summary.loanPaid + saved),
      cardPaid: summary.cardPaid,
      loanPaid: summary.loanPaid,
      saved,
    },
    /** Split bar and "สรุปบัตรทุกใบ" only when there are cards (loan-only is case 3 without them). */
    showCards: hasCards,
    /** Days and categories for the calendar and the pie. */
    summary,
  }
}

/** "จ่ายสด/โอน ฿5,000 · รูดบัตร ฿700 · ยังไม่ตัดรอบบิล ~฿4,700" */
export const splitText = (parts: SplitPart[]) => parts.map((p) => `${p.label} ${p.approx ? '~' : ''}${baht(p.value)}`).join(' · ')

/** Subtitle of the "สรุปบัตรทุกใบ" button. A past nearest due date reads "ครบกำหนด" (PO 23 Dec, as in the cards tab). */
export function cardsButtonSubtitle(cards: ReturnType<typeof stillToPay>['cards'], today: Date) {
  return cards.total > 0 && cards.nextDue ? `บิลที่ยังต้องจ่าย ${baht(cards.total)} · ${nextDueLabel(cards.nextDue, today)}` : 'ไม่มีบิลที่ยังต้องจ่าย'
}
