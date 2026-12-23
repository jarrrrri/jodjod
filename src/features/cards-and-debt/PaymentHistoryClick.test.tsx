// JJ-49: row click behaviour (edit/cancel sheet) collapsed and expanded, per card.
// No DOM library: call the component as a function with a stubbed store hook and walk the element tree.
import type { ReactElement, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Transaction } from '../../types/database'

const openSheet = vi.fn()
const toggle = vi.fn()
let openIds = new Set<string>()

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../store/ui', () => ({ openSheet: (...a: unknown[]) => openSheet(...a) }))
vi.mock('../../store/paymentHistory', () => ({
  usePayHistoryOpen: (sel: (s: { open: Set<string> }) => unknown) => sel({ open: openIds }),
  togglePayHistory: (id: string) => toggle(id),
}))

const { PaymentHistory } = await import('./PaymentHistory')

const pay = (d: number): Transaction =>
  ({ id: `t${d}`, item_title: `จ${d}`, amount: 100 * d, tx_date: `2026-12-${String(d).padStart(2, '0')}T10:00:00`, created_at: '', metadata: {} }) as unknown as Transaction

type El = ReactElement<{ children?: ReactNode; onClick?: () => void; 'aria-label'?: string; 'aria-expanded'?: boolean }>
const buttons = (node: ReactNode, out: El[] = []): El[] => {
  if (Array.isArray(node)) node.forEach((n) => buttons(n, out))
  else if (node && typeof node === 'object' && 'props' in node) {
    const el = node as El
    if (el.type === 'button') out.push(el)
    buttons(el.props.children, out)
  }
  return out
}
const render = (cardId: string, payments: Transaction[]) => buttons(PaymentHistory({ cardId, payments }))
const rows = (bs: El[]) => bs.filter((b) => b.props['aria-label']?.startsWith('แก้ไขหรือยกเลิก'))
const payments = [1, 2, 3, 4].map(pay)

beforeEach(() => {
  openSheet.mockClear()
  toggle.mockClear()
  openIds = new Set()
})

describe('PaymentHistory clicks', () => {
  it('collapsed: 2 rows, each opens the tx sheet for its own payment', () => {
    const r = rows(render('A', payments))
    expect(r.map((b) => b.props['aria-label'])).toEqual(['แก้ไขหรือยกเลิก จ4', 'แก้ไขหรือยกเลิก จ3'])
    r[1].props.onClick?.()
    expect(openSheet).toHaveBeenCalledWith({ kind: 'tx', tx: payments[2], date: new Date(payments[2].tx_date) })
  })

  it('expanded: all rows keep label and openSheet', () => {
    openIds = new Set(['A'])
    const r = rows(render('A', payments))
    expect(r).toHaveLength(4)
    r[3].props.onClick?.()
    expect(openSheet).toHaveBeenCalledWith({ kind: 'tx', tx: payments[0], date: new Date(payments[0].tx_date) })
  })

  it('toggle button calls togglePayHistory with its own card id and does not open a sheet', () => {
    const toggleBtn = render('A', payments).find((b) => b.props['aria-expanded'] !== undefined)!
    expect(toggleBtn.props['aria-expanded']).toBe(false)
    toggleBtn.props.onClick?.()
    expect(toggle).toHaveBeenCalledWith('A')
    expect(openSheet).not.toHaveBeenCalled()
  })

  it('expanding card A leaves card B collapsed', () => {
    openIds = new Set(['A'])
    expect(rows(render('A', payments))).toHaveLength(4)
    expect(rows(render('B', payments))).toHaveLength(2)
    expect(render('B', payments).find((b) => b.props['aria-expanded'] !== undefined)!.props['aria-expanded']).toBe(false)
  })

  it('renders no toggle with 2 payments', () => {
    expect(render('A', payments.slice(0, 2)).some((b) => b.props['aria-expanded'] !== undefined)).toBe(false)
  })
})
