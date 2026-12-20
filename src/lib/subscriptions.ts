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

/** The first billing date not handled yet. */
export function nextBilling(sub: Subscription, today: Date) {
  const done = sub.billed_through.slice(0, 7) >= monthKey(today)
  return dayInMonth(today.getFullYear(), today.getMonth() + (done ? 1 : 0), sub.billing_day)
}

/** Whether an expense the user recorded looks like this subscription. */
function isChargeFor(sub: Subscription, t: Transaction) {
  const title = t.item_title.toLowerCase()
  const name = sub.service_name.trim().toLowerCase()
  return title.includes(name) || (t.amount === sub.monthly_amount && title.includes(name.split(/\s+/)[0]))
}

/** Same id on every device, so two of them can never record one charge twice. */
const chargeId = (sub: Subscription, date: Date) => sub.id.slice(0, -6) + monthKey(date).replace('-', '')

/** Expenses for every billing date reached since the last check, at most one per month. */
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
      last = date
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
