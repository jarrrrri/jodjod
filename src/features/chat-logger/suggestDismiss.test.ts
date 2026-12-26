import { describe, expect, it, vi } from 'vitest'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
const { shouldReshow, pruneDismissed, dayKey } = await import('./suggestDismiss')

const at = (iso: string) => new Date(`${iso}T10:00:00`)
const days = (iso: string, count: number) => Array.from({ length: count }, () => at(iso))

describe('shouldReshow', () => {
  it('does not bring a name back for logs in the same month', () => {
    expect(shouldReshow('2026-12-26', days('2026-12-28', 5), at('2026-12-29'))).toBe(false)
  })

  it('needs 5 logs in a later month: 4 no, 5 yes', () => {
    expect(shouldReshow('2026-12-26', days('2027-01-03', 4), at('2027-01-05'))).toBe(false)
    expect(shouldReshow('2026-12-26', days('2027-01-03', 5), at('2027-01-05'))).toBe(true)
  })

  it('counts only logs in the later month, not the ones before it', () => {
    const mixed = [...days('2026-12-28', 3), ...days('2027-01-02', 2)]
    expect(shouldReshow('2026-12-26', mixed, at('2027-01-05'))).toBe(false)
  })

  it('a dismissal on 31 Dec comes back with 5 logs on 1-5 Jan', () => {
    const logs = ['01', '02', '03', '04', '05'].map((d) => at(`2027-01-${d}`))
    expect(shouldReshow('2026-12-31', logs, at('2027-01-05'))).toBe(true)
  })

  it('also needs the logs inside the 30-day window', () => {
    expect(shouldReshow('2026-10-05', days('2026-11-10', 5), at('2026-12-26'))).toBe(false)
  })
})

describe('pruneDismissed', () => {
  it('drops records older than about 3 months and keeps the rest', () => {
    const out = pruneDismissed({ old: '2026-08-01', fresh: '2026-11-20' }, at('2026-12-26'))
    expect(out).toEqual({ fresh: '2026-11-20' })
  })
})

describe('dayKey', () => {
  it('formats the local date', () => {
    expect(dayKey(at('2026-01-05'))).toBe('2026-01-05')
  })
})
