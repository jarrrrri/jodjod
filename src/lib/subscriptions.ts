import { INCOME_CATEGORY, type Account, type NewTransaction, type Subscription, type Transaction } from '../types/database'
import { dayInMonth, isSameMonth } from './calculators'
import { dateInput } from './format'
import { defaultWallet, findWallet, isLastWallet, nextDefaultWallet } from './wallets'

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

export function isBillingMonth(sub: Pick<Subscription, 'cycle_months' | 'anchor_month' | 'skip_month'>, index: number) {
  if (sub.skip_month && anchorIndex(sub.skip_month) === index) return false
  if (sub.cycle_months <= 1 || !sub.anchor_month) return true
  const passed = index - anchorIndex(sub.anchor_month)
  return passed >= 0 && passed % sub.cycle_months === 0
}

/**
 * The date it falls on in the month `month` of `year` (which may run past 11). With
 * `weekend_shift`, a Saturday or Sunday moves to the Friday before, unless that is in the
 * month before.
 */
export function billingDate(sub: Pick<Subscription, 'billing_day' | 'weekend_shift'>, year: number, month: number) {
  const date = dayInMonth(year, month, sub.billing_day)
  if (!sub.weekend_shift) return date
  const back = date.getDay() === 6 ? 1 : date.getDay() === 0 ? 2 : 0
  return back < date.getDate() ? new Date(date.getFullYear(), date.getMonth(), date.getDate() - back) : date
}

export const isHandled = (sub: Subscription, today: Date) => sub.billed_through.slice(0, 7) >= monthKey(today)

/** The earliest month (as an index) a subscription could still be billed in. */
export function earliestMonth(billingDay: number, today: Date, sub?: Subscription) {
  const passed = billingDay >= 1 && dayInMonth(today.getFullYear(), today.getMonth(), billingDay) < startOfDay(today)
  return monthIndex(today) + (passed || (sub && isHandled(sub, today)) ? 1 : 0)
}

/** The first billing date not handled yet. */
export function nextBilling(sub: Subscription, today: Date) {
  let index = monthIndex(today) + (isHandled(sub, today) ? 1 : 0)
  if (sub.cycle_months > 1 && sub.anchor_month) index = Math.max(index, anchorIndex(sub.anchor_month))
  // At most one skipped month, so two cycles always reach a billing month.
  for (let k = 0; k < sub.cycle_months * 2 && !isBillingMonth(sub, index); k++) index++
  return billingDate(sub, Math.floor(index / 12), index % 12)
}

/** What a recurring item is recorded as when no category was picked. */
export const defaultCategory = (kind: Subscription['kind']) => (kind === 'in' ? INCOME_CATEGORY : 'บิล')

/**
 * Money from recurring income still to come this month: items recorded automatically whose
 * day has not been reached. Without any recurring income, `monthlyIncome` from the profile
 * stands in, less what has been recorded already.
 */
export function incomeToCome(subs: Subscription[], monthlyIncome: number, recorded: number, today: Date) {
  const incomes = subs.filter((s) => s.kind === 'in' && s.is_active)
  if (!incomes.length) return Math.max(0, monthlyIncome - recorded)
  const index = monthIndex(today)
  return incomes.filter((s) => s.auto_record && isBillingMonth(s, index) && !isHandled(s, today)).reduce((sum, s) => sum + s.monthly_amount, 0)
}

export const cycleLabel = (months: number) => (months === 1 ? 'รายเดือน' : months === 12 ? 'รายปี' : `ทุก ${months} เดือน`)
export const perCycle = (months: number) => (months === 1 ? '/ เดือน' : months === 12 ? '/ ปี' : `/ ${months} เดือน`)

/** Average cost per month; long cycles are spread out. */
export const monthlyCost = (subs: Subscription[]) => Math.round(subs.reduce((sum, s) => sum + s.monthly_amount / s.cycle_months, 0))
export const yearlyCost = (subs: Subscription[]) => Math.round(subs.reduce((sum, s) => sum + (s.monthly_amount * 12) / s.cycle_months, 0))

/**
 * JJ-73: the wallet a recurring item without a card uses: the one picked, unless it was deleted,
 * else the default wallet. undefined for an item on a card, or when no wallet is loaded.
 */
export function subscriptionWallet(sub: Pick<Subscription, 'kind' | 'card_id' | 'account_id'>, accounts: Account[]): Account | undefined {
  if (sub.kind === 'out' && sub.card_id) return undefined
  return findWallet(accounts, sub.account_id) ?? defaultWallet(accounts)
}

/**
 * JJ-73: what the form saves. A card, or a wallet, never both; money in never has a card. Without a
 * card it saves the wallet shown as picked (the default included, or it if the picked one was
 * deleted), and null only when no wallet is loaded.
 */
export function subscriptionPayment(kind: Subscription['kind'], cardId: string | null, walletId: string | null, accounts: Account[]) {
  const card_id = kind === 'in' ? null : cardId
  const account_id = card_id ? null : ((findWallet(accounts, walletId) ?? defaultWallet(accounts))?.id ?? null)
  return { card_id, account_id }
}

