import type { CycleView } from './billingCycle'
import { stillToPay } from './billingCycle'
import { round2 } from './calculators'
import { baht } from './format'
import type { LoanView } from './loans'

/**
 * Wording of the card billing cycle (JJ-51), shared by the carousel and card detail so both show
 * the same thing. No money maths here: every number comes from `cycleView` (JJ-50).
 */

/** ฿1,234.50 with satang always, as printed on a statement. */
export const bahtExact = (n: number) =>
  `${n < 0 ? '-' : ''}฿${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/** An amount of the latest bill: exact from a statement, as typed, or an estimate with `~` (money rule 4). */
export function billAmount(view: Pick<CycleView, 'exactSource'>, n: number) {
  if (view.exactSource === 'statement') return bahtExact(n)
  if (view.exactSource === 'typed') return baht(n)
  return `~${baht(n)}`
}

/** Spending this cycle is always an estimate. */
export const estimate = (n: number) => `~${baht(n)}`

/** What the card in the carousel shows instead of its balance. */
export function carouselLabel(view: CycleView) {
  if (view.state === 'noBill') return 'ยังไม่มีบิล'
  if (view.state === 'paid') return 'จ่ายครบแล้ว'
  return `จ่าย ${billAmount(view, view.due)}`
}

/** "อีก 3 วัน" · "วันนี้" · "ครบกำหนดไปแล้ว 2 วัน" (grey, money rule 5); nothing when there is nothing left to pay. */
export function dueCountdown(view: Pick<CycleView, 'state' | 'dueIn'>) {
  if (view.state === 'noBill' || view.state === 'paid') return ''
  if (view.state === 'overdue') return `ครบกำหนดไปแล้ว ${Math.max(1, -view.dueIn)} วัน`
  return view.dueIn === 0 ? 'วันนี้' : `อีก ${view.dueIn} วัน`
}

/**
 * Top box of the cards tab, "บิลที่ยังต้องจ่าย (บัตร + สินเชื่อ)": every unpaid card bill plus loan
 * installments not paid this month, and the nearest of their due dates.
 */
export function billsToPay(cycleViews: CycleView[], loans: LoanView[]) {
  const toPay = stillToPay(cycleViews, loans)
  const dates = [...(toPay.cards.nextDue ? [toPay.cards.nextDue] : []), ...loans.filter((l) => l.due > 0).map((l) => l.dueDate)]
  return {
    total: round2(toPay.cards.total + toPay.loans.total),
    cards: toPay.cards.total,
    loans: toPay.loans.total,
    nextDue: dates.length ? new Date(Math.min(...dates.map((d) => d.getTime()))) : null,
  }
}
