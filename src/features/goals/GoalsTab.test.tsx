import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Goal } from '../../types/database'

// Nothing is loaded or saved anywhere.
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

// On the server zustand reads each store's initial state. Read the state set by the test instead.
const { useSyncExternalStore } = React
const useLiveSnapshot: typeof useSyncExternalStore = (subscribe, getSnapshot) => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
Object.assign(React, { useSyncExternalStore: useLiveSnapshot })
afterAll(() => Object.assign(React, { useSyncExternalStore }))

const { useData } = await import('../../store/data')
const { useUi, openDebtPlan } = await import('../../store/ui')
const { GoalsTab, SHOW_HEALTH_TAB } = await import('./GoalsTab')
const { DebtGoalSetup } = await import('./DebtGoalSetup')
const { CardsTab } = await import('../cards-and-debt/CardsTab')
const { newDebtGoal, targetMonthFor } = await import('../../lib/goals')

// Made-up card and loan.
const card = { id: 'c1', user_id: 'u', bank_name: 'ธนาคารตัวอย่าง', card_name: 'บัตรทดลอง', last_four_digits: null, card_color: '#4f46e5', credit_limit: 50000, initial_balance: 30000, interest_rate: 16, statement_day: 5, due_day: 25, is_pinned: false, sort_order: 0, limit_group: null, created_at: '' }
const loan = { id: 'l1', user_id: 'u', type: 'personal' as const, name: 'สินเชื่อทดลอง', lender: null, base_balance: 70000, monthly_amount: 1000, due_day: 25, interest_rate: null, total_months: null, paid_months: 0, sort_order: 0, created_at: '' }
const today = new Date(2026, 11, 24, 12)

const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g1', user_id: 'u', kind: 'debt', name: null, target_amount: null, target_month: '2027-05-01', account_id: null, start_date: '2026-12-24',
  start_amount: 100000, start_items: [], monthly_amount: 16667, status: 'active', completed_at: null, created_at: '', updated_at: '', ...over,
})

beforeEach(() => {
  useUi.setState({ today, tab: 'goals', goalsTab: 'debt', accountTab: 'cards', debtTab: 'card', sheets: [], walletDetailId: null, cardId: null })
  useData.setState({ accounts: [], transactions: [], cards: [card], loans: [loan], installments: [], subscriptions: [], goals: [], profile: null, status: 'ready' } as never)
})

const render = () => renderToStaticMarkup(<GoalsTab />)

