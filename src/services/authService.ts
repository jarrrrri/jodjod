import { FunctionsFetchError, FunctionsHttpError } from '@supabase/supabase-js'
import { clearDemo } from '../lib/db'
import { supabase } from '../lib/supabase'

export interface AuthUser {
  id: string
  email: string
  name: string
}

const DEMO_SESSION = 'jodjai:demo-session'
const DEMO_USER: AuthUser = { id: 'demo', email: 'โหมดทดลอง', name: 'ผู้ใช้ทดลอง' }
let notifyDemo: (user: AuthUser | null) => void = () => {}

function setDemoSession(on: boolean) {
  if (on) localStorage.setItem(DEMO_SESSION, '1')
  else localStorage.removeItem(DEMO_SESSION)
  notifyDemo(on ? DEMO_USER : null)
}

const homeUrl = () => window.location.origin + window.location.pathname

export function onAuthChange(callback: (user: AuthUser | null, recovering: boolean) => void): () => void {
  if (!supabase) {
    notifyDemo = (user) => callback(user, false)
    notifyDemo(localStorage.getItem(DEMO_SESSION) ? DEMO_USER : null)
    return () => {
      notifyDemo = () => {}
    }
  }
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    const u = session?.user
    const meta = u?.user_metadata as { display_name?: string; full_name?: string } | undefined
    const user = u ? { id: u.id, email: u.email ?? '', name: meta?.display_name ?? meta?.full_name ?? '' } : null
    callback(user, event === 'PASSWORD_RECOVERY')
  })
  return () => data.subscription.unsubscribe()
}

export async function signInWithGoogle() {
  if (!supabase) return setDemoSession(true)
  const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: homeUrl() } })
  if (error) throw error
}

export async function signInWithEmail(email: string, password: string) {
  if (!supabase) return setDemoSession(true)
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
}

/** Returns true when the user still has to confirm their email. */
export async function signUpWithEmail(name: string, email: string, password: string) {
  if (!supabase) {
    setDemoSession(true)
    return false
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { display_name: name }, emailRedirectTo: homeUrl() },
  })
  if (error) throw error
  return data.session === null
}

export async function sendPasswordReset(email: string) {
  if (!supabase) return
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: homeUrl() })
  if (error) throw error
}

export async function setNewPassword(password: string) {
  if (!supabase) return
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw error
}

/** Sets keys of the user's `user_metadata`; the other keys stay as they are. */
export async function mergeUserMetadata(data: Record<string, unknown>) {
  if (!supabase) return
  const { error } = await supabase.auth.updateUser({ data })
  if (error) throw error
}

export async function signOut() {
  if (!supabase) return setDemoSession(false)
  // Only this device; works offline too.
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) throw error
}

/** `login`: sign in again first. `unknown`: no answer came, so it may or may not be deleted. */
export type DeleteResult = 'deleted' | 'login' | 'failed' | 'unknown'

/** Deletes the signed-in user and all their data for good. Signing out is left to the caller. */
export async function deleteAccount(userId: string): Promise<DeleteResult> {
  if (supabase) {
    const { error } = await supabase.functions.invoke('delete-account', { method: 'POST', timeout: 30_000 })
    if (error) {
      console.error('delete account failed', error)
      if (error instanceof FunctionsHttpError) return (error.context as Response).status === 401 ? 'login' : 'failed'
      return error instanceof FunctionsFetchError ? 'unknown' : 'failed'
    }
  } else {
    try {
      clearDemo()
    } catch {
      return 'failed'
    }
  }
  try {
    // What the chat keeps on this device.
    for (const key of [`jodjai:chat-wallet:${userId}`, 'jodjai:chat-wallet', 'jodjai:recurring-declined']) localStorage.removeItem(key)
  } catch {
    // Storage is blocked, so nothing was kept.
  }
  return 'deleted'
}

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง',
  email_not_confirmed: 'ยังไม่ได้ยืนยันอีเมล เปิดลิงก์ในอีเมลที่เราส่งให้ก่อน',
  user_already_exists: 'อีเมลนี้สมัครไว้แล้ว ลองเข้าสู่ระบบแทน',
  email_exists: 'อีเมลนี้สมัครไว้แล้ว ลองเข้าสู่ระบบแทน',
  weak_password: 'รหัสผ่านเดาง่ายเกินไป ลองตั้งให้ยาวหรือหลากหลายขึ้น',
  same_password: 'รหัสผ่านใหม่ต้องไม่ซ้ำกับรหัสเดิม',
  email_address_invalid: 'อีเมลไม่ถูกต้อง',
  over_email_send_rate_limit: 'ส่งอีเมลบ่อยเกินไป รอสักครู่แล้วลองใหม่',
  over_request_rate_limit: 'ลองบ่อยเกินไป รอสักครู่แล้วลองใหม่',
}

export function authErrorText(error: unknown) {
  const code = (error as { code?: string } | null)?.code ?? ''
  return MESSAGES[code] ?? 'เชื่อมต่อไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่'
}
