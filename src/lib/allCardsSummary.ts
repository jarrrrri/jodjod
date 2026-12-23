import type { Transaction } from '../types/database'
import { monthSpendSplit, stillToPay, type CycleView } from './billingCycle'
import { isSameMonth, round2 } from './calculators'
import { nextDueLabel } from './cycleText'

/**
 * View model of the "สรุปบัตรทุกใบ" page (JJ-54). Only picks, sorts and groups what JJ-50
 * (`billingCycle.ts`) already worked out: no money maths of its own.
 */

export interface CardMonthRow {
  view: CycleView
  /** This month's charges on the card + installment periods billed on its statement this month. */
  spend: number
}

export interface AllCardsSummary {
  /** The month shown is the current one: (ค), (ง) and "ยังไม่ตัดรอบบิล" only show then (JJ-50 answer c). */
  isCurrent: boolean
  /** (ก) Every card bill still to pay, now. */
  toPay: {
    total: number
    count: number
    firstDue: Date | null
    lastDue: Date | null
    /** The nearest bill (cards due that same day added up). */
    /** `label`: "ครบถัดไป {d mon}", or "ครบกำหนด {d mon}" when that date has passed (PO 23 Dec). */
    next: { date: Date; amount: number; label: string } | null
  }
  /** (ข) Spending of the month by how it leaves: `total` = "ใช้ไป" of the summary. */
  split: ReturnType<typeof monthSpendSplit>
  /** (ค) Cards with a bill, by due date. */
  bills: CycleView[]
  /** (ง) Every card, by next statement date. */
  nextStatements: CycleView[]
  /** (จ) Every card, most spent first, and the total of all of them. */
  perCard: CardMonthRow[]
  /** Card charges of the month whose card is gone (`card_id` null or unknown): one "บัตรที่ลบแล้ว" row, 0 when none. */
  deletedCards: number
  /** Sum of the rows: every card's `spend` + `deletedCards`. */
  perCardTotal: number
}

const byTime = (pick: (v: CycleView) => Date) => (a: CycleView, b: CycleView) => pick(a).getTime() - pick(b).getTime()

export function allCardsSummary(cycleViews: CycleView[], transactions: Transaction[], year: number, month: number, today: Date): AllCardsSummary {
  const owing = stillToPay(cycleViews, []).cards
  const next = owing.nextDue
  const split = monthSpendSplit(transactions, cycleViews, year, month, today)

  const perCard = cycleViews
    .map((view) => {
      const s = monthSpendSplit(
        transactions.filter((t) => t.card_id === view.card.id),
        [view],
        year,
        month,
        today,
      )
      return { view, spend: round2(s.billed + s.installments + s.unbilled) }
    })
    .sort((a, b) => b.spend - a.spend)
  // A deleted card's rows keep their history with `card_id` null: `monthSpendSplit` counts them as billed.
  const known = new Set(cycleViews.map((v) => v.card.id))
  const deletedCards = monthSpendSplit(
    transactions.filter((t) => t.payment_method === 'CREDIT_CARD' && !(t.card_id && known.has(t.card_id))),
    [],
    year,
    month,
    today,
  ).billed

  return {
    isCurrent: isSameMonth(new Date(year, month, 1), today),
    toPay: {
      total: owing.total,
      count: owing.count,
      firstDue: owing.nextDue,
      lastDue: owing.lastDue,
      next: next
        ? {
            date: next,
            label: nextDueLabel(next, today),
            amount: stillToPay(
              cycleViews.filter((v) => v.dueDate.getTime() === next.getTime()),
              [],
            ).cards.total,
          }
        : null,
    },
    split,
    bills: cycleViews.filter((v) => v.state !== 'noBill').sort(byTime((v) => v.dueDate)),
    nextStatements: [...cycleViews].sort(byTime((v) => v.nextStatementDate)),
    perCard,
    deletedCards,
    perCardTotal: round2(perCard.reduce((sum, r) => sum + r.spend, 0) + deletedCards),
  }
}
