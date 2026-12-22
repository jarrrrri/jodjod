import { describe, expect, it } from 'vitest'
import type { CreditCard, Transaction } from '../../types/database'
import { cardView } from '../calculators'
import { buildRows, type ImportRow } from './match'
import { parseLines } from './parse'
import type { Statement, StatementLine } from './types'

// Edge cases for the Krungsri parser and the "converted" flag. Every line is made up.
const G = 'ÄĴ¸ÂÎ'

interface Opts {
  closing?: string
  due?: string
  card: string[]
  others?: string[]
  total?: string
  previous?: string
  afterTotal?: string[]
}

function file({ closing = `01 ${G} 2569`, due = `21 ${G} 2569`, card, others = [], total = '1,000.00', previous = '1,000.00', afterTotal = [] }: Opts) {
  return [
    `KFS-X_XX0000000_KFV_01112026_000002 (A) | 0000000000000`,
    `${closing} | ${due}`,
    'Statement Closing DateStatement Closing Date | Payment Due DatePayment Due Date',
    `${G} | 38,000.00 | ${G} | 30,000.00`,
    'Credit Line | Outstanding Balance',
    'Available Credit Line',
    `${G} ${G} | ${previous}`,
    ...card,
    ...others,
    `${G} / Total Payment Due For Credit Card | ${total}`,
    `${G} / Minimum Payment Amount For Credit Card | 500.00`,
    ...afterTotal,
  ]
}

const HEAD = '5555 55XX XXXX 1111 (MR. FAKE NAME)'
const PLAN = '15/10/69 | 01/11/69 | FIRST CHOICE PLAN ON DEMAND | 9,000.00 | 001/003 | 3,000.00'

describe('Krungsri: plan rows', () => {
  // BUG krungsri.ts:~165 (plan row): the line after the plan row is taken as the shop name, so the
  // "Total Payment Due For Credit Card" line is swallowed and the card total, minimum and phase are lost.
  it.fails('reads a plan row that is the last line before the totals, with no subtotal or shop line', () => {
    const s = parseLines(file({ card: [HEAD, PLAN], total: '4,000.00' }))
    expect(s.cards[0]).toMatchObject({ totalBalance: 4000, minimumPayment: 500, balanceChecks: true })
    expect(s.cards[0].lines.map((l) => [l.kind, l.amount])).toEqual([['installment', 3000]])
  })

  it('reads a plan row right before the subtotal', () => {
    const s = parseLines(file({ card: [HEAD, PLAN, 'SUBTOTAL OF 5555 55XX XXXX 1111(MR. FAKE NAME) | 3,000.00'], total: '4,000.00' }))
    expect(s.cards[0].lines[0]).toMatchObject({ kind: 'installment', description: 'FIRST CHOICE PLAN ON DEMAND', amount: 3000 })
    expect(s.cards[0].balanceChecks).toBe(true)
  })

  it('drops a garbled bracket that has an amount at the end of the shop line', () => {
    const withAmount = parseLines(file({ card: [HEAD, PLAN, `SOME SHOP CO., BAN (${G} 3,000.00)`], total: '4,000.00' }))
    expect(withAmount.cards[0].lines[0].description).toBe('FIRST CHOICE PLAN ON DEMAND: SOME SHOP CO., BAN')
  })

  // BUG krungsri.ts shopOf: a bracket cut off before its amount leaves a dangling "(" in the name.
  it.fails('drops a garbled bracket without an amount at the end of the shop line', () => {
    const cutOff = parseLines(file({ card: [HEAD, PLAN, `SOME SHOP CO., BAN (${G}`], total: '4,000.00' }))
    expect(cutOff.cards[0].lines[0].description).toBe('FIRST CHOICE PLAN ON DEMAND: SOME SHOP CO., BAN')
  })

  it('reads the period and total of a plan, and the amount of this period, not the principal', () => {
    const s = parseLines(file({ card: [HEAD, '15/10/69 | 01/11/69 | FIRST CHOICE PLAN ON DEMAND | 120,000.00 | 012/012 | 10,000.00', 'SOME SHOP'], total: '11,000.00' }))
    expect(s.cards[0].lines[0]).toMatchObject({ amount: 10000, installment: { period: 12, of: 12, part: 'principal' } })
  })
})

