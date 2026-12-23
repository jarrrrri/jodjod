import type { CycleView } from '../../lib/billingCycle'
import { baht, dayMonth, MONTHS_SHORT } from '../../lib/format'
import type { Transaction } from '../../types/database'

/** Days before the due date the chat starts asking "paid the bill?". */
export const ASK_DAYS = 3

/** "~฿25,800" or "~−฿1,200": "เหลือใช้ได้" in whole baht, always an estimate. */
export function leftLabel(value: number) {
  const whole = Math.round(value)
  return `~${whole < 0 ? '−' : ''}${baht(Math.abs(whole))}`
}

/** A bill amount: exact when it is from a statement or typed, else with `~`. */
export const billAmount = (view: Pick<CycleView, 'exact'>, amount: number) => `${view.exact ? '' : '~'}${baht(amount)}`

/**
 * The bill to ask about: still owing and due within `ASK_DAYS` days, or past its due date (until the
 * next statement date, when the cycle moves on). The nearest due date first, one at a time.
 */
export function billToAsk(views: CycleView[]): CycleView | undefined {
  return views.filter((v) => v.due > 0 && v.dueIn <= ASK_DAYS).sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime())[0]
}

/** "บิล A ~฿10,000 ครบ 23 ธ.ค. (อีก 3 วัน) จ่ายแล้วหรือยัง?"; past due: "(ครบไปเมื่อ 23 ธ.ค.)", neutral. */
export function askText(view: CycleView) {
  const date = dayMonth(view.dueDate)
  const when = view.dueIn < 0 ? `(ครบไปเมื่อ ${date})` : `ครบ ${date} (${view.dueIn === 0 ? 'วันนี้' : `อีก ${view.dueIn} วัน`})`
  return `บิล ${view.card.card_name} ${billAmount(view, view.due)} ${when} จ่ายแล้วหรือยัง?`
}

/**
 * The green line under a bill payment that left nothing of the latest bill to pay: only under the
 * latest payment of the cycle, so an earlier part-payment doesn't say it too.
 */
export function paidInFullLine(payment: Transaction, views: CycleView[], transactions: Transaction[]): string | null {
  const view = views.find((v) => v.card.id === payment.card_id)
  if (!view || view.bill <= 0 || view.due > 0) return null
  const inCycle = (t: Transaction) => {
    const d = new Date(t.tx_date)
    return new Date(d.getFullYear(), d.getMonth(), d.getDate()) > view.statementDate
  }
  if (!inCycle(payment)) return null
  const latest = transactions
    .filter((t) => t.type === 'CARD_BILL_PAYMENT' && t.card_id === view.card.id && inCycle(t))
    .reduce<Transaction | undefined>((last, t) => (!last || t.tx_date >= last.tx_date ? t : last), undefined)
  if (latest?.id !== payment.id) return null
  return `บิล ${MONTHS_SHORT[view.statementDate.getMonth()]} จ่ายครบแล้ว · ยอดรูดรอบนี้ ~${baht(view.cycleSpend)} ยังไม่ต้องจ่าย`
}
