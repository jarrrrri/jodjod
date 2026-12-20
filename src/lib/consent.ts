import type { Profile } from '../types/database'

/** Raise this, and the one in supabase/functions/ai-parse, when what is sent or to whom changes: everyone is asked again. */
export const CONSENT_VERSION = 1

/** 'ask' until the user has answered the current text. */
export function aiConsent(profile: Profile | null): 'yes' | 'no' | 'ask' {
  if (profile?.ai_consent == null) return 'ask'
  if (!profile.ai_consent) return 'no'
  return profile.ai_consent_version === CONSENT_VERSION ? 'yes' : 'ask'
}
