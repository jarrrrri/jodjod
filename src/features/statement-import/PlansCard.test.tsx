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
const { NewCardChoice, NewCardsList } = await import('./NewCardChoice')

const inst = (over: Partial<InstallmentView> = {}): InstallmentView => ({
  id: 'i1', user_id: 'u', card_id: 'c1', item_name: 'ทีวีสมมติ', total_amount: 35000, monthly_amount: 3500, total_months: 10, paid_months: 4, created_at: '',
  statement_ref: null, paid: 4, left: 6, remaining: 21000, due: 3500, closed: false, paidThisMonth: false, undoTxId: null, paidThisCycle: false, cycleUndoTxId: null, ...over,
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

describe('JJ-21 edge cases: PlansCard', () => {
  it('shows 0 / 0 in the header when every plan is ok, closed or over', () => {
    const h = html([row({ status: 'ok', inst: inst(), on: false }), row({ id: '0:p1', status: 'closed', inst: inst(), on: false }), row({ id: '0:p2', status: 'over', inst: inst({ paid: 7 }), on: false })])
    expect(h).toContain('0 ผ่อนใหม่ · 0 อัปเดต')
  })

  it('keeps a switch for an "app counts more" row, off by default, labelled as an update', () => {
    const h = html([row({ status: 'over', inst: inst({ paid: 7 }), target: 5, on: false })])
    expect(h).toContain('แอปนับเกิน')
    expect(h).toContain('aria-pressed="false"')
    expect(h).toContain('aria-label="อัปเดต ทีวีสมมติ"')
    expect(h).toContain('>ข้าม<')
    expect(h).not.toContain('จ่ายแล้ว')
  })

  it('shows the paired name (not the statement code) for an update, and the typed name for a new plan', () => {
    const h = html([row({ status: 'update', inst: inst(), target: 5, name: 'CODE-0001' })])
    expect(h).toContain('ทีวีสมมติ')
    expect(h).not.toContain('CODE-0001')
    expect(html([row({ name: 'ชื่อที่ตั้งเอง' })])).toContain('aria-label="เพิ่มรายการผ่อน ชื่อที่ตั้งเอง"')
  })

  it('shows the balance before and after: 6 left x 3,500 now, 5 left after period 5', () => {
    const h = html([row({ status: 'update', inst: inst({ remaining: 21000 }), target: 5 })])
    expect(h).toContain('฿21,000')
    expect(h).toContain('฿17,500')
  })

  it('shows period and amount per month with decimals', () => {
    const h = html([row({ plan: { key: 'k', name: 'FAKE PLAN', period: 10, of: 10, principal: 333.33, interest: 16.67, monthly: 350.5, lines: [0] } })])
    expect(h).toContain('บิลนี้งวดที่ 10/10')
    expect(h).toContain('฿350.5')
  })

  it('shows the mismatch warning on a new-looking ok row too, only when paired', () => {
    expect(html([row({ mismatch: true })])).not.toContain('จำนวนงวดไม่ตรง')
    expect(html([row({ status: 'ok', inst: inst({ total_months: 12 }), mismatch: true, on: false })])).toContain('จำนวนงวดไม่ตรงกับในแอป (10 กับ 12)')
  })
})

describe('JJ-21 edge cases: NewCardChoice', () => {
  const draft: CardDraft = { bank: 'TTB', color: '#475569', name: 'FAKE', last4: '1111', limit: null, balance: 0, statementDay: 31, dueDay: null, shareWith: null }
  const card = { id: 'c1', card_name: 'บัตรสมมติ', card_color: '#000', last_four_digits: '1234' } as CardView
  const render = (over: Partial<Parameters<typeof NewCardChoice>[0]> = {}) =>
    renderToStaticMarkup(<NewCardChoice draft={draft} cards={[card]} choice="new" onChoice={vi.fn()} onAdd={vi.fn()} onPick={vi.fn()} pickError={false} {...over} />)

  it('shows a dash for a limit and a due date the statement does not have', () => {
    const h = render()
    expect(h).toContain('ทุกวันที่ 31')
    expect(h.match(/>—</g)?.length).toBe(2)
  })

  it('hides the card chips while "new" is chosen, and the facts table while "existing" is chosen', () => {
    const asNew = render()
    expect(asNew).toContain('ทุกวันที่ 31')
    expect(asNew).not.toContain('•• 34')
    expect(asNew).toContain('aria-checked="true"')
    const asExisting = render({ choice: 'existing' })
    expect(asExisting).toContain('•• 34')
    expect(asExisting).not.toContain('ทุกวันที่ 31')
    expect(asExisting).not.toContain('เพิ่มบัตรใหม่ ••••')
  })

  it('does not show the pick error while "new" is chosen', () => {
    expect(render({ pickError: true })).not.toContain('เลือกบัตรที่จะบันทึกรายการลงไปก่อน')
  })

  it('leaves out the last digits on the button when the statement has none', () => {
    expect(render({ draft: { ...draft, last4: '' } })).not.toContain('••••')
  })

  it('shows a card with no last digits without the "••" tail', () => {
    const h = render({ choice: 'existing', cards: [{ ...card, last_four_digits: null } as unknown as CardView] })
    expect(h).toContain('บัตรสมมติ')
    expect(h).not.toContain('•• ')
  })
})

describe('NewCardsList (JJ-93)', () => {
  const list = (unticked: number[]) =>
    renderToStaticMarkup(
      <NewCardsList cards={[{ index: 0, name: 'FAKE ONE', last4: '1111', balance: 1000 }, { index: 1, name: 'FAKE TWO', last4: '2222', balance: 2500 }]} unticked={unticked} onTick={vi.fn()} />,
    )

  it('shows the count and every card ticked to begin with', () => {
    const h = list([])
    expect(h).toContain('พบบัตรใหม่ 2 ใบ')
    expect(h).toContain('FAKE ONE •••• 1111')
    expect(h).toContain('FAKE TWO •••• 2222')
    expect(h.match(/aria-checked="true"/g)).toHaveLength(2)
  })

  it('shows an unticked card unticked', () => {
    const h = list([1])
    expect(h.match(/aria-checked="true"/g)).toHaveLength(1)
    expect(h).toContain('aria-checked="false" aria-label="FAKE TWO •••• 2222"')
  })
})
