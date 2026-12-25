// JJ-51 QA: edge cases of the cards tab and card detail by billing cycle. Fake data only.
import React, { type ReactElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CreditCard, Loan, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/cardService', async (orig) => ({ ...(await orig<object>()), deleteCard: vi.fn(async () => {}) }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), updateTransaction: vi.fn(async () => {}), deleteTransaction: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)
vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: () => {} })

// On the server zustand reads each store's initial state. Read the state set by the test instead.
const { useSyncExternalStore } = React
const useLiveSnapshot: typeof useSyncExternalStore = (subscribe, getSnapshot) => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
Object.assign(React, { useSyncExternalStore: useLiveSnapshot })
afterAll(() => Object.assign(React, { useSyncExternalStore }))

// Keeps the PaySheet form, so a test can submit it as it first opens ("ตามยอด" is picked).
let submit: (e: { preventDefault: () => void }) => void
vi.mock('../../components/ui/Sheet', async (original) => {
  const real = await original<typeof import('../../components/ui/Sheet')>()
  return { ...real, Sheet: (props: Parameters<typeof real.Sheet>[0]) => ((submit = (props.children as ReactElement<{ onSubmit: typeof submit }>).props.onSubmit), real.Sheet(props)) }
})

const { deleteCard, payBill, useData, whenSaved } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { CardsTab } = await import('./CardsTab')
const { PaySheet } = await import('./PaySheet')
const { cardView } = await import('../../lib/calculators')
const { cycleView } = await import('../../lib/billingCycle')
const { payMax, payNote } = await import('./payNote')
const { walletBalance } = await import('../../lib/wallets')

// Today 20 Dec 2569; months are 0-based.
const TODAY = new Date(2026, 11, 20, 12)
const at = (m: number, day: number, y = 2026) => new Date(y, m, day, 12).toISOString()
const card = (over: Partial<CreditCard>): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'ธนาคารตัวอย่าง', card_name: 'บัตร', last_four_digits: '0000', card_color: '#000000',
  credit_limit: 80000, initial_balance: 0, interest_rate: 16, statement_day: 3, due_day: 23, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: at(11, 20), type: 'EXPENSE', category: 'อาหาร', category_id: null, item_title: 'x', amount: 100,
  payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const charge = (cardId: string, amount: number, date: string, over: Partial<Transaction> = {}) => tx({ amount, tx_date: date, payment_method: 'CREDIT_CARD', card_id: cardId, ...over })
