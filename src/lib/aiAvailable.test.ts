import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.doUnmock('./supabase')
  vi.resetModules()
})

async function load(demo: boolean, { flag = false, optIn = false } = {}) {
  vi.resetModules()
  vi.doMock('./supabase', () => ({ isDemo: demo, supabase: null }))
  if (flag) vi.stubEnv('VITE_E2E_AI', '1')
  vi.stubGlobal('localStorage', { getItem: (k: string) => (optIn && k === 'e2e:ai' ? '1' : null) })
  return (await import('./aiAvailable')).aiAvailable
}

describe('aiAvailable', () => {
  it('is off in demo mode without the e2e flag', async () => {
    expect(await load(true)).toBe(false)
  })

  it('stays off with the build flag but no opt-in from the test', async () => {
    expect(await load(true, { flag: true })).toBe(false)
  })

  it('stays off with the opt-in but no build flag (production build)', async () => {
    expect(await load(true, { optIn: true })).toBe(false)
  })

  it('is on in demo mode with the build flag and the opt-in', async () => {
    expect(await load(true, { flag: true, optIn: true })).toBe(true)
  })

  it('is on when Supabase is configured', async () => {
    expect(await load(false)).toBe(true)
  })
})