describe('Krungsri: the loan section after the card total', () => {
  const loan = [
    'Loan / Cash Credit Line | Fake Loan Words',
    `${G} | 2,000.00`,
    `03/10/69 | 03/10/69 | ${G} (${G} 1,000.00 ) | -1,000.00`,
    `${G} / Total Payments | -1,000.00`,
    '5555 55XX XXXX 9999 (MR. FAKE NAME)',
    '20/10/69 | 21/10/69 | SOME LOAN SHOP | 1,500.00',
    '20/10/69 | 21/10/69 | REV-FC PLAN ON DEMAND: SOME LOAN SHOP | -1,500.00',
    '20/10/69 | 01/11/69 | FIRST CHOICE PLAN ON DEMAND | 4,500.00 | 001/003 | 1,500.00',
    'SUBTOTAL FOR 5555 55XX XXXX 9999 (MR. FAKE NAME) | 1,500.00',
    `${G} / Minimum Payment Amount For Credit Card | 9,999.00`,
    `${G} / Total Payment Due For Personal Loan | 2,500.00`,
  ]
  const s = parseLines(file({ card: [HEAD, '11/10/69 | 12/10/69 | SOME SHOP IE | 1,000.00', 'SUBTOTAL FOR 5555 55XX XXXX 1111 (MR. FAKE NAME) | 1,000.00'], total: '2,000.00', afterTotal: loan }))

  it('does not read rows, a second card or a plan from the loans', () => {
    expect(s.cards).toHaveLength(1)
    expect(s.cards[0].last4).toBe('1111')
    expect(s.cards[0].lines.map((l) => l.amount)).toEqual([1000])
    expect(s.hasLoanSection).toBe(true)
  })

  it('keeps the first minimum payment and the card total', () => {
    expect(s.cards[0]).toMatchObject({ totalBalance: 2000, minimumPayment: 500, balanceChecks: true })
  })

  it('says there are no loans when the word Loan is missing', () => {
    expect(parseLines(file({ card: [HEAD, '11/10/69 | 12/10/69 | SOME SHOP IE | 1,000.00'] })).hasLoanSection).toBe(false)
  })
})

describe('Krungsri: dates and big amounts', () => {
  const row = (tx: string, post: string, amount = '100.00') => [HEAD, `${tx} | ${post} | SOME SHOP IE | ${amount}`]

  it('finds a due date in the month after, and in the next year', () => {
    const a = parseLines(file({ closing: `25 ${G} 2569`, due: `15 ${G} 2569`, card: row('20/10/69', '24/10/69'), total: '1,100.00' }))
    expect(a).toMatchObject({ statementDate: '2026-10-25', dueDate: '2026-11-15' })
    const b = parseLines(file({ closing: `25 ${G} 2569`, due: `15 ${G} 2570`, card: row('20/12/69', '24/12/69'), total: '1,100.00' }))
    expect(b).toMatchObject({ statementDate: '2026-12-25', dueDate: '2027-01-15' })
  })

  it('closes on the last day of a 31-day month and is due in the next', () => {
    const s = parseLines(file({ closing: `31 ${G} 2569`, due: `20 ${G} 2569`, card: row('20/10/69', '30/10/69'), total: '1,100.00' }))
    expect(s).toMatchObject({ statementDate: '2026-10-31', dueDate: '2026-11-20' })
  })

  it('skips a month that does not have the day (closing on the 31st, last booked in November)', () => {
    const s = parseLines(file({ closing: `31 ${G} 2569`, due: `20 ${G} 2569`, card: row('20/11/69', '25/11/69'), total: '1,100.00' }))
    expect(s.statementDate).toBe('2026-12-31')
  })

  it('reads amounts with commas in the hundred thousands and millions', () => {
    const s = parseLines(
      file({
        card: [HEAD, '11/10/69 | 12/10/69 | BIG SHOP IE | 123,456.78', '12/10/69 | 13/10/69 | HUGE SHOP IE | 1,234,567.89', `13/10/69 | 14/10/69 | ${G} | -1,000,000.00`],
        total: '359,024.67',
      }),
    )
    expect(s.cards[0].lines.map((l) => l.amount)).toEqual([123456.78, 1234567.89, -1000000])
    expect(s.cards[0].balanceChecks).toBe(true)
  })

  it('adds up to the satang with cents that floats get wrong', () => {
    const s = parseLines(file({ previous: '0.10', card: [HEAD, '11/10/69 | 12/10/69 | SOME SHOP IE | 0.20'], total: '0.30' }))
    expect(s.cards[0].balanceChecks).toBe(true)
  })
})

