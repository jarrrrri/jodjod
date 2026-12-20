import { db } from '../lib/db'
import type { NewSubscription, Subscription } from '../types/database'

export const listSubscriptions = () => db.list('subscriptions')
export const addSubscription = (item: NewSubscription) => db.insert('subscriptions', [item])
export const updateSubscription = (id: string, patch: Partial<Subscription>) => db.update('subscriptions', id, patch)
export const deleteSubscription = (id: string) => db.remove('subscriptions', id)
