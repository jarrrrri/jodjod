// JJ-49: card payment history shows the 2 newest rows, the rest behind a toggle.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { StateCreator } from 'zustand/vanilla'
import type { Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })
// Server rendering reads a store's initial state: make the stores read the state set by each test.
vi.mock('zustand', async () => {
  const { useSyncExternalStore } = await import('react')
  const { createStore } = await import('zustand/vanilla')
  return {
    create: (init: StateCreator<unknown>) => {
      const api = createStore(init)
      const useStore = (select = (s: unknown) => s) => useSyncExternalStore(api.subscribe, () => select(api.getState()), () => select(api.getState()))
      return Object.assign(useStore, api)
    },
  }
})

const { PaymentHistory } = await import('./PaymentHistory')

// Made-up payments; day d gives title "จ<d>".
const pay = (d: number, id = `t${d}`, created_at = ''): Transaction =>
  ({ id, item_title: `จ${d}`, amount: 100 * d, tx_date: `2026-12-${String(d).padStart(2, '0')}T10:00:00`, created_at, metadata: {} }) as unknown as Transaction
const { usePayHistoryOpen } = await import('../../store/paymentHistory')
const html = (payments: Transaction[], expanded = false) => {
  usePayHistoryOpen.setState({ open: new Set(expanded ? ['c1'] : []) })
  return renderToStaticMarkup(<PaymentHistory cardId="c1" payments={payments} />)
}
const rowTitles = (h: string) => [...h.matchAll(/aria-label="แก้ไขหรือยกเลิก ([^"]+)"/g)].map((m) => m[1])
const days = (n: number) => Array.from({ length: n }, (_, i) => pay(i + 1)) // oldest first

describe('PaymentHistory', () => {
  it.each([0, 1, 2])('has no button with %i payments', (n) => {
    const h = html(days(n))
    expect(rowTitles(h)).toHaveLength(n)
    expect(h).not.toContain('aria-expanded')
  })

  it('shows 2 newest rows and "อีก 1 รายการ" with 3 payments, collapsed', () => {
    const h = html(days(3))
    expect(rowTitles(h)).toEqual(['จ3', 'จ2'])
    expect(h).toContain('ดูประวัติการชำระทั้งหมด (อีก 1 รายการ)')
    expect(h).toContain('aria-expanded="false"')
  })

  it('says "อีก 4 รายการ" with 6 payments', () => {
    expect(html(days(6))).toContain('(อีก 4 รายการ)')
  })

  it('expanded shows all rows newest first and flips the button', () => {
    const h = html(days(6), true)
    expect(rowTitles(h)).toEqual(['จ6', 'จ5', 'จ4', 'จ3', 'จ2', 'จ1'])
    expect(h).toContain('ซ่อนรายการเก่า')
    expect(h).toContain('aria-expanded="true"')
    expect(h).toContain('rotate-180')
  })

  it('keeps the order stable on equal tx_date (created_at desc, then id)', () => {
    const same = [pay(5, 'a', '1'), pay(5, 'b', '2'), pay(5, 'c', '2')].map((t, i) => ({ ...t, item_title: `x${i}` }))
    expect(rowTitles(html(same, true))).toEqual(['x2', 'x1', 'x0'])
  })

  it('does not mutate the input', () => {
    const input = days(3)
    html(input)
    expect(input.map((t) => t.id)).toEqual(['t1', 't2', 't3'])
  })
})
