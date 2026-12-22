// JJ-21: "รายการผ่อนที่พบ" rows. All data is made up.
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { InstallmentView } from '../../lib/calculators'
import type { PlanRow } from '../../lib/statement/installments'
import type { CardDraft } from '../../lib/statement/newCard'
import type { CardView } from '../../lib/calculators'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

const { PlansCard } = await import('./PlansCard')
const { NewCardChoice } = await import('./NewCardChoice')

const inst = (over: Partial<InstallmentView> = {}): InstallmentView => ({
  id: 'i1', user_id: 'u', card_id: 'c1', item_name: 'ทีวีสมมติ', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4, created_at: '',
  statement_ref: null, paid: 4, left: 6, remaining: 21000, closed: false, paidThisMonth: false, undoTxId: null, ...over,
})
const row = (over: Partial<PlanRow> = {}): PlanRow => ({
  id: '0:p0', card: 0, name: 'FAKE PLAN', status: 'new', inst: null, target: 2, paidMonths: 2, mismatch: false, on: true,
  plan: { key: 'ttb:1', name: 'FAKE PLAN', period: 3, of: 10, principal: 1000, interest: 0, monthly: 1000, lines: [0] }, ...over,
})
const html = (plans: PlanRow[]) => renderToStaticMarkup(<PlansCard plans={plans} onToggle={vi.fn()} onEdit={vi.fn()} />)

describe('PlansCard', () => {
  it('counts new and updated plans in the header', () => {
    expect(html([row(), row({ id: '0:p1', status: 'update', inst: inst(), target: 5 })])).toContain('1 ผ่อนใหม่ · 1 อัปเดต')
  })

  it('shows a new plan with a switch to add it', () => {
    const h = html([row()])
    for (const t of ['ผ่อนใหม่', 'บิลนี้งวดที่ 3/10', 'เพิ่มเป็นรายการผ่อน 10 งวด', 'aria-label="เพิ่มรายการผ่อน FAKE PLAN"', 'aria-pressed="true"', '>เพิ่ม<']) expect(h).toContain(t)
  })

  it('shows an update with periods and balance before and after', () => {
    const h = html([row({ status: 'update', inst: inst(), target: 5 })])
    for (const t of ['มีในแอป · อัปเดตงวด', 'ทีวีสมมติ', 'จ่ายแล้ว 4 → 5 จาก 10 งวด', 'ยอดคงเหลือ', 'aria-label="อัปเดต ทีวีสมมติ"', '>อัปเดต<']) expect(h).toContain(t)
  })

  it('says skip when switched off', () => {
    const h = html([row({ on: false })])
    expect(h).toContain('aria-pressed="false"')
    expect(h).toContain('>ข้าม<')
  })

  it.each([
    ['ok', 'ตรงกับในแอปแล้ว'],
    ['closed', 'ผ่อนครบในแอปแล้ว'],
  ] as const)('has no switch when %s', (status, label) => {
    const h = html([row({ status, inst: inst(), on: false })])
    expect(h).toContain(label)
    expect(h).not.toContain('aria-pressed')
  })

  it('tells when the app counts more, and when the number of periods differs', () => {
    expect(html([row({ status: 'over', inst: inst({ paid: 7 }), target: 5, on: false })])).toContain('ในแอปนับไว้ 7 งวด Statement บอก 5')
    expect(html([row({ status: 'update', inst: inst({ total_months: 12 }), target: 2, mismatch: true, on: false })])).toContain('จำนวนงวดไม่ตรงกับในแอป (10 กับ 12)')
  })
})

describe('NewCardChoice', () => {
  const draft: CardDraft = { bank: 'TTB', color: '#475569', name: 'FAKE', last4: '1111', limit: 50000, balance: 100, statementDay: 25, dueDay: 12, shareWith: null }
  const card = { id: 'c1', card_name: 'บัตรสมมติ', card_color: '#000', last_four_digits: '1234' } as CardView
  const render = (cards: CardView[], choice: 'new' | 'existing' = 'new', pickError = false) =>
    renderToStaticMarkup(<NewCardChoice draft={draft} cards={cards} choice={choice} onChoice={vi.fn()} onAdd={vi.fn()} onPick={vi.fn()} pickError={pickError} />)

  it('recommends adding a new card, with what the statement says', () => {
    const h = render([card])
    for (const t of ['ยังไม่มีบัตรนี้ในแอป', 'เพิ่มเป็นบัตรใหม่', 'แนะนำ', 'ทุกวันที่ 25', 'ทุกวันที่ 12', 'เพิ่มบัตรใหม่ •••• 1111', 'เป็นบัตรที่มีอยู่แล้วในแอป']) expect(h).toContain(t)
  })

  it('offers only a new card when the app has none (no dead end)', () => {
    const h = render([], 'existing')
    expect(h).toContain('เพิ่มบัตรใหม่ •••• 1111')
    expect(h).not.toContain('เป็นบัตรที่มีอยู่แล้วในแอป')
    expect(h).not.toContain('แล้วนำเข้าใหม่')
  })

  it('lists the app cards with their last two digits, and asks to pick one', () => {
    const h = render([card], 'existing', true)
    expect(h).toContain('บัตรสมมติ')
    expect(h).toContain('•• 34')
    expect(h).toContain('เลือกบัตรที่จะบันทึกรายการลงไปก่อน')
  })
})
