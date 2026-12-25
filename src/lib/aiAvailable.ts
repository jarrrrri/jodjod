import { isDemo } from './supabase'

/**
 * AI UI (consent, "เปิดใช้ AI", ai-parse). Off in demo mode. Only the e2e build (VITE_E2E_AI=1 in playwright.config.ts
 * webServer.env) can turn it on there, and then only for a test that sets localStorage 'e2e:ai' = '1', so the other
 * specs don't see the consent sheet. Production builds never set the flag.
 */
export const aiAvailable = !isDemo || (import.meta.env.VITE_E2E_AI === '1' && typeof localStorage !== 'undefined' && localStorage.getItem('e2e:ai') === '1')