describe('bank detection', () => {
  const TTB = [
    'ชืŮอผู้ถือบัตร | 411111XXXXXX1234 | วงเงินบัตร | 50,000.00',
    'NAME SURNAME | วันทีŮสรุปยอด | 10 ธ.ค. 69 | ยอดทีŮต้องชําระ | 1,000.00',
    'วันครบกําหนดชําระ | 03 ม.ค. 70 | ยอดชําระขัűนตƇา | 100.00',
    '08 ธ.ค. 69 | 08 ธ.ค. 69 | SOME SHOP BANGKOK TH | 1,000.00 THB',
  ]
  const UOB = [
    'ª´ | ¦»¥°´ ¸ / STATEMENT DATE | 22 NOV 2026',
    '¦»Á¡¤®μ¦ | ªÁ·´ ¦ / TOTAL CREDIT LINE | 100,000',
    'μÎ ®μÎ / PAYMENT DUE DATE | 14 DEC 2026',
    'CARD NUMBER (S) | TOTAL BALANCE | MINIMUM PAYMENT | DIRECT DEBIT ACCOUNT NO. / BANK',
    '5555 55XX XXXX 1111 | 42.00 | 42.00',
    'POST DATE | TRANS DATE | DESCRIPTION | AMOUNT (THB)',
    'UOB PREMIER',
    '5555 55XX XXXX 1111 | FAKE NAME',
    'PREVIOUS BALANCE | 0.00',
    '16 NOV | 15 NOV | MRT-BEM Bangkok | 42.00',
    'TOTAL BALANCE | 42.00',
  ]
  const CARDX = [
    'CardX Contact Center Tel. 0000 | CardX CREDIT CARD STATEMENT',
    '5555 55XX XXXX 1111 | CardX FAKE CARD | 40,000 | 60,000',
    'กรุงเทพมหานคร 10000 | CLOSING DATE (D/M/Y) | MINIMUM PAYMENT | PAYMENT DATE (D/M/Y)',
    '23/11/26 | 42.00 | 10.00 | 13/12/26',
    'POSTING DATE | TRANS DATE | DESCRIPTION | AMOUNT',
    'PREVIOUS BALANCE | 0.00',
    '29/10 | 28/10 | FAKE SHOP SOMEWHERE USA | 42.00',
    'TOTAL BALANCE | 42.00',
  ]

  it('reads ttb, UOB and CardX files as themselves', () => {
    expect(parseLines(TTB).bank).toBe('ttb')
    expect(parseLines(UOB).bank).toBe('uob')
    expect(parseLines(CARDX).bank).toBe('cardx')
  })

  it('does not read them as Krungsri when they carry rows of the same date shape', () => {
    const withRow = [...TTB, '11/10/69 | 12/10/69 | SOME SHOP IE | 699.00']
    expect(parseLines(withRow).bank).toBe('ttb')
  })

  it('reads a Krungsri file as Krungsri even when a shop is named like another bank', () => {
    for (const name of ['UOB SHOP BANGKOK', 'ttb SHOP BANGKOK', 'STATEMENT DATE | CARDX']) {
      const s = parseLines(file({ card: [HEAD, `11/10/69 | 12/10/69 | ${name} | 1,000.00`] }))
      expect(s.bank).toBe('krungsri')
    }
  })

  it('reads a Krungsri file known only by its service code', () => {
    const lines = file({ card: [HEAD, '11/10/69 | 12/10/69 | SOME SHOP IE | 1,000.00'] }).filter((l) => !/Total Payment Due/.test(l))
    expect(parseLines([...lines, 'Service Code : AYCAP | 5555 55XX XXXX 9999']).bank).toBe('krungsri')
  })

  it('still says unknown_bank for text of no bank', () => {
    expect(() => parseLines(['SOME OTHER PAPER', '11/10/69 | 12/10/69 | SOME SHOP IE | 1,000.00'])).toThrow()
  })
})

