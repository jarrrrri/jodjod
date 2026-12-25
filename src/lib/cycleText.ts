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
 * The card detail's limit box like a bank app (JJ-152): วงเงิน / ใช้ไป / วงเงินคงเหลือ, all from the
 * same figures as `freeLimit` (each card's `limitUsed`), so the bar and "วงเงินคงเหลือ" always agree.
 * `parts` is the card's `limitParts` (JJ-151), never recomputed here. `pool` missing: the card alone.
 */
export function limitBar(card: CardView, pool: LimitPool | undefined, cycleViews: CycleView[]) {
  const own: LimitPool = pool ?? { limit: card.credit_limit, owed: card.owed, cards: [card] }
  const { limit, used, free } = freeLimit(own, cycleViews)
  const shared = own.cards.length > 1
  const view = cycleViews.find((v) => v.card.id === card.id)
  // The limit side of the card (JJ-151): typed "used" when there is one, never the bill alone.
  const normal = Math.max(0, card.usedNormal)
  const installments = card.instRemain
  const ownUsed = view?.limitUsed ?? round2(normal + installments)
  const parts = view?.limitParts ?? { bill: 0, spending: normal, installments }
  const ids = new Set(own.cards.map((c) => c.id))
  const others = cycleViews.filter((v) => v.card.id !== card.id && ids.has(v.card.id))
  const othersUsed = round2(others.reduce((n, v) => n + v.limitUsed, 0))
  const pct = (n: number) => (limit > 0 ? (n / limit) * 100 : 0)
  // Each piece is cut at what is left of the limit and of this card's own used, so a conflict or an
  // over-limit card never draws past the end.
  let left = Math.min(limit, ownUsed)
  const take = (n: number) => {
    const t = Math.min(Math.max(0, left), Math.max(0, n))
    left -= t
    return t
  }
  const barBill = take(parts.bill)
  const barSpending = take(parts.spending)
  const barInst = take(parts.installments)
  left = Math.max(0, limit - barBill - barSpending - barInst)
  const barOthers = take(othersUsed)
  return {
    limit,
    shared,
    count: own.cards.length,
    normal,
    installments,
    ownUsed,
    parts,
    others: others.map((v) => ({ id: v.card.id, name: v.card.card_name, used: v.limitUsed })),
    othersUsed,
    used,
    free,
    bar: { bill: pct(barBill), spending: pct(barSpending), installments: pct(barInst), others: pct(barOthers), normal: pct(barBill + barSpending) },
  }
}