describe('GoalsTab', () => {
  it('shows only "หนี้ & แผน": no health tab and no switch', () => {
    expect(SHOW_HEALTH_TAB).toBe(false)
    useUi.setState({ goalsTab: 'health' })
    const html = render()
    expect(html).not.toContain('สุขภาพการเงิน')
    expect(html).not.toContain('role="tablist"')
    expect(html).toContain('ตั้งเป้าปลดหนี้')
  })

  it('G1: the item count and total agree with "หนี้คงเหลือทั้งหมด" on the same page', () => {
    const html = render()
    expect(html).toContain('หนี้ 2 ก้อน · รวม ฿100,000')
    expect(html).toContain('หนี้คงเหลือทั้งหมด')
    expect(html.match(/฿100,000/g)?.length).toBeGreaterThanOrEqual(2)
    // Payoff order stays below the goal card, as before without a goal.
    expect(html.indexOf('ตั้งเป้าปลดหนี้')).toBeLessThan(html.indexOf('หนี้คงเหลือทั้งหมด'))
    expect(html.indexOf('หนี้คงเหลือทั้งหมด')).toBeLessThan(html.indexOf('ลำดับการปิดหนี้ที่แนะนำ'))
  })

  it('JJ-89: a card with credit on spending but installments left counts as one item', () => {
    // initial_balance -500 is credit; one plan with periods left.
    const inst = { id: 'i1', user_id: 'u', card_id: 'c1', item_name: 'ผ่อนทดลอง', total_amount: 300, monthly_amount: 100, total_months: 3, paid_months: 0, created_at: '' }
    useData.setState({ cards: [{ ...card, initial_balance: -500 }], loans: [], installments: [inst] } as never)
    const html = render()
    const m = html.match(/หนี้ (\d+) ก้อน · รวม ฿([\d,]+)/)
    expect(m?.[1]).toBe('1')
    expect(m?.[2]).not.toBe('0')
  })

  it('with an active goal: G3 replaces G1 and the avalanche plan; the total still matches "หนี้คงเหลือทั้งหมด"', () => {
    const items = [{ kind: 'card' as const, id: 'c1', balance: 30000 }, { kind: 'loan' as const, id: 'l1', balance: 70000 }]
    useData.setState({ goals: [goal({ start_items: items })] })
    const html = render()
    expect(html).toContain('เป้าปลดหนี้ · ปลดหมดภายใน พ.ค. 70')
    expect(html).toContain('aria-label="ปลดแล้ว 0%"')
    expect(html).toContain('ปิดได้แล้ว <b class="font-bold text-slate-900">0</b> จาก 2 ก้อน')
    expect(html).toContain('เหลืออีก <b class="font-bold text-slate-900">฿100,000</b>')
    expect(html).toContain('หนี้คงเหลือทั้งหมด')
    expect(html).toContain('ลำดับการปิดหนี้ที่แนะนำ · ยอดน้อยก่อน')
    expect(html).not.toContain('Avalanche')
    expect(html).not.toContain('มีหนี้ก้อนใหม่เข้ามาในเป้า')
    expect(html).toContain('แก้เป้า')
    expect(html).toContain('เลิกเป้านี้')
    expect(html).not.toContain('ตั้งเป้าปลดหนี้')
  })

  it('a done goal without debt shows the no-debt page (S1)', () => {
    useData.setState({ cards: [], loans: [], goals: [goal({ status: 'done' })] })
    const html = render()
    expect(html).toContain('ไม่มีหนี้คงค้าง')
    expect(html).not.toContain('ปลดแล้ว')
  })

  it('all debt paid: the reached state with "เสร็จ"; once done the page is S1', () => {
    useData.setState({ cards: [], loans: [], goals: [goal()] })
    const html = render()
    expect(html).toContain('ปลดหนี้หมดแล้ว!')
    expect(html).toContain('>เสร็จ<')
    useData.setState({ goals: [goal({ status: 'done' })] })
    expect(render()).toContain('ไม่มีหนี้คงค้าง')
  })

  it('without debt: the no-debt line and no start button', () => {
    useData.setState({ cards: [], loans: [] })
    const html = render()
    expect(html).toContain('ไม่มีหนี้คงค้าง')
    expect(html).not.toContain('ตั้งเป้าปลดหนี้')
    expect(html).not.toContain('NaN')
  })

  it('JJ-92: "ตั้งเป้าเก็บเงินต่อ" shows only when reached and there is no savings goal', () => {
    useData.setState({ cards: [], loans: [], goals: [goal()] })
    expect(render()).toContain('>ตั้งเป้าเก็บเงินต่อ<')
    const save = goal({ id: 'g2', kind: 'save', target_amount: 50000,start_amount: 0 })
    useData.setState({ goals: [goal(), save] })
    expect(render()).not.toContain('ตั้งเป้าเก็บเงินต่อ')
    useData.setState({ cards: [card], loans: [loan], goals: [goal()] })
    expect(render()).not.toContain('ตั้งเป้าเก็บเงินต่อ')
  })

  it('JJ-86: links to the savings goal under the debt goal', () => {
    expect(render()).toContain('หรือตั้งเป้าเก็บเงินควบคู่ไปด้วย')
  })
})

describe('บัญชีของฉัน link row', () => {
  it('has only the card and loan tabs, and a link row with the same total', () => {
    const html = renderToStaticMarkup(<CardsTab />)
    expect(html).not.toContain('>หนี้ &amp; แผน<')
    expect(html).toContain('grid-cols-2')
    expect(html).toContain('หนี้ทั้งหมด <b class="font-bold text-slate-900">฿100,000</b>')
    expect(html).toContain('ดูแผนปลดหนี้')
  })

  it('shows no link row without debt', () => {
    useData.setState({ cards: [], loans: [] })
    expect(renderToStaticMarkup(<CardsTab />)).not.toContain('ดูแผนปลดหนี้')
  })

  it('the link opens Goals on "หนี้ & แผน"', () => {
    useUi.setState({ tab: 'cards', goalsTab: 'health' })
    openDebtPlan()
    expect(useUi.getState()).toMatchObject({ tab: 'goals', goalsTab: 'debt' })
  })
})