const pay = (cardId: string, amount: number, date: string) =>
  tx({ type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', amount, tx_date: date, card_id: cardId, metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } } })

const A = card({ id: 'A', card_name: 'บัตรเอ', initial_balance: 9300, sort_order: 0 })
const B = card({ id: 'B', card_name: 'บัตรบี', statement_day: 24, due_day: 10, credit_limit: 30000, sort_order: 1 })
const C = card({ id: 'C', card_name: 'บัตรซี', statement_day: 10, due_day: 25, credit_limit: 20000, sort_order: 2 })
const carLoan: Loan = {
  id: 'l', user_id: 'u', type: 'car', name: 'รถทดลอง', lender: null, base_balance: 300000, monthly_amount: 6200, due_day: 28, interest_rate: null,
  total_months: 48, paid_months: 10, sort_order: 0, created_at: '',
}
const example = () => [
  charge('A', 400, at(11, 1)), charge('A', 300, at(11, 3)), charge('A', 1000, at(11, 4)), charge('A', 800, at(11, 20)),
  charge('B', 3000, at(10, 10)), pay('B', 3000, at(11, 8)), charge('B', 1000, at(11, 5)), charge('B', 1500, at(11, 15)),
  charge('C', 400, at(11, 19)),
]

const setup = (cardId: string, over: { transactions?: Transaction[]; today?: Date; cards?: CreditCard[]; loans?: Loan[] } = {}) => {
  useUi.setState({ today: over.today ?? TODAY, accountTab: 'cards', debtTab: 'card', cardId, sheets: [] })
  useData.setState({ cards: over.cards ?? [A, B, C], loans: over.loans ?? [carLoan], transactions: over.transactions ?? example(), installments: [], subscriptions: [], accounts: [], user: { id: 'u' }, status: 'ready' } as never)
}
const render = () => renderToStaticMarkup(<CardsTab />)
const show = (cardId: string, over: Parameters<typeof setup>[1] = {}) => (setup(cardId, over), render())
const text = (html: string) => html.replace(/<[^>]+>/g, '')
const carouselCard = (html: string, name: string) => html.match(new RegExp(`aria-label="ดูรายละเอียดบัตร ${name}".*?</button>`))?.[0] ?? ''
const section = (html: string, label: string) => text(html.match(new RegExp(`<section aria-label="${label}".*?</section>`))?.[0] ?? '')
const box = (html: string) => text(html.match(/<div role="region" aria-label="บิลที่ยังต้องจ่าย".*?<\/div>/)?.[0] ?? '')
/** The limit box (JJ-152) as one line: "วงเงิน ฿X · วงเงินคงเหลือ฿Y". */
const freeText = (html: string) => {
  const t = section(html, 'วงเงิน')
  const head = t.match(/^(วงเงิน|วงเงินร่วม \(\d+ ใบ\)) ฿[\d,]+/)?.[0]
  const free = t.match(/(วงเงินคงเหลือ|เกินวงเงิน)฿[\d,]+/)?.[0]
  return head && free ? `${head} · ${free}` : undefined
}

beforeEach(() => {
  seq = 0
})

describe('dates', () => {
  it('B: statement day 24 not reached, bill of 24 Nov and all Dec charges this cycle', () => {
    const html = show('B')
    expect(section(html, 'บิลล่าสุด')).toContain('บิลวันที่ 24 พ.ย. 69 · ครบกำหนดจ่าย 10 ธ.ค. 69')
    const cycle = section(html, 'ยอดรูดรอบนี้')
    expect(cycle).toContain('~฿2,500')
    expect(cycle).toContain('ตัดยอด 24 ธ.ค. 69 · ครบกำหนด 10 ม.ค. 70')
  })

  it('due today: "วันนี้"', () => {
    expect(section(show('A', { today: new Date(2026, 11, 23, 12) }), 'บิลล่าสุด')).toContain('ครบกำหนดจ่าย 23 ธ.ค. 69 · วันนี้')
  })

  it('year rollover: on 2 Jan 70 A is overdue 10 days, carousel still "จ่าย ~฿10,000" and not red', () => {
    const html = show('A', { today: new Date(2027, 0, 2, 12) })
    expect(section(html, 'บิลล่าสุด')).toContain('ครบกำหนดไปแล้ว 10 วัน')
    expect(section(html, 'ยอดรูดรอบนี้')).toContain('ตัดยอด 3 ม.ค. 70 · ครบกำหนด 23 ม.ค. 70')
    const a = carouselCard(html, 'บัตรเอ')
    expect(text(a)).toContain('จ่าย ~฿10,000')
    expect(a).not.toMatch(/rose|red-/)
  })

  it('statement day 31 in February: bill of 31 ม.ค. 70, next cut 28 ก.พ. 70', () => {
    const F = card({ id: 'F', card_name: 'บัตรเอฟ', statement_day: 31, due_day: 15, initial_balance: 2000 })
    const html = show('F', { cards: [F], loans: [], transactions: [], today: new Date(2027, 1, 20, 12) })
    expect(section(html, 'บิลล่าสุด')).toContain('บิลวันที่ 31 ม.ค. 70 · ครบกำหนดจ่าย 15 ก.พ. 70')
    expect(section(html, 'ยอดรูดรอบนี้')).toContain('ตัดยอด 28 ก.พ. 70')
  })

  // PO: a nearest due date already passed reads "ครบกำหนด", not "ครบถัดไป".
  it('overdue A: top box "ครบกำหนด 23 ธ.ค." on 26 Dec (past date)', () => {
    const html = box(show('A', { today: new Date(2026, 11, 26, 12) }))
    expect(html).toContain('ครบกำหนด 23 ธ.ค.')
    expect(html).not.toContain('ครบถัดไป')
  })
  it('due today: top box keeps "ครบถัดไป 23 ธ.ค."', () => {
    expect(box(show('A', { today: new Date(2026, 11, 23, 12) }))).toContain('ครบถัดไป 23 ธ.ค.')
  })
})

describe('amounts', () => {
  it('new card with a typed balance and no chat rows: no ~', () => {
    const N = card({ id: 'N', card_name: 'บัตรใหม่', initial_balance: 5000 })
    const html = show('N', { cards: [N], loans: [], transactions: [] })
    expect(text(carouselCard(html, 'บัตรใหม่'))).toContain('จ่าย ฿5,000')
    expect(section(html, 'บิลล่าสุด')).toContain('ต้องจ่ายรอบนี้฿5,000')
    expect(section(html, 'ยอดรูดรอบนี้')).toContain('~฿0')
  })

  it('new card with balance 0 added after its statement day: noBill, box empty', () => {
    const html = show('C', { cards: [C], loans: [], transactions: [] })
    expect(text(carouselCard(html, 'บัตรซี'))).toContain('ยังไม่มีบิล')
    expect(section(html, 'บิลล่าสุด')).toContain('บิลแรกจะออกวันที่ 10 ม.ค. 70')
    expect(box(html)).toContain('ไม่มีบิลที่ยังต้องจ่าย')
  })

  it('statement bill ฿700.25 paid ฿200: "จ่ายแล้ว ฿200 จาก ฿700.25", ฿500.25 left, satang everywhere', () => {
    const S = card({ id: 'S', card_name: 'บัตรเอส' })
    const imported = charge('S', 700.25, at(11, 2), { metadata: { statement: { fp: 'f', line: '1', at: new Date(2026, 11, 5, 10).toISOString(), period: '2026-12-03' } } })
    const html = show('S', { cards: [S], loans: [], transactions: [imported, pay('S', 200, at(11, 10))] })
    const bill = section(html, 'บิลล่าสุด')
    expect(bill).toContain('จ่ายแล้ว ฿200 จาก ฿700.25')
    expect(bill).toContain('ต้องจ่ายรอบนี้฿500.25')
    expect(bill).not.toContain('~฿500')
    expect(text(carouselCard(html, 'บัตรเอส'))).toContain('จ่าย ฿500.25')
    expect(box(html)).toContain('฿500.25')
  })

  it('A paid ฿4,000 then ฿6,000: carousel "จ่ายครบแล้ว", box only the loan', () => {
    const html = show('A', { transactions: [...example(), pay('A', 4000, at(11, 10)), pay('A', 6000, at(11, 18))] })
    expect(text(carouselCard(html, 'บัตรเอ'))).toContain('จ่ายครบแล้ว')
    expect(section(html, 'บิลล่าสุด')).toContain('จ่ายครบแล้ว ฿10,000')
    expect(box(html)).toContain('ครบถัดไป 28 ธ.ค.฿6,200')
  })

  it('overpaid ฿2,000: this cycle lowered from ~฿1,800 to ~฿0 (floor 0), no pay button', () => {
    const html = show('A', { transactions: [...example(), pay('A', 12000, at(11, 20))] })
    expect(section(html, 'ยอดรูดรอบนี้')).toContain('~฿0')
    expect(section(html, 'บิลล่าสุด')).not.toContain('ชำระบิล')
    expect(text(carouselCard(html, 'บัตรเอ'))).toContain('จ่ายครบแล้ว')
  })
})

describe('deleting cards', () => {
  it('deleting the card open in detail: back to the first card, its bill leaves the box', async () => {
    setup('A')
    await deleteCard('A')
    expect(useUi.getState().cardId).toBeNull()
    const html = render()
    expect(html).not.toContain('ดูรายละเอียดบัตร บัตรเอ')
    expect(text(html)).toContain('บัตรเครดิต 2 ใบ')
    expect(box(html)).toContain('ครบถัดไป 28 ธ.ค.฿6,200')
    // Detail shows B, the first card left; A's old rows (card_id null) don't count anywhere.
    expect(section(html, 'บิลล่าสุด')).toContain('จ่ายครบแล้ว ฿3,000')
  })

  it('last card deleted with a loan: box shows the loan only, no card detail', async () => {
    setup('C', { cards: [C] })
    await deleteCard('C')
    const html = render()
    expect(box(html)).toContain('บิลที่ยังต้องจ่าย (บัตร + สินเชื่อ)')
    expect(box(html)).toContain('ครบถัดไป 28 ธ.ค.฿6,200')
    expect(html).not.toContain('<section aria-label="บิลล่าสุด"')
    expect(text(html)).toContain('เพิ่มบัตรใบแรก')
  })

  it('last card deleted, no loans: "ไม่มีบิลที่ยังต้องจ่าย"', async () => {
    setup('A', { cards: [A], loans: [] })
    await deleteCard('A')
    expect(box(render())).toBe('ไม่มีบิลที่ยังต้องจ่าย')
  })

  it('shared limit, the other card deleted: A alone, "วงเงิน ฿80,000 · วงเงินว่าง ฿68,200", no "ใช้โดย"', async () => {
    const A2 = { ...A, limit_group: 'g' }
    const D = card({ id: 'D', card_name: 'บัตรดี', limit_group: 'g', sort_order: 3 })
    setup('A', { cards: [A2, B, C, D], transactions: [...example(), charge('D', 2000, at(11, 10))] })
    expect(freeText(render())).toBe('วงเงินร่วม (2 ใบ) ฿80,000 · วงเงินคงเหลือ฿66,200')
    await deleteCard('D')
    useUi.setState({ cardId: 'A' })
    const html = render()
    expect(freeText(html)).toBe('วงเงิน ฿80,000 · วงเงินคงเหลือ฿68,200')
    expect(text(html)).not.toContain('บัตรดี')
  })
})

describe('words (money rules 1 and 5)', () => {
  const banned = ['ยอดที่ยังต้องชำระ', 'คงเหลือ', 'วันสรุปยอด', 'ค้างชำระ', 'เลยกำหนด', 'ใช้ได้อีก']
  const S = card({ id: 'S', card_name: 'บัตรเอส' })
  const imported = charge('S', 700.25, at(11, 2), { metadata: { statement: { fp: 'f', line: '1', at: at(11, 5), period: '2026-12-03' } } })
  const states: [string, string, Parameters<typeof setup>[1]][] = [
    ['partial', 'A', { transactions: [...example(), pay('A', 4000, at(11, 20))] }],
    ['overdue', 'A', { today: new Date(2026, 11, 26, 12) }],
    ['overpaid', 'A', { transactions: [...example(), pay('A', 12000, at(11, 20))] }],
    ['noBill', 'C', {}],
    ['paid', 'B', {}],
    ['statement', 'S', { cards: [S], loans: [], transactions: [imported] }],
  ]
  it.each(states)('%s: no banned words, "ว่าง" only inside "วงเงินว่าง"', (_, id, over) => {
    // "วงเงินคงเหลือ" is the bank app's word for the limit left (JJ-152 design).
    const page = text(show(id, over)).replaceAll('วงเงินคงเหลือ', '')
    for (const word of banned) expect(page).not.toContain(word)
    expect(page.replaceAll('วงเงินว่าง', '')).not.toContain('ว่าง')
  })
})

describe('PaySheet', () => {
  it('partial-paid A: submitting "ตามยอด" saves ฿6,000 (the due), not the whole bill, and A is then paid', async () => {
    const rows = [...example(), pay('A', 4000, at(11, 10))]
    setup('A', { transactions: rows })
    const html = text(renderToStaticMarkup(<PaySheet card={cardView(A, [], [], rows, TODAY)} />))
    expect(html).toContain('ยืนยันชำระ ฿6,000')
    expect(html).not.toContain('ยอดที่ระบุเกินยอดที่ต้องชำระ')
    submit({ preventDefault: () => {} })
    await whenSaved()
    const saved = useData.getState().transactions.at(-1)!
    expect(saved).toMatchObject({ type: 'CARD_BILL_PAYMENT', card_id: 'A', amount: 6000 })
    expect(saved.metadata.payment).toMatchObject({ pay_type: 'full', installment_amount: 0 })
    const all = useData.getState().transactions
    expect(cycleView(cardView(A, [], [], all, TODAY), all, TODAY)).toMatchObject({ due: 0, overpaid: 0, state: 'paid' })
  })

  it('statement bill with satang: "ตามยอด" is ฿500.25 exactly', () => {
    const S = card({ id: 'S', card_name: 'บัตรเอส' })
    const rows = [charge('S', 700.25, at(11, 2), { metadata: { statement: { fp: 'f', line: '1', at: at(11, 5), period: '2026-12-03' } } }), pay('S', 200, at(11, 10))]
    setup('S', { cards: [S], loans: [], transactions: rows })
    expect(text(renderToStaticMarkup(<PaySheet card={cardView(S, [], [], rows, TODAY)} />))).toContain('ยืนยันชำระ ฿500.25')
  })

  it('bill paid and nothing charged since: nothing to submit, no payment saved', async () => {
    const rows = example().filter((t) => !(t.card_id === 'B' && t.type === 'EXPENSE' && t.tx_date > at(10, 24)))
    setup('B', { transactions: rows })
    expect(section(render(), 'บิลล่าสุด')).not.toContain('ชำระบิล')
    const html = renderToStaticMarkup(<PaySheet card={cardView(B, [], [], rows, TODAY)} />)
    expect(html).toMatch(/<button disabled=""[^>]*>ระบุยอดที่จะชำระ/)
    submit({ preventDefault: () => {} })
    await whenSaved()
    expect(useData.getState().transactions).toHaveLength(rows.length)
  })
})

// JJ-63: paying "ยอดรูดรอบนี้" ahead, up to `max` = due + cycleSpend.
describe('pay ahead', () => {
  const sheet = (c: CreditCard, rows: Transaction[], today = TODAY) => text(renderToStaticMarkup(<PaySheet card={cardView(c, [], [], rows, today)} />))
  const cycle = (c: CreditCard, rows: Transaction[], today = TODAY) => cycleView(cardView(c, [], [], rows, today), rows, today)
  const note = (amount: number, due: number, cycleSpend: number, minimum = 0) =>
    payNote(amount, { due, max: payMax({ due, cycleSpend }), minimum, custom: true, interestRate: 16 })

  it('noBill C: button, two options, "ยอดรูดรอบนี้ทั้งหมด" ฿400 by default, cut-off date instead of due date', () => {
    setup('C')
    expect(section(render(), 'บิลล่าสุด')).toContain('ชำระบิล')
    const html = sheet(C, example())
    expect(html).toContain('ยอดรูดรอบนี้ทั้งหมดจ่ายล่วงหน้า หักจากบิลรอบหน้า฿400')
    expect(html).toContain('ระบุเอง')
    expect(html).not.toContain('ขั้นต่ำ')
    expect(html).not.toContain('ตามยอด')
    expect(html).not.toContain('ดอกเบี้ย')
    expect(html).toContain('ตัดยอด 10 ม.ค. 70')
    expect(html).not.toContain('ครบกำหนด')
    expect(html).toContain('ยืนยันชำระ ฿400')
  })

  it('noBill C: paying ahead saves "custom", empties this cycle, shows the overpayment and frees the limit', async () => {
    const wallet = { id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'บัญชีหลัก', institution: null, base_amount: 5000, value_updated_at: null, sort_order: 0, color: 0, show_in_chat: true, is_default: true, created_at: '' }
    setup('C')
    useData.setState({ accounts: [wallet] } as never)
    const before = freeText(render())
    sheet(C, example())
    submit({ preventDefault: () => {} })
    await whenSaved()
    const rows = useData.getState().transactions
    expect(rows.at(-1)).toMatchObject({ type: 'CARD_BILL_PAYMENT', card_id: 'C', amount: 400, account_id: 'w' })
    expect(rows.at(-1)!.metadata.payment).toMatchObject({ pay_type: 'custom' })
    expect(cycle(C, rows)).toMatchObject({ due: 0, overpaid: 400, cycleSpend: 0 })
    expect(walletBalance(wallet as never, rows)).toBe(walletBalance(wallet as never, example()) - 400)
    const html = render()
    expect(section(html, 'ยอดรูดรอบนี้')).toContain('~฿0')
    expect(section(html, 'บิลล่าสุด')).toContain('จ่ายล่วงหน้า ฿400 หักจากบิลรอบหน้า')
    expect(section(html, 'บิลล่าสุด')).not.toContain('ชำระบิล')
    expect(before).toBe('วงเงิน ฿20,000 · วงเงินคงเหลือ฿19,600')
    expect(freeText(html)).toBe('วงเงิน ฿20,000 · วงเงินคงเหลือ฿20,000')
    // The next bill (10 Jan) nets the payment once: ฿400 charged − ฿400 paid ahead.
    const jan = new Date(2027, 0, 11, 12)
    expect(cycle(C, rows, jan)).toMatchObject({ bill: 0, due: 0, cycleSpend: 0 })
  })

  it('paid B: button, "ยอดรูดรอบนี้ทั้งหมด" ฿2,500 by default, saved as "custom"', async () => {
    setup('B')
    expect(section(render(), 'บิลล่าสุด')).toContain('ชำระบิล')
    expect(sheet(B, example())).toContain('ยืนยันชำระ ฿2,500')
    submit({ preventDefault: () => {} })
    await whenSaved()
    const rows = useData.getState().transactions
    expect(rows.at(-1)).toMatchObject({ card_id: 'B', amount: 2500 })
    expect(rows.at(-1)!.metadata.payment).toMatchObject({ pay_type: 'custom' })
    expect(cycle(B, rows)).toMatchObject({ due: 0, overpaid: 2500, cycleSpend: 0, state: 'paid' })
  })

  it('unpaid A: the three options and "ตามยอด" default are unchanged (due, not max)', () => {
    setup('A')
    const html = sheet(A, example())
    expect(html).toContain('ขั้นต่ำ')
    expect(html).toContain('ระบุเอง')
    expect(html).toContain('ตามยอด (เต็มจำนวน)ไม่เสียดอกเบี้ย฿10,000')
    expect(html).not.toContain('ยอดรูดรอบนี้ทั้งหมด')
    expect(html).toContain('ยืนยันชำระ ฿10,000')
    expect(html).toContain('ครบกำหนด 23 ธ.ค. 69')
  })

  it('partial A: ฿6,000 due + ฿1,800 this cycle, max ฿7,800; the overpayment comes off the next bill once', async () => {
    const rows = [...example(), pay('A', 4000, at(11, 10))]
    const v = cycle(A, rows)
    expect(v.state).toBe('partial')
    expect(payMax(v)).toBe(7800)
    setup('A', { transactions: rows })
    await payBill(cardView(A, [], [], rows, TODAY), 6500, 'custom')
    await whenSaved()
    const all = useData.getState().transactions
    expect(cycle(A, all)).toMatchObject({ due: 0, overpaid: 500, cycleSpend: 1300, state: 'paid' })
    // Bill of 3 Jan: ฿1,800 charged − ฿500 paid ahead.
    expect(cycle(A, all, new Date(2027, 0, 5, 12))).toMatchObject({ bill: 1300, due: 1300 })
  })

  it('notes: neutral overpayment up to max, rose above it, amber below the bill', () => {
    expect(note(7800, 6000, 1800)).toEqual({ tone: 'neutral', text: 'จ่ายล่วงหน้า ฿1,800 จะหักจากบิลรอบหน้า' })
    expect(note(6500, 6000, 1800)).toEqual({ tone: 'neutral', text: 'จ่ายล่วงหน้า ฿500 จะหักจากบิลรอบหน้า' })
    expect(note(7800.01, 6000, 1800)).toEqual({ tone: 'rose', text: 'ยอดที่ระบุเกินยอดที่จ่ายได้ (฿7,800)' })
    expect(note(6000, 6000, 1800)).toBeNull()
    expect(note(5000, 6000, 1800)?.tone).toBe('amber')
    expect(note(100, 6000, 1800, 800)?.text).toContain('ต่ำกว่ายอดขั้นต่ำ')
    // No bill: no minimum, interest or overpayment note, only the max.
    expect(note(100, 0, 400)).toBeNull()
    expect(note(400, 0, 400)).toBeNull()
    expect(note(400.01, 0, 400)?.tone).toBe('rose')
  })

  it('satang: paying exactly max is accepted and leaves this cycle at ฿0', async () => {
    const S = card({ id: 'S', card_name: 'บัตรเอส' })
    const rows = [charge('S', 700.25, at(11, 2)), charge('S', 99.5, at(11, 5)), pay('S', 200, at(11, 10))]
    const v = cycle(S, rows)
    expect(v).toMatchObject({ due: 500.25, cycleSpend: 99.5 })
    expect(payMax(v)).toBe(599.75)
    expect(note(599.75, v.due, v.cycleSpend)?.tone).toBe('neutral')
    setup('S', { cards: [S], loans: [], transactions: rows })
    await payBill(cardView(S, [], [], rows, TODAY), 599.75, 'custom')
    await whenSaved()
    expect(cycle(S, useData.getState().transactions)).toMatchObject({ due: 0, cycleSpend: 0 })
  })
})
