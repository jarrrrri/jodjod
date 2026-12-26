import type { Transaction } from '../../types/database'
import { shouldReshow } from './suggestDismiss'

/** JJ-11: the rules for "จดบ่อย" live here, in one place. */
export const FREQUENT_MIN = 5
export const FREQUENT_DAYS = 30
export const FREQUENT_MAX = 5
export const DAY_MS = 86_400_000
const PLACEHOLDER_TITLE = 'รายการ'

export const normalizeName = (title: string) => title.trim().toLowerCase()

interface Entry {
  title: string
  dates: Date[]
  latest: number
}

/** A row typed in chat that counts: no transfers, bill payments, imports, slips, subscriptions, loans. */
function countable(t: Transaction): boolean {
  if (t.type === 'TRANSFER' || t.type === 'CARD_BILL_PAYMENT') return false
  const m = t.metadata
  if (!m?.message_id || m.statement || m.slip || m.subscription_id || m.loan_id) return false
  const name = normalizeName(t.item_title ?? '')
  return name !== '' && name !== PLACEHOLDER_TITLE
}

/** Normalized name to its entries from the last 30 days (30 days ago counts, 31 does not). */
function collect(transactions: Transaction[], now: Date): Map<string, Entry> {
  const out = new Map<string, Entry>()
  const from = now.getTime() - FREQUENT_DAYS * DAY_MS
  for (const t of transactions) {
    if (!countable(t)) continue
    const at = new Date(t.tx_date)
    const ms = at.getTime()
    if (Number.isNaN(ms) || ms < from || ms > now.getTime()) continue
    const name = normalizeName(t.item_title)
    const e = out.get(name) ?? { title: t.item_title.trim(), dates: [], latest: -Infinity }
    e.dates.push(at)
    if (ms >= e.latest) {
      e.latest = ms
      e.title = t.item_title.trim()
    }
    out.set(name, e)
  }
  return out
}

/** Frequent names matching what is typed, as shown (original case of the latest entry). */
export function frequentItems(transactions: Transaction[], now: Date, typed: string, dismissed: Record<string, string>): string[] {
  const key = normalizeName(typed)
  if (!key || typed.includes('\n')) return []
  return [...collect(transactions, now)]
    .filter(([name, e]) => {
      if (e.dates.length < FREQUENT_MIN || name === key || !name.startsWith(key)) return false
      const on = dismissed[name]
      return !on || shouldReshow(on, e.dates, now)
    })
    .sort(([, a], [, b]) => b.dates.length - a.dates.length || b.latest - a.latest)
    .slice(0, FREQUENT_MAX)
    .map(([, e]) => e.title)
}

/** Dismissed names that are back by the re-show rule: their record should be cleared. */
export function reshownNames(transactions: Transaction[], now: Date, dismissed: Record<string, string>): string[] {
  const entries = collect(transactions, now)
  return Object.keys(dismissed).filter((name) => {
    const e = entries.get(name)
    return !!e && shouldReshow(dismissed[name], e.dates, now)
  })
}
