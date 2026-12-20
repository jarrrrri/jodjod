import type { NewTransaction, Subscription, Transaction } from '../types/database'
import { dayInMonth, isSameMonth } from './calculators'
import { dateInput } from './format'

const monthKey = (d: Date) => dateInput(d).slice(0, 7)
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

/** Where a new subscription starts: this month still counts unless its billing day has passed. */
export function startBilling(billingDay: number, today: Date) {
  const passed = dayInMonth(today.getFullYear(), today.getMonth(), billingDay) < startOfDay(today)
  return dateInput(passed ? today : new Date(today.getFullYear(), today.getMonth(), 0))
}

/** Where an edited subscription continues: a new schedule must not bill months already past. */
export function editedBilling(before: Subscription, next: Pick<Subscription, 'billing_day' | 'cycle_months' | 'anchor_month'>, today: Date) {
  if (before.cycle_months === next.cycle_months && before.anchor_month === next.anchor_month) return before.billed_through
  const start = startBilling(next.billing_day, today)
  return before.billed_through > start ? before.billed_through : start
}

/** Months counted from year 0, so cycles can be worked out with plain arithmetic. */
export const monthIndex = (d: Date) => d.getFullYear() * 12 + d.getMonth()
export const monthFromIndex = (index: number) => new Date(Math.floor(index / 12), index % 12, 1)
const anchorIndex = (anchor: string) => Number(anchor.slice(0, 4)) * 12 + Number(anchor.slice(5, 7)) - 1

function isBillingMonth(sub: Subscription, index: number) {
  if (sub.cycle_months <= 1 || !sub.anchor_month) return true
  const passed = index - anchorIndex(sub.anchor_month)
  return passed >= 0 && passed % sub.cycle_months === 0
}

const isHandled = (sub: Subscription, today: Date) => sub.billed_through.slice(0, 7) >= monthKey(today)

/** The earliest month (as an index) a subscription could still be billed in. */
export function earliestMonth(billingDay: number, today: Date, sub?: Subscription) {
  const passed = billingDay >= 1 && dayInMonth(today.getFullYear(), today.getMonth(), billingDay) < startOfDay(today)
  return monthIndex(today) + (passed || (sub && isHandled(sub, today)) ? 1 : 0)
}

/** The first billing date not handled yet. */
export function nextBilling(sub: Subscription, today: Date) {
  let index = monthIndex(today) + (isHandled(sub, today) ? 1 : 0)
  if (sub.cycle_months > 1 && sub.anchor_month) {
    const behind = index - anchorIndex(sub.anchor_month)
    index = behind <= 0 ? index - behind : index + ((sub.cycle_months - (behind % sub.cycle_months)) % sub.cycle_months)
  }
  return dayInMonth(Math.floor(index / 12), index % 12, sub.billing_day)
}

export const cycleLabel = (months: number) => (months === 1 ? 'รายเดือน' : months === 12 ? 'รายปี' : `ทุก ${months} เดือน`)
export const perCycle = (months: number) => (months === 1 ? '/ เดือน' : months === 12 ? '/ ปี' : `/ ${months} เดือน`)

/** Average cost per month; long cycles are spread out. */
export const monthlyCost = (subs: Subscription[]) => Math.round(subs.reduce((sum, s) => sum + s.monthly_amount / s.cycle_months, 0))
export const yearlyCost = (subs: Subscription[]) => Math.round(subs.reduce((sum, s) => sum + (s.monthly_amount * 12) / s.cycle_months, 0))

/** Whether an expense the user recorded looks like this subscription. */
function isChargeFor(sub: Subscription, t: Transaction) {
  const title = t.item_title.toLowerCase()
  const name = sub.service_name.trim().toLowerCase()
  return title.includes(name) || (t.amount === sub.monthly_amount && title.includes(name.split(/\s+/)[0]))
}

/** Same id on every device, so two of them can never record one charge twice. */
const chargeId = (sub: Subscription, date: Date) => sub.id.slice(0, -6) + monthKey(date).replace('-', '')

/**
 * Expenses for every billing date reached since the last check, at most one per month.
 * With auto_record off the dates are only marked as handled, so switching it on later
 * does not bring back old charges.
 */
export function dueCharges(subs: Subscription[], transactions: Transaction[], cards: { id: string; card_name: string }[], now: Date) {
  const charges: NewTransaction[] = []
  const billed: { id: string; billed_through: string }[] = []
  const known = new Set(transactions.map((t) => t.id))
  for (const sub of subs) {
    const card = cards.find((c) => c.id === sub.card_id) ?? null
    const payment_method = sub.card_id ? 'CREDIT_CARD' : 'CASH_TRANSFER'
    // No billed_through: the database has not been migrated yet.
    if ((sub.card_id && !card) || !sub.is_active || !sub.billed_through) continue
    const [year, month] = sub.billed_through.split('-').map(Number)
    let last: Date | null = null
    for (let m = month; ; m++) {
      const date = dayInMonth(year, m, sub.billing_day)
      if (date > now) break
      if (!isBillingMonth(sub, monthIndex(date))) continue
      last = date
      if (!sub.auto_record) continue
      const id = chargeId(sub, date)
      const recorded = transactions.some(
        (t) => t.type === 'EXPENSE' && t.payment_method === payment_method && t.card_id === sub.card_id && isSameMonth(new Date(t.tx_date), date) && isChargeFor(sub, t),
      )
      if (recorded || known.has(id)) continue
      const noon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12)
      charges.push({
        id,
        tx_date: (noon < now ? noon : now).toISOString(),
        type: 'EXPENSE',
        category: 'บิล',
        category_id: null,
        item_title: sub.service_name,
        amount: sub.monthly_amount,
        payment_method,
        card_id: sub.card_id,
        card_name_snapshot: card?.card_name ?? null,
        is_edited: false,
        metadata: { subscription_id: sub.id },
      })
    }
    if (last) billed.push({ id: sub.id, billed_through: dateInput(last) })
  }
  return { charges, billed }
}