describe('G2 DebtGoalSetup', () => {
  const setup = (average3: number | null, total = 90000) =>
    renderToStaticMarkup(<DebtGoalSetup total={total} items={[]} average3={average3} today={today} onClose={() => {}} />)
  /** The text of the option whose label is `label`, up to the next option. */
  const option = (html: string, label: string) => html.slice(html.indexOf(label), html.indexOf('</button>', html.indexOf(label)))

  it('total 90,000 and an average of 10,000: as now 9 months the same; 6 months more; 18 months less', () => {
    const html = setup(10000)
    const now = option(html, 'ตามที่จ่ายอยู่ตอนนี้')
    expect(now).toContain('9 เดือน')
    expect(now).toContain('฿10,000')
    expect(now).toContain('เท่าที่จ่ายอยู่')
    expect(now).toContain('ส.ค. 70')
    const six = option(html, 'ภายใน 6 เดือน')
    expect(six).toContain('฿15,000')
    expect(six).toContain('มากกว่าที่จ่ายอยู่ ฿5,000')
    expect(six).toContain('พ.ค. 70')
    const eighteen = option(html, 'ภายใน 18 เดือน')
    expect(eighteen).toContain('฿5,000')
    expect(eighteen).toContain('น้อยกว่าที่จ่ายอยู่ ฿5,000')
    expect(html).toContain('ยังไม่รวมดอกเบี้ยที่จะเกิด')
  })

  it('no payments in 3 months: "as now" is disabled with its reason and no option compares', () => {
    const html = setup(null)
    expect(option(html, 'ตามที่จ่ายอยู่ตอนนี้')).toContain('ยังไม่มีข้อมูลการจ่าย 3 เดือนล่าสุด')
    expect(html).toMatch(/disabled=""[^>]*><span[^>]*>ตามที่จ่ายอยู่ตอนนี้/)
    expect(html).not.toContain('ที่จ่ายอยู่ ฿')
    expect(html).not.toContain('เท่าที่จ่ายอยู่')
    expect(html).toContain('ยังไม่รวมดอกเบี้ยที่จะเกิด')
    // The first option you can pick is picked.
    expect(option(html, 'ภายใน 6 เดือน')).not.toContain('aria-checked="false"')
  })

  it('more than 10 years at the current pace: disabled with "มากกว่า 10 ปี"', () => {
    const html = setup(100, 90000)
    expect(option(html, 'ตามที่จ่ายอยู่ตอนนี้')).toContain('มากกว่า 10 ปี')
  })

  it('from "ตั้งเดือนเป้าใหม่" on an overdue goal: the remaining debt and the first choice picked', () => {
    const html = renderToStaticMarkup(<DebtGoalSetup total={35000} items={[]} average3={null} today={today} goal={goal({ target_month: '2026-11-01' })} onClose={() => {}} />)
    expect(html).toContain('หนี้ที่เหลือตอนนี้ ฿35,000')
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*><span[^>]*><span[^>]*><span[^>]*>ภายใน 6 เดือน/)
  })

  it('from "แก้เป้า": the current choice is picked', () => {
    const html = renderToStaticMarkup(<DebtGoalSetup total={90000} items={[]} average3={10000} today={today} goal={goal({ target_month: '2028-05-01' })} onClose={() => {}} />)
    expect(html).toMatch(/role="radio" aria-checked="true"[^>]*><span[^>]*><span[^>]*><span[^>]*>ภายใน 18 เดือน/)
    expect(html).toContain('บันทึกเป้าใหม่')
  })
})

describe('newDebtGoal', () => {
  it('confirming 6 months on 24 Dec 2569 saves target May 2570 with the start total and items of that moment', () => {
    const items = [{ kind: 'card' as const, id: 'c1', balance: 30000 }, { kind: 'loan' as const, id: 'l1', balance: 70000 }]
    const row = newDebtGoal(today, 100000, items, { targetMonth: targetMonthFor(today, 6), monthly: 16667 })
    expect(row).toEqual({
      kind: 'debt', name: null, target_amount: null, target_month: '2027-05-01', account_id: null, start_date: '2026-12-24',
      start_amount: 100000, start_items: items, monthly_amount: 16667,
    })
  })
})
