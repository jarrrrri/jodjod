import { CONSENT_VERSION } from '../../lib/consent'
import { cleanName } from '../../lib/displayName'
import { setAiConsent, setDisplayName, setPayoffStrategy } from '../../services/profileService'
import { type PayoffStrategy } from '../../types/database'
import { useData, commit } from './core'

// Profile -------------------------------------------------------------------

export function changeStrategy(payoff_strategy: PayoffStrategy) {
  const profile = useData.getState().profile
  if (!profile || profile.payoff_strategy === payoff_strategy) return
  void commit(
    (d) => ({ profile: d.profile && { ...d.profile, payoff_strategy } }),
    () => ({ profile }),
    () => setPayoffStrategy(profile.id, payoff_strategy),
  )
}

/** Saves the name the app calls the user. False when it was not saved. */
export function saveDisplayName(name: string) {
  const profile = useData.getState().profile
  const display_name = cleanName(name)
  if (!profile || !display_name) return Promise.resolve(false)
  return commit(
    (d) => ({ profile: d.profile && { ...d.profile, display_name } }),
    (d) => ({ profile: d.profile && { ...d.profile, display_name: profile.display_name } }),
    () => setDisplayName(profile.id, display_name),
    true,
  )
}

/** Saves the answer to the AI consent screen. */
export function answerAiConsent(yes: boolean) {
  const profile = useData.getState().profile
  if (!profile) return Promise.resolve(false)
  const { ai_consent, ai_consent_at, ai_consent_version } = profile
  const answer = { ai_consent: yes, ai_consent_at: new Date().toISOString(), ai_consent_version: CONSENT_VERSION }
  return commit(
    (d) => ({ profile: d.profile && { ...d.profile, ...answer } }),
    (d) => ({ profile: d.profile && { ...d.profile, ai_consent, ai_consent_at, ai_consent_version } }),
    () => setAiConsent(profile.id, answer),
  )
}