// The converted flag -------------------------------------------------------------------------

const card: CreditCard = {
  id: 'c1', user_id: 'u', bank_name: 'Krungsri', card_name: 'fake', last_four_digits: '1111', card_color: '#000', credit_limit: 50000,
  initial_balance: 0, interest_rate: 16, statement_day: 1, due_day: 21, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
}
const view = () => cardView(card, [], [], [], new Date(2026, 10, 20, 12))
const ln = (over: Partial<StatementLine>): StatementLine => ({ txDate: '2026-10-15', postDate: '2026-10-16', description: 'SHOP', amount: 100, kind: 'purchase', ...over })
const rev = (over: Partial<StatementLine> = {}) => ln({ postDate: '2026-10-17', description: 'REV-FC PLAN ON DEMAND: SHOP', amount: -100, kind: 'credit', ...over })
const tx = (over: Partial<Transaction>): Transaction => ({
  id: 't1', user_id: 'u', tx_date: new Date(2026, 9, 21, 9).toISOString(), type: 'EXPENSE', category: 'อื่นๆ', category_id: null, item_title: 'ข้าว', amount: 55,
  payment_method: 'CREDIT_CARD', card_id: 'c1', card_name_snapshot: null, is_edited: false, metadata: {}, created_at: '', ...over,
})
const stmt = (lines: StatementLine[]): Statement => ({
  fingerprint: 'fp', bank: 'krungsri', statementDate: '2026-11-01',
  cards: [{ last4: '1111', previousBalance: null, totalBalance: 0, balanceChecks: null, lines }],
})
const rowsOf = (lines: StatementLine[]): ImportRow[] => buildRows(stmt(lines), [view()], { transactions: [], subscriptions: [], custom: [] })
const flags = (lines: StatementLine[]) => rowsOf(lines).map((r) => r.flag)

