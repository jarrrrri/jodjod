import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { Goal, Transaction } from '../../types/database'

// Nothing is loaded or saved anywhere.
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

const { debtProgress, newCardSpending } = await import('../../lib/goals')
const { DebtGoalOrder, DebtGoalProgress } = await import('./DebtGoalProgress')
const { BLAME_WORDS } = await import('./debtGoalCopy')
type GoalCard = import('../../lib/goals').GoalCard
type GoalLoan = import('../../lib/goals').GoalLoan

// Made-up cards and loans.
const DEC24 = new Date(2026, 11, 24, 10)
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12).toISOString()
const card = (id: string, owed: number, over: Partial<GoalCard> = {}): GoalCard => ({
  id, card_name: `บัตร ${id}`, owed, normalSigned: owed, instRemain: 0, created_at: at(2026, 1, 1), ...over,
})
const loan = (id: string, balance: number, created_at = at(2026, 1, 1)): GoalLoan => ({ id, name: `กู้ ${id}`, balance, created_at })
const pay = (card_id: string, amount: number, tx_date = at(2026, 12, 10)) =>
  ({ tx_date, type: 'CARD_BILL_PAYMENT', amount, card_id, metadata: {} }) as Pick<Transaction, 'tx_date' | 'type' | 'amount' | 'card_id' | 'metadata'>

const startItems = [
  { kind: 'card' as const, id: 'a', balance: 10000 },
  { kind: 'card' as const, id: 'b', balance: 20000 },
  { kind: 'card' as const, id: 'c', balance: 30000 },
  { kind: 'loan' as const, id: 'l', balance: 40000 },
]
const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g1', user_id: 'u', kind: 'debt', name: null, target_amount: null, target_month: '2027-05-01', account_id: null, start_date: '2026-12-01',
  start_amount: 100000, start_items: startItems, monthly_amount: 16667, status: 'active', completed_at: null, created_at: '', updated_at: '', ...over,
})
const loanRows = [{ id: 'l', type: 'personal' as const }]

