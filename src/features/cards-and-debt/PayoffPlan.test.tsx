// JJ-90: the payoff list shows a card whose credit covers its installments, at the installments left.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { CreditCard } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

const { cardView } = await import('../../lib/calculators')
const { PayoffPlan } = await import('./CardsTab')

// Made-up card.
const base: CreditCard = {
  id: 'k', user_id: 'u', bank_name: 'Test Bank', card_name: 'บัตรทดสอบ', last_four_digits: '0000', card_color: '#3730A3',
  credit_limit: 100000, initial_balance: 0, interest_rate: 20, statement_day: 3, due_day: 23, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
}

describe('PayoffPlan', () => {
  it('lists a card with credit -500 and installments 300 at ฿300', () => {
    const card = { ...cardView(base, [], [], [], new Date(2026, 11, 20, 12)), normalSigned: -500, instRemain: 300, owed: 0 }
    const html = renderToStaticMarkup(<PayoffPlan cards={[card]} loans={[]} />)
    expect(html).toContain('บัตรทดสอบ')
    expect(html).toContain('฿300')
    expect(html).not.toContain('ไม่มีหนี้คงค้าง')
  })
})