describe('converted flag: pairing', () => {
  it('does not pair a reversal with a purchase of the same amount on another day of use', () => {
    const rows = rowsOf([ln({ txDate: '2026-10-14', amount: 100 }), rev()])
    expect(rows.map((r) => r.flag)).toEqual([undefined, 'credit'])
    expect(rows[0].on).toBe(true)
    expect(rows[1]).toMatchObject({ locked: true, on: false })
  })

  it('pairs two same-amount purchases of one day with one reversal: only one purchase is left out', () => {
    const f = flags([ln({}), ln({ description: 'OTHER' }), rev()])
    expect(f.filter((x) => x === 'converted')).toHaveLength(2)
    expect(f.filter((x) => x === undefined)).toHaveLength(1)
  })

  it('pairs a reversal that comes before its purchase in the file', () => {
    expect(flags([rev(), ln({})])).toEqual(['converted', 'converted'])
  })

  it('leaves a reversal with no purchase as a plain credit', () => {
    const rows = rowsOf([rev({ amount: -250 }), ln({ amount: 100 })])
    expect(rows.map((r) => [r.flag, r.on, r.locked])).toEqual([['credit', false, true], [undefined, true, false]])
  })

  it('does not pair by amount alone: same amount, different amount, partial reversal', () => {
    expect(flags([ln({ amount: 100 }), rev({ amount: -99.99 })])).toEqual([undefined, 'credit'])
  })

  it('pairs amounts that differ by float noise only', () => {
    expect(flags([ln({ amount: 0.3 }), rev({ amount: -0.30000000000000004 })])).toEqual(['converted', 'converted'])
  })

  it('pairs only reversals named REV-FC: another credit of the same amount stays a credit', () => {
    expect(flags([ln({}), ln({ description: 'REFUND SHOP', amount: -100, kind: 'credit', postDate: '2026-10-17' })])).toEqual([undefined, 'credit'])
  })

  it('does not pair a cash advance or an installment row with a reversal', () => {
    expect(flags([ln({ kind: 'cash_advance' }), rev()])).toEqual(['cash', 'credit'])
    expect(flags([ln({ kind: 'installment' }), rev()])).toEqual(['inst', 'credit'])
  })

  it('pairs inside one card only', () => {
    const s: Statement = {
      ...stmt([ln({})]),
      cards: [
        { last4: '1111', previousBalance: null, totalBalance: 0, balanceChecks: null, lines: [ln({})] },
        { last4: '2222', previousBalance: null, totalBalance: 0, balanceChecks: null, lines: [rev()] },
      ],
    }
    const rows = buildRows(s, [view(), null], { transactions: [], subscriptions: [], custom: [] })
    expect(rows.map((r) => r.flag)).toEqual([undefined, 'credit'])
  })

  it('pairs a purchase and reversal booked on different days, as they are in the real file', () => {
    expect(flags([ln({ postDate: '2026-10-16' }), rev({ postDate: '2026-10-20' })])).toEqual(['converted', 'converted'])
  })
})

describe('converted flag: older flags are not changed', () => {
  it('still tells every other kind of row apart in a file with a conversion', () => {
    const rows = rowsOf([
      ln({}),
      rev(),
      ln({ txDate: '2026-10-20', description: 'PLAIN SHOP', amount: 55 }),
      ln({ txDate: '2026-10-21', kind: 'installment', description: 'FIRST CHOICE PLAN ON DEMAND', amount: 3000 }),
      ln({ txDate: '2026-10-07', description: 'PAYMENT', amount: -500, kind: 'payment' }),
      ln({ txDate: '2026-10-22', description: 'CASH ADVANCE', amount: 2000, kind: 'cash_advance' }),
      ln({ txDate: '2026-10-23', description: 'Refund', amount: -4.66, kind: 'credit' }),
    ])
    expect(rows.map((r) => [r.flag, r.on, r.payment, r.locked])).toEqual([
      ['converted', false, false, false],
      ['converted', false, false, true],
      [undefined, true, false, false],
      ['inst', false, false, false],
      ['pay', false, true, false],
      ['cash', false, false, false],
      ['credit', false, false, true],
    ])
  })

  it('keeps dup and sub on a purchase that was not converted, beside a conversion', () => {
    const own = tx({})
    const lines = [ln({}), rev(), ln({ txDate: '2026-10-20', description: 'PLAIN SHOP', amount: 55 })]
    const rows = buildRows(stmt(lines), [cardView(card, [], [], [own], new Date(2026, 10, 20, 12))], { transactions: [own], subscriptions: [], custom: [] })
    expect(rows.map((r) => r.flag)).toEqual(['converted', 'converted', 'dup'])
  })

  it('shows done before converted when the file was imported before', () => {
    const own = tx({ tx_date: new Date(2026, 9, 15, 9).toISOString(), amount: 100, metadata: { statement: { fp: 'fp', line: '0:0', at: '', period: '' } } })
    const rows = buildRows(stmt([ln({}), rev()]), [cardView(card, [], [], [own], new Date(2026, 10, 20, 12))], { transactions: [own], subscriptions: [], custom: [] })
    expect(rows.map((r) => r.flag)).toEqual(['done', 'converted'])
  })

  it('does not flag a statement of other banks as converted', () => {
    const rows = rowsOf([ln({ description: 'Cash Back INT Bot', amount: -100, kind: 'credit' }), ln({})])
    expect(rows.map((r) => r.flag)).toEqual(['credit', undefined])
  })
})
