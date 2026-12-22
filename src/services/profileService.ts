import { db } from '../lib/db'
import { cleanName } from '../lib/displayName'
import type { PayoffStrategy, Profile } from '../types/database'

/** The profile is created by a database trigger; this covers accounts made before it existed. */
export async function loadProfile(userId: string, name: string): Promise<Profile> {
  const [existing] = await db.list('profiles')
  if (existing) return existing
  const profile = { id: userId, display_name: cleanName(name), monthly_income: 0, payoff_strategy: 'AVALANCHE' as const }
  await db.insert('profiles', [profile as Profile])
  return { ...profile, ai_consent: null, ai_consent_at: null, ai_consent_version: null, created_at: new Date().toISOString() }
}

export const setPayoffStrategy = (userId: string, payoff_strategy: PayoffStrategy) =>
  db.update('profiles', userId, { payoff_strategy })

export const setDisplayName = (userId: string, display_name: string) => db.update('profiles', userId, { display_name })

export type ConsentAnswer = Pick<Profile, 'ai_consent' | 'ai_consent_at' | 'ai_consent_version'>
export const setAiConsent = (userId: string, answer: ConsentAnswer) => db.update('profiles', userId, answer)
