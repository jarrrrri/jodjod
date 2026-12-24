import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { GoalCelebration } from '../../lib/goals'
import { GoalChatCard } from './GoalChatCard'

const base: GoalCelebration = { closed: [], percents: [], closedCount: 1, itemCount: 3, paidPercent: 30, next: { name: 'บัตร b', balance: 4500 }, done: false }
const html = (over: Partial<GoalCelebration>) => renderToStaticMarkup(<GoalChatCard card={{ ...base, ...over }} />).replace(/<!-- -->/g, '')

describe('GoalChatCard (G4)', () => {
  it('a closed card: its name, count, % and the next item', () => {
    const out = html({ closed: ['บัตร a'] })
    expect(out).toContain('เป้าปลดหนี้ · จุดหมายใหม่')
    expect(out).toContain('ปิดหนี้ บัตร a ได้แล้ว')
    expect(out).toMatch(/ปิดได้แล้ว <b[^>]*>1<\/b> จาก 3 ก้อน/)
    expect(out).toMatch(/ปลดไปแล้ว <b[^>]*>30%<\/b>/)
    expect(out).toMatch(/ก้อนต่อไป: <b[^>]*>บัตร b<\/b> เหลือ ฿4,500/)
  })
  it('a % step only: no closed-debt line', () => {
    const out = html({ percents: [25] })
    expect(out).toContain('ถึงจุดหมาย 25% แล้ว')
    expect(out).not.toContain('ปิดหนี้')
  })
  it('several at once: one card listing them', () => {
    const out = html({ closed: ['บัตร a', 'กู้ c'], percents: [10, 25] })
    expect(out.match(/aria-label="เป้าปลดหนี้ · จุดหมายใหม่"/g)).toHaveLength(1)
    for (const t of ['ปิดหนี้ บัตร a ได้แล้ว', 'ปิดหนี้ กู้ c ได้แล้ว', 'ถึงจุดหมาย 10% แล้ว', 'ถึงจุดหมาย 25% แล้ว']) expect(out).toContain(t)
  })
  it('100%: the final copy, no next item', () => {
    const out = html({ closed: ['กู้ c'], done: true, next: null, paidPercent: 100, closedCount: 3 })
    expect(out).toContain('ปลดหนี้หมดแล้ว!')
    expect(out).not.toContain('ก้อนต่อไป')
  })
})
