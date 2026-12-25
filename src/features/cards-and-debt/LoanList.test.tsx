// JJ-153: every loan row shows an arrow and opens its own loan; the payment buttons belong to this month's payment.
// No DOM library: call the components as functions and walk the element tree.
import type { ReactElement, ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Loan, Transaction } from '../../types/database'

const openSheet = vi.fn()
const deleteTransaction = vi.fn(async () => true)
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../store/ui', async (original) => ({ ...(await original<typeof import('../../store/ui')>()), openSheet: (...a: unknown[]) => openSheet(...a) }))
vi.mock('../../store/data', async (original) => ({ ...(await original<typeof import('../../store/data')>()), deleteTransaction: (id: string) => deleteTransaction(...([id] as unknown as [])) }))
vi.stubGlobal('window', globalThis)

const { LoanList } = await import('./CardsTab')
const { loanView } = await import('../../lib/loans')

const TODAY = new Date(2026, 11, 25)
const loan = (id: string, name: string, over: Partial<Loan> = {}): Loan => ({
  id, user_id: 'u', type: 'personal', name, lender: null, base_balance: 10000, monthly_amount: 1000, due_day: 1,
  interest_rate: null, total_months: null, paid_months: 0, sort_order: 1, created_at: '', ...over,
})
const payment = (id: string, loanId: string, amount: number, extra = false) =>
  ({ id, type: 'EXPENSE', item_title: 'ค่างวด', amount, tx_date: new Date(2026, 11, 10, 12).toISOString(), created_at: '', metadata: { loan_id: loanId, ...(extra ? { loan_extra: true } : {}) } }) as unknown as Transaction

// Two loans share a name, as people do.
const loans = [loan('a', 'สินเชื่อเอ'), loan('b', 'สินเชื่อบี'), loan('c', 'สินเชื่อบี')]
const views = (txs: Transaction[], list = loans) => list.map((l) => loanView(l, txs, TODAY))

type El = ReactElement<{ children?: ReactNode; onClick?: () => void; 'aria-label'?: string }>
const buttons = (node: ReactNode, out: El[] = []): El[] => {
  if (Array.isArray(node)) node.forEach((n) => buttons(n, out))
  else if (node && typeof node === 'object' && 'props' in node) {
    const el = node as El
    if (el.type === 'button') out.push(el)
    if (typeof el.type === 'function') buttons((el.type as (p: unknown) => ReactNode)(el.props), out)
    else buttons(el.props.children, out)
  }
  return out
}
const text = (el: El) => renderToStaticMarkup(el).replace(/<[^>]+>/g, '').trim()
const list = (txs: Transaction[], from = loans) => buttons(LoanList({ loans: views(txs, from) }))
const rows = (bs: El[]) => bs.filter((b) => b.props['aria-label']?.startsWith('แก้ไข '))
const named = (bs: El[], label: string) => bs.filter((b) => text(b) === label)

beforeEach(() => vi.clearAllMocks())

describe('LoanList', () => {
  it('shows a hidden-from-readers arrow on every row, which opens its own loan', () => {
    const r = rows(list([payment('p', 'a', 1000)]))
    expect(r.map((b) => b.props['aria-label'])).toEqual(['แก้ไข สินเชื่อเอ', 'แก้ไข สินเชื่อบี', 'แก้ไข สินเชื่อบี'])
    for (const b of r) expect(renderToStaticMarkup(b)).toMatch(/<span aria-hidden="true"[^>]*><svg[^>]*lucide-chevron-right/)
    r.forEach((b) => b.props.onClick?.())
    expect(openSheet.mock.calls).toEqual(['a', 'b', 'c'].map((id) => [{ kind: 'loanForm', id }]))
  })

  it('shows the payment buttons only on loans paid this month', () => {
    const count = (txs: Transaction[]) => ['แก้ยอดที่จ่าย', 'ยกเลิกการจ่าย', 'แก้ไข', 'ยกเลิก'].map((l) => named(list(txs), l).length)
    expect(count([])).toEqual([0, 0, 0, 0])
    expect(count([payment('p', 'a', 1000)])).toEqual([1, 1, 0, 0])
    expect(count([payment('p', 'a', 1000), payment('q', 'c', 1000)])).toEqual([2, 2, 0, 0])
  })

  it('edits or deletes only its own payment, extra payments included', () => {
    const paid = payment('p', 'b', 1000)
    const extra = payment('x', 'b', 300, true)
    const bs = list([paid, extra])
    named(bs, 'แก้ยอดที่จ่าย').forEach((b) => b.props.onClick?.())
    expect(openSheet.mock.calls).toEqual([paid, extra].map((tx) => [{ kind: 'tx', tx, date: new Date(tx.tx_date) }]))
    const cancel = named(bs, 'ยกเลิกการจ่าย')
    expect(cancel).toHaveLength(2)
    cancel[1].props.onClick?.()
    expect(deleteTransaction.mock.calls).toEqual([['x']])
  })

  it('keeps the arrow and the payment buttons on a closed loan', () => {
    const bs = list([payment('p', 'z', 500)], [loan('z', 'ผ่อนหมด', { base_balance: 500, monthly_amount: 500 })])
    expect(renderToStaticMarkup(rows(bs)[0])).toContain('lucide-chevron-right')
    expect(named(bs, 'แก้ยอดที่จ่าย')).toHaveLength(1)
    expect(named(bs, 'ยกเลิกการจ่าย')).toHaveLength(1)
    expect(bs.some((b) => text(b).startsWith('จ่ายค่างวด') || text(b) === 'โปะเพิ่ม')).toBe(false)
  })
})
