// JJ-152 / JJ-150: the "อัปเดตยอดจากแอปธนาคาร" sheet and the bank-style limit box. All data is made up.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreditCard, Installment, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/cardService', () => ({ addCard: vi.fn(async () => {}), updateCard: vi.fn(async () => {}), sortCards: (c: unknown[]) => c }))
vi.stubGlobal('window', globalThis)
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })

// On the server zustand reads each store's initial state. Read the state set by the test instead.
const { useSyncExternalStore } = React
const useLiveSnapshot: typeof useSyncExternalStore = (subscribe, getSnapshot) => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
Object.assign(React, { useSyncExternalStore: useLiveSnapshot })
afterAll(() => Object.assign(React, { useSyncExternalStore }))

const { saveBankUpdate, useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const cardService = await import('../../services/cardService')
const { cardView, limitPools, poolKey } = await import('../../lib/calculators')
const { cycleView } = await import('../../lib/billingCycle')
const { bankFormStart, bankUpdate } = await import('../../lib/bankUpdate')
const { limitBar } = await import('../../lib/cycleText')
const { BankUpdateSheet } = await import('./BankUpdateSheet')
const { CardsTab } = await import('./CardsTab')

// Cuts on the 10th, due on the 28th; the latest bill is 10 Dec.
const today = new Date(2026, 11, 20, 12)
const at = (m: number, d: number) => new Date(2026, m, d, 12).toISOString()
const base: CreditCard = {
  id: 'c1', user_id: 'u', bank_name: 'Fake Bank', card_name: 'บัตรหนึ่ง', last_four_digits: '1111', card_color: '#000', credit_limit: 50000, initial_balance: 5000,
  interest_rate: 16, statement_day: 10, due_day: 28, is_pinned: false, sort_order: 1, limit_group: null, created_at: '',
  used_anchor: null, used_anchor_at: null, bill_date: '2026-12-10', bill_total: 5000, bill_minimum: 500, bill_source: 'user',
}
const anchored: CreditCard = { ...base, used_anchor: 8000, used_anchor_at: at(11, 15) }
const plan: Installment = { id: 'i1', user_id: 'u', card_id: 'c1', item_name: 'ทีวีสมมติ', total_amount: 10000, monthly_amount: 1000, total_months: 10, paid_months: 3, paid_as_of: '2026-11-01', created_at: '' }
const spend = (card_id: string, amount: number): Transaction => ({
  id: `t-${card_id}-${amount}`, user_id: 'u', tx_date: at(11, 17), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount, payment_method: 'CREDIT_CARD',
  card_id, card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: at(11, 17),
})

const setup = (cards: CreditCard[], installments: Installment[] = [], transactions: Transaction[] = []) => {
  useUi.setState({ today, accountTab: 'cards', debtTab: 'card', cardId: cards[0].id, sheets: [] })
  useData.setState({ cards, installments, transactions, subscriptions: [], loans: [], accounts: [], categories: [], user: { id: 'u' }, status: 'ready' } as never)
}
const views = () => {
  const d = useData.getState()
  return d.cards.map((c) => cycleView(cardView(c, d.installments, [], d.transactions, today), d.transactions, today))
}
const viewOf = (id: string) => views().find((v) => v.card.id === id)!
const poolOf = (id: string) => limitPools(views().map((v) => v.card)).get(poolKey(viewOf(id).card))
const text = (html: string) => html.replace(/<[^>]+>/g, '')
const limitBox = () => text(renderToStaticMarkup(<CardsTab />).match(/<section aria-label="วงเงิน".*?<\/section>/)?.[0] ?? '')
const shownUsed = () => limitBox().match(/ใช้ไป(฿[\d,]+)/)?.[1]
const sheet = (id: string) => text(renderToStaticMarkup(<BankUpdateSheet card={viewOf(id).card} />))

/** Types `patch` into the sheet started from the stored values and saves it, as the Save button does. */
async function typeAndSave(id: string, patch: Partial<ReturnType<typeof bankFormStart>>) {
  const v = viewOf(id)
  const start = bankFormStart(v.card, v, poolOf(id))
  const u = bankUpdate(v.card, v, start, { ...start, ...patch })
  expect(u.error).toBe('')
  expect(await saveBankUpdate(id, u)).toBe(true)
  return u
}

beforeEach(() => {
  vi.clearAllMocks()
})

describe('BankUpdateSheet', () => {
  it('has the four bank figures and no installment entry', () => {
    setup([anchored], [plan])
    const page = sheet('c1')
    for (const label of ['อัปเดตยอดจากแอปธนาคาร', 'วงเงิน', 'ใช้ไป (Credit used)', 'ยอดบิลเต็มจำนวน', 'ขั้นต่ำ (ไม่บังคับ)', 'ยอดใช้ไปนี้รวมงวดผ่อนที่ยังไม่ถึงกำหนด', 'แอปจะแยกยอดใช้ไปเป็น', 'บันทึกยอด']) {
      expect(page).toContain(label)
    }
    expect(page).toContain('บิลล่าสุด · บิลวันที่ 10 ธ.ค. 69')
    expect(page).not.toContain('ข้ามไปก่อน')
  })

  it('a changed bill with "used" left alone keeps the shown ใช้ไป exactly as typed earlier', async () => {
    setup([anchored], [plan])
    const before = shownUsed()
    expect(before).toBeDefined()
    const u = await typeAndSave('c1', { bill: '6500', minimum: '650' })
    expect(u.usedAnchor).toBeNull()
    expect(useData.getState().cards[0]).toMatchObject({ used_anchor: 8000, used_anchor_at: anchored.used_anchor_at, bill_total: 6500, bill_minimum: 650 })
    expect(shownUsed()).toBe(before)
  })

  it('a card never updated from the bank keeps its computed ใช้ไป when only the bill changes', async () => {
    setup([base], [], [spend('c1', 600)])
    const before = shownUsed()
    await typeAndSave('c1', { bill: '7000' })
    expect(useData.getState().cards[0].used_anchor_at).not.toBeNull()
    expect(shownUsed()).toBe(before)
  })

  it('saves used and bill in one write; "used" gets today as its date', async () => {
    setup([base])
    await typeAndSave('c1', { used: '12000', bill: '9000' })
    expect(cardService.updateCard).toHaveBeenCalledTimes(1)
    const c = useData.getState().cards[0]
    expect(c.used_anchor).toBe(12000)
    expect(c.used_anchor_at).not.toBeNull()
    expect(c.bill_total).toBe(9000)
    expect(shownUsed()).toBe('฿12,000')
  })

  it('a card just added: the typed used is also its debt when no bill is typed', async () => {
    const fresh: CreditCard = { ...base, initial_balance: 0, bill_date: null, bill_total: null, bill_minimum: null, bill_source: null }
    setup([fresh])
    const v = viewOf('c1')
    const start = bankFormStart(v.card, v, undefined)
    expect(await saveBankUpdate('c1', bankUpdate(v.card, v, start, { ...start, used: '12000' }), true)).toBe(true)
    expect(useData.getState().cards[0]).toMatchObject({ used_anchor: 12000, initial_balance: 12000 })
    expect(viewOf('c1').card.owed).toBe(12000)
    expect(shownUsed()).toBe('฿12,000')
  })

  it('nothing changed: nothing is written', async () => {
    setup([anchored])
    await typeAndSave('c1', {})
    expect(cardService.updateCard).not.toHaveBeenCalled()
  })

  it('conflict: warns and still saves', async () => {
    setup([anchored], [plan])
    const v = viewOf('c1')
    const start = bankFormStart(v.card, v, undefined)
    const u = bankUpdate(v.card, v, start, { ...start, used: '1000', holdsFuture: false })
    expect(u.conflict).toBe(true)
    expect(u.error).toBe('')
    expect(await saveBankUpdate('c1', u)).toBe(true)
    expect(viewOf('c1').usedConflict).toBe(true)
    expect(sheet('c1')).toContain('ยอดไม่ตรง ลองเช็กกับแอปธนาคาร')
  })
})

describe('limit box like a bank app', () => {
  it('วงเงิน / ใช้ไป / วงเงินคงเหลือ, and the three breakdown lines add up to ใช้ไป', () => {
    setup([anchored], [plan], [spend('c1', 600)])
    const box = limitBox()
    expect(box).toContain('วงเงิน ฿50,000')
    expect(box).toContain('วงเงินคงเหลือ')
    expect(box).toContain('อัปเดตจากแอปธนาคาร')
    const v = viewOf('c1')
    expect(v.usedConflict).toBe(false)
    const b = limitBar(v.card, undefined, [v])
    expect(b.parts.bill + b.parts.spending + b.parts.installments).toBe(b.ownUsed)
    expect(b.ownUsed + b.free).toBe(b.limit)
  })

  it('never updated: says the figure is the app\'s own', () => {
    setup([base])
    expect(limitBox()).toContain('ยอดนี้แอปคำนวณจากรายการที่บันทึก ยังไม่เคยอัปเดตจากแอปธนาคาร')
  })
})

describe('shared limit (JJ-150)', () => {
  const A: CreditCard = { ...anchored, limit_group: 'g', credit_limit: 80000 }
  const B: CreditCard = { ...base, id: 'c2', card_name: 'บัตรสอง', last_four_digits: '2222', limit_group: 'g', credit_limit: 80000, sort_order: 2, bill_date: null, bill_total: null, bill_minimum: null, bill_source: null, initial_balance: 0 }

  it('the sheet starts with the pool limit and this card\'s own used, and names the other card', () => {
    setup([A, B], [], [spend('c2', 3000)])
    const v = viewOf('c1')
    const start = bankFormStart(v.card, v, poolOf('c1'))
    expect(start.limit).toBe('80000')
    expect(start.used).toBe('8000')
    const page = sheet('c1')
    expect(page).toContain('วงเงินร่วม (2 ใบ)')
    expect(page).toContain('ใช้ร่วมกับ บัตรสอง · แก้ตรงนี้ วงเงินของ บัตรสอง เปลี่ยนด้วย')
    expect(page.replaceAll('&quot;', '"')).toContain('กรอก "ใช้ไป" เฉพาะของใบนี้ ไม่ใช่ยอดรวมทั้งกลุ่ม')
    expect(page).toContain('วงเงินคงเหลือรวม ฿69,000 · ทุกใบในกลุ่มเห็นเลขเดียวกัน')
  })

  it('a new limit goes on every card of the pool; used only on this card', async () => {
    setup([A, B], [], [spend('c2', 3000)])
    await typeAndSave('c1', { limit: '90000', used: '9000' })
    const [a, b] = useData.getState().cards
    expect(a.credit_limit).toBe(90000)
    expect(b.credit_limit).toBe(90000)
    expect(a.used_anchor).toBe(9000)
    expect(b.used_anchor).toBeNull()
  })

  it('the card box shows the pool totals; both cards see the same figures', () => {
    setup([A, B], [], [spend('c2', 3000)])
    const boxA = limitBox()
    expect(boxA).toContain('วงเงินร่วม (2 ใบ) ฿80,000')
    expect(boxA).toContain('ใช้วงเงินร่วมกับ บัตรสอง')
    expect(boxA).toContain('ใช้ไป฿11,000')
    expect(boxA).toContain('วงเงินคงเหลือ฿69,000')
    useUi.setState({ cardId: 'c2' })
    const boxB = limitBox()
    expect(boxB).toContain('ใช้ไป฿11,000')
    expect(boxB).toContain('วงเงินคงเหลือ฿69,000')
  })
})
