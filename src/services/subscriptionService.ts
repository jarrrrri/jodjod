import { db } from '../lib/db'
import type { NewSubscription, Subscription } from '../types/database'

// Defaults cover rows saved before migrations 0004, 0006 and 0017.
export const listSubscriptions = async (): Promise<Subscription[]> =>
  (await db.list('subscriptions')).map((s) => ({
    ...s,
    kind: s.kind ?? 'out',
    account_id: s.account_id ?? null,
    cycle_months: s.cycle_months ?? 1,
    anchor_month: s.anchor_month ?? null,
    auto_record: s.auto_record ?? true,
    category: s.category ?? null,
    category_id: s.category_id ?? null,
    weekend_shift: s.weekend_shift ?? false,
    skip_month: s.skip_month ?? null,
  }))
/** JJ-73: a null `account_id` is left out, so items on a card still save before migration 0017. */
export function addSubscription(item: NewSubscription) {
  const { account_id, ...rest } = item
  return db.insert('subscriptions', [account_id == null ? (rest as NewSubscription) : item])
}
export const updateSubscription = (id: string, patch: Partial<Subscription>) => db.update('subscriptions', id, patch)
export const deleteSubscription = (id: string) => db.remove('subscriptions', id)
