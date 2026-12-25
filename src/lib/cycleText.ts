import type { CycleView } from './billingCycle'
import { freeLimit, stillToPay } from './billingCycle'
import { daysUntil, round2, type CardView, type LimitPool } from './calculators'
import { baht, dayMonth } from './format'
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
  if (view.exactSource === 'statement' || view.exactSource === 'edited') return bahtExact(n)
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

/**
 * Date line of the top box: "ครบถัดไป 23 ธ.ค." for today or later, "ครบกำหนด 23 ธ.ค." when the
 * nearest due date has already passed (an overdue card or loan; PO, JJ-51). '' with no date.
 */
export function nextDueLabel(nextDue: Date | null, today: Date) {
  if (!nextDue) return ''
  return `${daysUntil(nextDue, today) < 0 ? 'ครบกำหนด' : 'ครบถัดไป'} ${dayMonth(nextDue)}`
}

/**
 * The card detail's limit line and bar, all from the same figures as `freeLimit` (each card's
 * `limitUsed`), so the bar and "วงเงินว่าง" always agree. `pool` missing: the card alone.
 */
export function limitBar(card: CardView, pool: LimitPool | undefined, cycleViews: CycleView[]) {
  const own: LimitPool = pool ?? { limit: card.credit_limit, owed: card.owed, cards: [card] }
  const { limit, free } = freeLimit(own, cycleViews)
  const shared = own.cards.length > 1
  // The limit side of the card (JJ-151): typed "used" when there is one, never the bill alone.
  const normal = Math.max(0, card.usedNormal)
  const installments = card.instRemain
  const ids = new Set(own.cards.map((c) => c.id))
  const others = cycleViews.filter((v) => v.card.id !== card.id && ids.has(v.card.id))
  const othersUsed = round2(others.reduce((n, v) => n + v.limitUsed, 0))
  const pct = (n: number) => (limit > 0 ? (n / limit) * 100 : 0)
  const barNormal = Math.min(limit, normal)
  const barInst = Math.min(Math.max(0, limit - barNormal), installments)
  const barOthers = Math.min(Math.max(0, limit - barNormal - barInst), othersUsed)
  return {
    limit,
    shared,
    normal,
    installments,
    others: others.map((v) => ({ id: v.card.id, name: v.card.card_name, used: v.limitUsed })),
    othersUsed,
    free,
    bar: { normal: pct(barNormal), installments: pct(barInst), others: pct(barOthers) },
  }
}
