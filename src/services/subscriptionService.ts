import { db } from '../lib/db'
import type { NewSubscription, Subscription } from '../types/database'

// Defaults cover rows saved before migrations 0004 and 0006.
export const listSubscriptions = async (): Promise<Subscription[]> =>
  (await db.list('subscriptions')).map((s) => ({
    ...s,
    kind: s.kind ?? 'out',
    cycle_months: s.cycle_months ?? 1,
    anchor_month: s.anchor_month ?? null,
    auto_record: s.auto_record ?? true,
    category: s.category ?? null,
    category_id: s.category_id ?? null,
    weekend_shift: s.weekend_shift ?? false,
    skip_month: s.skip_month ?? null,
  }))
export const addSubscription = (item: NewSubscription) => db.insert('subscriptions', [item])
export const updateSubscription = (id: string, patch: Partial<Subscription>) => db.update('subscriptions', id, patch)
export const deleteSubscription = (id: string) => db.remove('subscriptions', id)
