import { db } from '../lib/db'
import type { PayoffStrategy, Profile } from '../types/database'

/** The profile is created by a database trigger; this covers accounts made before it existed. */
export async function loadProfile(userId: string, name: string): Promise<Profile> {
  const [existing] = await db.list('profiles')
  if (existing) return existing
  const profile = { id: userId, display_name: name || null, monthly_income: 0, payoff_strategy: 'AVALANCHE' as const }
  await db.insert('profiles', [profile as Profile])
  return { ...profile, created_at: new Date().toISOString() }
}

export const setPayoffStrategy = (userId: string, payoff_strategy: PayoffStrategy) =>
  db.update('profiles', userId, { payoff_strategy })
