import { db } from '../lib/db'
import type { NewSubscription, Subscription } from '../types/database'

// Defaults cover rows saved before migration 0004.
export const listSubscriptions = async (): Promise<Subscription[]> =>
  (await db.list('subscriptions')).map((s) => ({ ...s, cycle_months: s.cycle_months ?? 1, anchor_month: s.anchor_month ?? null, auto_record: s.auto_record ?? true }))
export const addSubscription = (item: NewSubscription) => db.insert('subscriptions', [item])
export const updateSubscription = (id: string, patch: Partial<Subscription>) => db.update('subscriptions', id, patch)
export const deleteSubscription = (id: string) => db.remove('subscriptions', id)