/**
 * JJ-73: the active items without a card that use `walletId`, and the wallet they go to once it is
 * deleted: the default wallet, or the next default when the default itself goes. undefined when none
 * use it, or it is the last wallet (which cannot be deleted).
 */
export function recurringMoving(subs: Subscription[], accounts: Account[], walletId: string) {
  if (isLastWallet(accounts, walletId)) return undefined
  const count = subs.filter((s) => s.is_active && subscriptionWallet(s, accounts)?.id === walletId).length
  const removed = findWallet(accounts, walletId)
  const target = removed?.is_default ? nextDefaultWallet(accounts, walletId) : defaultWallet(accounts)
  return count && target ? { count, target } : undefined
}

/** Whether an item the user recorded looks like this recurring item. */
function isChargeFor(sub: Subscription, t: Transaction) {
  const title = t.item_title.toLowerCase()
  const name = sub.service_name.trim().toLowerCase()
  return title.includes(name) || (t.amount === sub.monthly_amount && title.includes(name.split(/\s+/)[0]))
}

/** Same id on every device, so two of them can never record one charge twice. */
const chargeId = (sub: Subscription, date: Date) => sub.id.slice(0, -6) + monthKey(date).replace('-', '')

/**
 * Expenses (or income) for every billing date reached since the last check, at most one per month.
 * With auto_record off the dates are only marked as handled, so switching it on later
 * does not bring back old charges.
 */
export function dueCharges(subs: Subscription[], transactions: Transaction[], cards: { id: string; card_name: string }[], accounts: Account[], now: Date) {
  const charges: NewTransaction[] = []
  const billed: { id: string; billed_through: string }[] = []
  const known = new Set(transactions.map((t) => t.id))
  for (const sub of subs) {
    const income = sub.kind === 'in'
    const card = income ? null : (cards.find((c) => c.id === sub.card_id) ?? null)
    const type = income ? 'INCOME' : 'EXPENSE'
    const payment_method = card ? 'CREDIT_CARD' : 'CASH_TRANSFER'
    // JJ-73: the picked wallet while it is in use; null (the default wallet) otherwise, never a deleted one.
    const account_id = card ? null : (findWallet(accounts, sub.account_id)?.id ?? null)
    // No billed_through: the database has not been migrated yet.
    if ((!income && sub.card_id && !card) || !sub.is_active || !sub.billed_through) continue
    const [year, month] = sub.billed_through.split('-').map(Number)
    let last: Date | null = null
    for (let m = month; ; m++) {
      const date = billingDate(sub, year, m)
      if (date > now) break
      if (!isBillingMonth(sub, monthIndex(date))) continue
      last = date
      if (!sub.auto_record) continue
      const id = chargeId(sub, date)
      // The wallet is ignored: a charge typed by hand from another wallet is still this charge.
      const recorded = transactions.some(
        (t) => t.type === type && t.payment_method === payment_method && t.card_id === (card?.id ?? null) && isSameMonth(new Date(t.tx_date), date) && isChargeFor(sub, t),
      )
      if (recorded || known.has(id)) continue
      const noon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12)
      charges.push({
        id,
        tx_date: (noon < now ? noon : now).toISOString(),
        type,
        category: sub.category ?? defaultCategory(sub.kind),
        category_id: sub.category_id,
        item_title: sub.service_name,
        amount: sub.monthly_amount,
        payment_method,
        card_id: card?.id ?? null,
        card_name_snapshot: card?.card_name ?? null,
        account_id,
        is_edited: false,
        metadata: { subscription_id: sub.id },
      })
    }
    if (last) billed.push({ id: sub.id, billed_through: dateInput(last) })
  }
  return { charges, billed }
}

/** Words in an item's name that hint it comes back every month. */
const RECURRING_WORDS = ['เงินเดือน', 'ค่าเช่าที่ได้', 'ปันผล', 'ค่าโทร', 'ค่าเน็ต', 'อินเทอร์เน็ต', 'ค่าเช่า', 'ค่าส่วนกลาง', 'ฟิตเนส', 'ประกัน', 'netflix', 'spotify', 'youtube', 'icloud']

/**
 * An item of a chat message worth offering as a recurring item: its name hints that it
 * comes back, and no recurring item has a similar name yet.
 */
export function recurringCandidate(items: Transaction[], subs: Subscription[]) {
  const names = subs.map((s) => s.service_name.trim().toLowerCase()).filter(Boolean)
  return items.find((t) => {
    if (t.type === 'CARD_BILL_PAYMENT' || t.type === 'TRANSFER' || t.metadata.subscription_id) return false
    const title = t.item_title.trim().toLowerCase()
    return RECURRING_WORDS.some((w) => title.includes(w)) && !names.some((n) => n.includes(title) || title.includes(n))
  })
}
