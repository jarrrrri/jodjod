import { describe, expect, it } from 'vitest'
import { parseLines } from './parse'

// Made-up CardX statements in the shape pdf.js gives for real ones: names, card numbers,
// shops and amounts are fake.
const HEADER = [
  'CardX Contact Center Tel. 0000 | CardX CREDIT CARD STATEMENT',
  'CENTER 10 DAYS BEFORE PAYMENT DUE DATE | CARD NUMBER | CARD TYPE | TOTAL CREDIT LIMIT',
  '5555 55XX XXXX 1111 | CardX FAKE CARD | 40,000 | 60,000',
  'กรุงเทพมหานคร 10000 | CLOSING DATE (D/M/Y) | MINIMUM PAYMENT | PAYMENT DATE (D/M/Y)',
  'OVER PAYMENT ()',
  '23/11/26 | 9,510.48 | 1,000.00 | 13/12/26',
]

const ONE_PAGE = [
  ...HEADER,
  'POSTING DATE | TRANS DATE | DESCRIPTION | AMOUNT',
  'PREVIOUS BALANCE | 10,000.00',
  '24/10 | 24/10 | Payment received from Fake App | 4,000.00',
  '29/10 | 28/10 | FAKE SHOP SOMEWHERE USA | 375.20',
  '12/11 | 11/11 | FAKE SUB SOMEWHERE USA | USD | 21.40 | 741.40',
  '17/11 | 13/11 | REFUND FAKE STORE TOKYO JPN | JPY | 447.00 | 96.59',
  '04/11 | 04/11 | Cash Adv Fee | 347.75',
  '04/11 | 04/11 | Interest Rebate | 5.28',
  '05/11 | 05/11 | Fake Transfer | 008/010 | 2,000.00',
  '05/11 | 05/11 | IPP Interest 008/010 | 148.00',
  'TOTAL BALANCE | 9,510.48',
]

const TWO_PAGES = [
  ...HEADER.map((l) => l.replace('9,510.48', '10,460.48')),
  'POSTING DATE | TRANS DATE | DESCRIPTION | AMOUNT',
  'PREVIOUS BALANCE | 10,000.00',
  '24/10 | 24/10 | Payment received from Fake App | 4,000.00',
  '05/11 | 05/11 | Fake Transfer | 008/010 | 2,000.00',
  '05/11 | 05/11 | IPP Interest 008/010 | 148.00',
  'Page 1/2',
  // Each page repeats the header.
  ...HEADER.map((l) => l.replace('9,510.48', '10,460.48')),
  'POSTING DATE | TRANS DATE | DESCRIPTION | AMOUNT',
  '05/11 | 05/11 | Fake Transfer | 003/010 | 1,000.00',
  '05/11 | 05/11 | IPP Interest 003/010 | 50.00',
  '10/11 | 09/11 | FAKE SHOP SOMEWHERE | 1,262.48',
  'TOTAL BALANCE | 10,460.48',
  'Page 2/2',
  // The payment slip: a reference number shaped like a card number.
  'REFERENCE NUMBER | 5555 55XX XXXX 9999',
  'TOTAL BALANCE | 10,460.48',
]