const page = (g: Goal, cards: GoalCard[], loans: GoalLoan[], txs: ReturnType<typeof pay>[] = [], today = DEC24) => {
  const progress = debtProgress(g, cards, loans, txs, today)
  const html = renderToStaticMarkup(
    <>
      <DebtGoalProgress goal={g} progress={progress} spent={newCardSpending(g, progress.items, txs)} onEdit={() => {}} />
      <DebtGoalOrder goal={g} progress={progress} loans={loanRows} />
    </>,
  )
  return { progress, html }
}
/** Milestone rows in order as `label:state`. */
const milestones = (html: string) =>
  [...html.matchAll(/data-milestone="(\w+)"[^>]*>.*?<span class="min-w-0[^"]*">([^<]+)<\/span>/g)].map((m) => `${m[2]}:${m[1]}`)
/** List rows in order: the name of each. */
const order = (html: string) => {
  const list = html.slice(html.indexOf('ลำดับการปิดหนี้ที่แนะนำ · ยอดน้อยก่อน'))
  return [...list.matchAll(/data-closed="(true|false)".*?<span class="text-sm font-semibold[^"]*">([^<]+)<\/span>/g)].map((m) => `${m[2]}${m[1] === 'true' ? ' ✓' : ''}`)
}

describe('G3 DebtGoalProgress', () => {
  it('75,000 left of 100,000 over 4 items: ring 25%, 10% and 25% passed, 50% near', () => {
    const { html } = page(goal(), [card('a', 5000), card('b', 15000), card('c', 25000)], [loan('l', 30000)])
    expect(html).toContain('aria-label="ปลดแล้ว 25%"')
    expect(milestones(html).slice(0, 4)).toEqual(['ปลดหนี้ 10%:passed', 'ปลดหนี้ 25%:passed', 'ปลดหนี้ 50%:near', 'ปลดหนี้หมด:plain'])
    expect(html.match(/ใกล้แล้ว/g)).toHaveLength(1)
    expect(html).toContain('ปลดหมดภายใน พ.ค. 70')
    expect(html).toContain('ยังไม่รวมดอกเบี้ยที่จะเกิด')
  })

  it('need 10,000, paid 6,000: amber "ยังขาดอีก ฿4,000 เดือนนี้"; after 4,000 more: green "ตามเป้าแล้ว"', () => {
    // 54,000 now + 6,000 paid this month = 60,000 at the month start, over 6 months (Dec to May).
    const behind = page(goal(), [card('a', 0), card('b', 14000), card('c', 10000)], [loan('l', 30000)], [pay('a', 6000)])
    expect(behind.progress.needThisMonth).toBe(10000)
    expect(behind.html).toContain('เดือนนี้จ่ายแล้ว <b class="font-bold text-slate-900">฿6,000</b>')
    expect(behind.html).toContain('ยังขาดอีก ฿4,000 เดือนนี้')
    expect(behind.html).toContain('bg-amber-400')
    expect(behind.html).not.toContain('ตามเป้าแล้ว')

    const after = page(goal(), [card('a', 0), card('b', 10000), card('c', 10000)], [loan('l', 30000)], [pay('a', 6000), pay('b', 4000)])
    expect(after.progress.needThisMonth).toBe(10000)
    expect(after.html).toContain('ตามเป้าแล้ว')
    expect(after.html).toContain('bg-emerald-500')
    expect(after.html).not.toContain('ยังขาดอีก')
  })

  it('paying ahead stays green with no extra maths', () => {
    const { html } = page(goal(), [card('a', 0), card('b', 0), card('c', 10000)], [loan('l', 30000)], [pay('a', 10000), pay('b', 20000)])
    expect(html).toContain('ตามเป้าแล้ว')
    expect(html).not.toContain('ยังขาดอีก')
    expect(html).toContain('aria-valuenow="100"')
  })

  it('no red class and no blaming word in any state', () => {
    const states = [
      page(goal(), [card('a', 5000), card('b', 15000), card('c', 25000)], [loan('l', 30000)]).html, // behind
      page(goal(), [card('a', 0), card('b', 10000), card('c', 10000)], [loan('l', 30000)], [pay('a', 6000), pay('b', 4000)]).html, // onTrack
      page(goal({ target_month: '2026-11-01' }), [card('a', 5000)], [loan('l', 30000)]).html, // overdue
      page(goal(), [card('a', 0), card('b', 0), card('c', 0)], [loan('l', 0)]).html, // reached
    ]
    for (const html of states) {
      expect(html).not.toMatch(/\b(text|bg|border|stroke|ring|fill)-(red|rose)-/)
      for (const word of BLAME_WORDS) expect(html).not.toContain(word)
    }
  })

  it('a card paid to 0 moves to the top with ✓, "ปิดได้แล้ว 1 จาก 4 ก้อน" and its milestone passed', () => {
    const { html } = page(goal(), [card('a', 0), card('b', 20000), card('c', 30000)], [loan('l', 40000)], [pay('a', 10000)])
    expect(order(html)[0]).toBe('บัตร a ✓')
    expect(html).toContain('ปิดได้แล้ว <b class="font-bold text-slate-900">1</b> จาก 4 ก้อน')
    expect(milestones(html)).toContain('ปิด บัตร a:passed')
    expect(html).toContain('สินเชื่อส่วนบุคคล')
  })

  it('open items of 5,000, 20,000 and 12,000 are listed 5,000, 12,000, 20,000', () => {
    const g = goal({ start_amount: 37000, start_items: [
      { kind: 'card', id: 'a', balance: 5000 }, { kind: 'card', id: 'b', balance: 20000 }, { kind: 'card', id: 'c', balance: 12000 },
    ] })
    const { html } = page(g, [card('a', 5000), card('b', 20000), card('c', 12000)], [])
    expect(order(html)).toEqual(['บัตร a', 'บัตร c', 'บัตร b'])
    expect(html.indexOf('฿5,000')).toBeLessThan(html.indexOf('฿12,000'))
    expect(html.lastIndexOf('฿12,000')).toBeLessThan(html.lastIndexOf('฿20,000'))
  })

  it('a new 30,000 loan after the start: 5 items, base +30,000, the one-time line shows', () => {
    const { progress, html } = page(goal(), [card('a', 10000), card('b', 20000), card('c', 30000)], [loan('l', 40000), loan('n', 30000, at(2026, 12, 20))])
    expect(progress.itemCount).toBe(5)
    expect(progress.base).toBe(130000)
    expect(progress.current).toBe(130000)
    expect(html).toContain('มีหนี้ก้อนใหม่เข้ามาในเป้า')
    expect(html).toContain('จาก 5 ก้อน')
  })

  it('a deleted card leaves the list and count, the ring does not jump, no celebration', () => {
    // Card c (30,000) deleted unpaid: the ring stays at 0% and does not jump to 30%.
    const after = page(goal(), [card('a', 10000), card('b', 20000)], [loan('l', 40000)])
    expect(after.progress.itemCount).toBe(3)
    expect(order(after.html)).not.toContain('บัตร c')
    expect(after.html).toContain('aria-label="ปลดแล้ว 0%"')
    expect(after.html).toContain('จาก 3 ก้อน')
    expect(after.html).not.toContain('ปลดหนี้หมดแล้ว')
    expect(after.html).not.toContain('ปิด บัตร c')
  })

  it('all paid in month 1 of 6: reached with ring 100%, every milestone passed and "เสร็จ"', () => {
    const { html } = page(goal(), [card('a', 0), card('b', 0), card('c', 0)], [loan('l', 0)])
    expect(html).toContain('aria-label="ปลดแล้ว 100%"')
    expect(milestones(html).every((m) => m.endsWith(':passed'))).toBe(true)
    expect(html).toContain('ปลดหนี้หมดแล้ว!')
    expect(html).toContain('>เสร็จ<')
    expect(html).not.toContain('ยังขาดอีก')
    expect(html).not.toContain('แก้เป้า')
  })

  it('after the target month with debt left: the overdue banner with the remaining debt and "ตั้งเดือนเป้าใหม่"', () => {
    const { progress, html } = page(goal({ target_month: '2026-11-01' }), [card('a', 5000)], [loan('l', 30000)])
    expect(progress.state).toBe('overdue')
    expect(progress.needThisMonth).toBe(35000)
    expect(html).toContain('เลยเดือนเป้ามาแล้ว · ยังเหลือ ฿35,000')
    expect(html).toContain('ตั้งเดือนเป้าใหม่')
    expect(html).toContain('bg-amber-50')
  })

  it('new card spending since the start shows one neutral line', () => {
    // Paid 10,000 on card a but it still owes 8,000 of its start 10,000: 8,000 new spending.
    const { html } = page(goal(), [card('a', 8000), card('b', 20000), card('c', 30000)], [loan('l', 40000)], [pay('a', 10000)])
    expect(html).toContain('มียอดรูดใหม่ ฿8,000 ตั้งแต่เริ่มเป้า')
    expect(page(goal(), [card('a', 0), card('b', 20000), card('c', 30000)], [loan('l', 40000)], [pay('a', 10000)]).html).not.toContain('มียอดรูดใหม่')
  })

  it('loan interest is not new card spending', () => {
    // A 5,000 loan payment lowers the balance by 3,541.67 only (interest 1,458.33).
    const loanPay = { tx_date: at(2026, 12, 10), type: 'EXPENSE', amount: 5000, card_id: null, metadata: { loan_id: 'l' } } as unknown as ReturnType<typeof pay>
    const g = goal({ start_amount: 40000, start_items: [{ kind: 'loan', id: 'l', balance: 40000 }] })
    const { progress, html } = page(g, [], [loan('l', 36458.33)], [loanPay])
    expect(progress.paidSince).toBe(5000)
    expect(newCardSpending(g, progress.items, [loanPay])).toBe(0)
    expect(html).not.toContain('มียอดรูดใหม่')
  })
})
