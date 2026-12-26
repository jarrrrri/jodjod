import { supabase } from '../../lib/supabase'
import { mergeUserMetadata } from '../../services/authService'
import { FREQUENT_DAYS, FREQUENT_MIN } from './frequentItems'

/** Normalized name to the date (YYYY-MM-DD, local) it was dismissed. */
export type Dismissed = Record<string, string>

const KEY = 'jodjai:suggest-dismissed'
const META = 'suggest_dismissed'
const PRUNE_DAYS = 92
const DAY = 86_400_000

export const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/**
 * Comes back when, in a calendar month after the dismissal month, the name was logged 5+ times
 * again (inside the 30-day window).
 */
export function shouldReshow(dismissedOn: string, entryDates: Date[], now: Date): boolean {
  const [y, m] = dismissedOn.split('-').map(Number)
  if (!y || !m) return false
  const monthStart = new Date(y, m, 1).getTime() // 1st of the month after the dismissal
  const from = Math.max(monthStart, now.getTime() - FREQUENT_DAYS * DAY)
  return entryDates.filter((d) => d.getTime() >= from && d.getTime() <= now.getTime()).length >= FREQUENT_MIN
}

/** Drops records older than about 3 months. */
export function pruneDismissed(map: Dismissed, now: Date): Dismissed {
  const cut = dayKey(new Date(now.getTime() - PRUNE_DAYS * DAY))
  return Object.fromEntries(Object.entries(map).filter(([, on]) => on >= cut))
}

function clean(raw: unknown): Dismissed {
  if (!raw || typeof raw !== 'object') return {}
  return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'string')) as Dismissed
}

export async function loadDismissed(): Promise<Dismissed> {
  try {
    if (!supabase) return clean(JSON.parse(localStorage.getItem(KEY) ?? '{}'))
    // getUser reads the server copy (dismissals made on another device); the cached session is the offline fallback.
    const { data, error } = await supabase.auth.getUser()
    if (!error && data.user) return clean(data.user.user_metadata?.[META])
    const { data: cached } = await supabase.auth.getSession()
    return clean(cached.session?.user.user_metadata?.[META])
  } catch {
    return {}
  }
}

/** Saves the (pruned) map. Fails quietly: the caller keeps its own copy for the session. */
export async function saveDismissed(map: Dismissed, now: Date): Promise<void> {
  const next = pruneDismissed(map, now)
  try {
    if (!supabase) localStorage.setItem(KEY, JSON.stringify(next))
    else await mergeUserMetadata({ [META]: next })
  } catch {
    // no toast: it stays hidden for this session
  }
}