describe('parseLines: CardX', () => {
  const s = parseLines(ONE_PAGE)

  it('reads the card, dates and totals from the header', () => {
    expect(s).toMatchObject({ bank: 'cardx', statementDate: '2026-11-23', dueDate: '2026-12-13', creditLimit: 60000 })
    expect(s.cards).toHaveLength(1)
    expect(s.cards[0]).toMatchObject({ last4: '1111', product: 'CardX FAKE CARD', previousBalance: 10000, totalBalance: 9510.48, minimumPayment: 1000, balanceChecks: true })
  })

  it('counts payments, refunds and rebates as money in, though they carry no sign', () => {
    expect(s.cards[0].lines.map((l) => [l.kind, l.amount])).toEqual([
      ['payment', -4000], ['purchase', 375.2], ['purchase', 741.4], ['credit', -96.59],
      ['fee', 347.75], ['credit', -5.28], ['installment', 2000], ['installment', 148],
    ])
  })

  it('reads the post date first, then the day the card was used', () => {
    expect(s.cards[0].lines[1]).toMatchObject({ postDate: '2026-10-29', txDate: '2026-10-28', description: 'FAKE SHOP SOMEWHERE USA' })
  })

  it('reads foreign amounts', () => {
    const [, , sub, refund] = s.cards[0].lines
    expect(sub.foreign).toEqual({ currency: 'USD', amount: 21.4 })
    expect(refund).toMatchObject({ description: 'REFUND FAKE STORE TOKYO JPN', foreign: { currency: 'JPY', amount: 447 } })
  })

  it('reads installments', () => {
    const inst = s.cards[0].lines.filter((l) => l.kind === 'installment')
    expect(inst.map((l) => [l.description, l.installment])).toEqual([
      ['Fake Transfer', { period: 8, of: 10, part: 'principal' }],
      ['IPP Interest 008/010', { period: 8, of: 10, part: 'interest' }],
    ])
  })

  it('reads rows across pages, skips the repeated header and keeps the card from the header', () => {
    const two = parseLines(TWO_PAGES)
    expect(two.cards).toHaveLength(1)
    expect(two.cards[0]).toMatchObject({ last4: '1111', totalBalance: 10460.48, balanceChecks: true })
    expect(two.cards[0].lines).toHaveLength(6)
  })

  it('keeps two plans with the same name apart by period', () => {
    const lines = parseLines(TWO_PAGES).cards[0].lines.filter((l) => l.kind === 'installment')
    const principal = lines.filter((l) => l.installment?.part === 'principal')
    expect(principal.map((l) => [l.description, l.installment?.period, l.amount])).toEqual([['Fake Transfer', 8, 2000], ['Fake Transfer', 3, 1000]])
    for (const interest of lines.filter((l) => l.installment?.part === 'interest')) {
      const plan = principal.filter((p) => p.installment?.period === interest.installment?.period && p.installment?.of === interest.installment?.of && p.postDate === interest.postDate)
      expect(plan).toHaveLength(1)
    }
  })

  it('puts rows from a month after the statement in the year before', () => {
    const jan = parseLines(ONE_PAGE.map((l) => l.replace('23/11/26', '23/01/27').replace('13/12/26', '13/02/27').replace('29/10 | 28/10', '20/12 | 19/12').replace('04/11 | 04/11 | Cash', '05/01 | 05/01 | Cash')))
    expect(jan).toMatchObject({ statementDate: '2027-01-23', dueDate: '2027-02-13' })
    expect(jan.cards[0].lines[1]).toMatchObject({ postDate: '2026-12-20', txDate: '2026-12-19' })
    expect(jan.cards[0].lines[4]).toMatchObject({ postDate: '2027-01-05', kind: 'fee' })
  })

  it('reads an overpayment in brackets as money owed back', () => {
    const over = parseLines([
      ...HEADER.map((l) => l.replace('9,510.48 | 1,000.00', '(1,234.00) | 0.00')),
      'PREVIOUS BALANCE | 0.00',
      '24/10 | 24/10 | Payment received from Fake App | 1,234.00',
      'TOTAL BALANCE | (1,234.00)',
    ])
    expect(over.cards[0]).toMatchObject({ previousBalance: 0, totalBalance: -1234, minimumPayment: 0, balanceChecks: true })
  })

  it('takes a printed minus, CR or brackets as money in too', () => {
    const marked = parseLines([
      ...HEADER.map((l) => l.replace('9,510.48', '100.00')),
      'PREVIOUS BALANCE | 400.00',
      '01/11 | 01/11 | FAKE ADJUSTMENT | -100.00',
      '02/11 | 02/11 | FAKE ADJUSTMENT | 100.00 CR',
      '03/11 | 03/11 | FAKE ADJUSTMENT | (100.00)',
      'TOTAL BALANCE | 100.00',
    ])
    expect(marked.cards[0].lines.map((l) => [l.kind, l.amount])).toEqual([['credit', -100], ['credit', -100], ['credit', -100]])
    expect(marked.cards[0].balanceChecks).toBe(true)
  })

  it('is read as CardX, not ttb', () => {
    expect(parseLines([...ONE_PAGE, 'Payment via ttb touch']).bank).toBe('cardx')
  })
})
