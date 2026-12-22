import { describe, expect, it } from 'vitest'
import { parseLines } from './parse'
import { StatementError } from './types'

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

  it('finds the card row a few lines below its header', () => {
    const spaced = parseLines(
      ONE_PAGE.flatMap((l) =>
        l.startsWith('CENTER 10 DAYS') ? ['FAKE NOTE 10 DAYS BEFORE PAYMENT DUE DATE | CARD NUMBER | CARD TYPE | TOTAL CREDIT LIMIT', 'FAKE CARD', 'ข้อความ ภาษาไทย'] : [l],
      ),
    )
    expect(spaced).toMatchObject({ creditLimit: 60000 })
    expect(spaced.cards[0]).toMatchObject({ last4: '1111', product: 'CardX FAKE CARD', balanceChecks: true })
  })

  it('does not take the card from the payment slip when the header has none', () => {
    const none = parseLines(ONE_PAGE.filter((l) => !l.startsWith('5555')).concat('REFERENCE NUMBER | 5555 55XX XXXX 9999', '5555 55XX XXXX 9999'))
    expect(none.cards[0].last4).toBe('')
  })

  it('is read as CardX, not ttb', () => {
    expect(parseLines([...ONE_PAGE, 'Payment via ttb touch']).bank).toBe('cardx')
  })
})

// Edge cases added in the QA pass. All lines are made up.
const head = (statement: string, total: string, due: string, minimum = '1,000.00') => [
  ...HEADER.slice(0, 5),
  `${statement} | ${total} | ${minimum} | ${due}`,
  'POSTING DATE | TRANS DATE | DESCRIPTION | AMOUNT',
]

describe('parseLines: CardX edge cases', () => {
  it('reads amounts with thousands separators and millions', () => {
    const s = parseLines([
      ...head('23/11/26', '1,234,567.89', '13/12/26'),
      'PREVIOUS BALANCE | 1,000,000.00',
      '01/11 | 01/11 | FAKE BIG SHOP | 1,234.50',
      '02/11 | 02/11 | FAKE HUGE SHOP | 233,333.39',
      'TOTAL BALANCE | 1,234,567.89',
    ])
    expect(s.cards[0].lines.map((l) => l.amount)).toEqual([1234.5, 233333.39])
    expect(s.cards[0]).toMatchObject({ previousBalance: 1000000, totalBalance: 1234567.89, balanceChecks: true })
  })

  it('reads a limit with no separator and a one-card limit equal to the total', () => {
    const lines = [...HEADER.map((l) => l.replace('40,000 | 60,000', '5000 | 5000')), 'PREVIOUS BALANCE | 0.00', '01/11 | 01/11 | FAKE SHOP | 9,510.48', 'TOTAL BALANCE | 9,510.48']
    expect(parseLines(lines).creditLimit).toBe(5000)
  })

  it('puts December rows of a January statement in the year before, for post and use date alike', () => {
    const s = parseLines([
      ...head('05/01/27', '300.00', '25/01/27'),
      'PREVIOUS BALANCE | 100.00',
      '02/01 | 31/12 | FAKE SHOP A | 100.00',
      '31/12 | 30/12 | FAKE SHOP B | 100.00',
      '03/01 | 03/01 | FAKE SHOP C | 0.01',
      'TOTAL BALANCE | 300.01',
    ])
    expect(s.cards[0].lines.map((l) => [l.postDate, l.txDate])).toEqual([
      ['2027-01-02', '2026-12-31'], ['2026-12-31', '2026-12-30'], ['2027-01-03', '2027-01-03'],
    ])
  })

  it('keeps day 29 to 31 as written', () => {
    const s = parseLines([
      ...head('31/01/27', '10.00', '20/02/27'),
      'PREVIOUS BALANCE | 0.00',
      '29/01 | 29/01 | FAKE SHOP | 4.00',
      '31/12 | 31/12 | FAKE SHOP | 6.00',
      'TOTAL BALANCE | 10.00',
    ])
    expect(s.cards[0].lines.map((l) => l.postDate)).toEqual(['2027-01-29', '2026-12-31'])
  })

  it('skips headers and stray lines in the middle of the list, on every page', () => {
    const s = parseLines([
      ...head('23/11/26', '600.00', '13/12/26'),
      'PREVIOUS BALANCE | 100.00',
      '01/11 | 01/11 | FAKE SHOP A | 200.00',
      '--- หน้า 2 ---',
      ...HEADER,
      'POSTING DATE | TRANS DATE | DESCRIPTION | AMOUNT',
      'ยอดยกไป | 12/34',
      '',
      'Page 2/3',
      '02/11 | 02/11 | FAKE SHOP B | 300.00',
      ...HEADER,
      'POSTING DATE | TRANS DATE | DESCRIPTION | AMOUNT',
      'ต่อหน้าถัดไป',
      'TOTAL BALANCE | 600.00',
    ])
    expect(s.cards[0].lines.map((l) => l.description)).toEqual(['FAKE SHOP A', 'FAKE SHOP B'])
    expect(s.cards[0]).toMatchObject({ last4: '1111', balanceChecks: true })
  })

  it('ties interest to its own plan when two plans share a name and a day', () => {
    const s = parseLines([
      ...head('23/11/26', '3,225.00', '13/12/26'),
      'PREVIOUS BALANCE | 0.00',
      '05/11 | 05/11 | Fake Transfer | 008/010 | 2,000.00',
      '05/11 | 05/11 | Fake Transfer | 003/012 | 1,000.00',
      '05/11 | 05/11 | IPP Interest 003/012 | 75.00',
      '05/11 | 05/11 | IPP Interest 008/010 | 150.00',
      'TOTAL BALANCE | 3,225.00',
    ])
    const lines = s.cards[0].lines
    expect(s.cards[0].balanceChecks).toBe(true)
    for (const interest of lines.filter((l) => l.installment?.part === 'interest')) {
      const principal = lines.filter((l) => l.installment?.part === 'principal' && l.installment.period === interest.installment?.period && l.installment.of === interest.installment?.of)
      expect(principal).toHaveLength(1)
      expect(principal[0].amount).toBe(interest.amount === 75 ? 1000 : 2000)
    }
  })

  it('keeps interest with no matching principal as an installment interest line', () => {
    const s = parseLines([
      ...head('23/11/26', '48.00', '13/12/26'),
      'PREVIOUS BALANCE | 0.00',
      '05/11 | 05/11 | IPP Interest 004/006 | 48.00',
      'TOTAL BALANCE | 48.00',
    ])
    expect(s.cards[0].lines).toHaveLength(1)
    expect(s.cards[0].lines[0]).toMatchObject({ kind: 'installment', installment: { period: 4, of: 6, part: 'interest' } })
  })

  it('does not take a reference number on the last page for the card', () => {
    const s = parseLines([
      ...ONE_PAGE,
      'PAYMENT SLIP | REFERENCE NUMBER',
      '5555 55XX XXXX 9999',
      'REFERENCE NUMBER | 5555 55XX XXXX 9999 | 9,510.48',
      'CARD NUMBER | 5555 55XX XXXX 8888',
    ])
    expect(s.cards[0].last4).toBe('1111')
    expect(s.cards[0].lines).toHaveLength(8)
  })

  it('does not take the slip page as a card when the header has none', () => {
    const lines = ONE_PAGE.filter((l) => !l.startsWith('5555 55XX XXXX 1111'))
    expect(parseLines([...lines, 'REFERENCE NUMBER | 5555 55XX XXXX 9999']).cards[0].last4).not.toBe('9999')
  })

  it('reports balanceChecks false when the rows do not add up to the total', () => {
    const s = parseLines(ONE_PAGE.map((l) => l.replace('TOTAL BALANCE | 9,510.48', 'TOTAL BALANCE | 9,510.49')))
    expect(s.cards[0].balanceChecks).toBe(false)
  })

  it('reports balanceChecks false when a payment is read as money out', () => {
    const s = parseLines(ONE_PAGE.map((l) => l.replace('Payment received from Fake App', 'Fake incoming transfer')))
    expect(s.cards[0].balanceChecks).toBe(false)
  })

  it('imports unchecked when the PREVIOUS BALANCE amount cannot be read', () => {
    const s = parseLines(ONE_PAGE.map((l) => (l.startsWith('PREVIOUS BALANCE') ? 'PREVIOUS BALANCE | ยอดยกมา' : l)))
    expect(s.cards[0]).toMatchObject({ previousBalance: null, totalBalance: 9510.48, balanceChecks: null })
    expect(s.cards[0].lines).toHaveLength(8)
  })

  it('gives no_lines when there is no PREVIOUS BALANCE line at all', () => {
    expect(() => parseLines(ONE_PAGE.filter((l) => !l.startsWith('PREVIOUS BALANCE')))).toThrow('no_lines')
  })

  it('gives no_lines, not unknown_bank, for a CardX file without its closing-date row', () => {
    expect(() => parseLines(ONE_PAGE.filter((l) => !l.startsWith('23/11/26')))).toThrow('no_lines')
  })

  it('keeps a shop whose name ends in NNN/NNN as a purchase, name and all', () => {
    const s = parseLines([
      ...head('23/11/26', '600.00', '13/12/26'),
      'PREVIOUS BALANCE | 0.00',
      '05/11 | 05/11 | FAKE SHOP 101/202 | 500.00',
      '06/11 | 06/11 | FAKE SHOP | 012/010 | 100.00',
      'TOTAL BALANCE | 600.00',
    ])
    expect(s.cards[0].lines.map((l) => [l.kind, l.description, l.installment])).toEqual([
      ['purchase', 'FAKE SHOP 101/202', undefined],
      ['purchase', 'FAKE SHOP 012/010', undefined],
    ])
  })

  it('rejects a CardX file with no rows', () => {
    expect(() => parseLines([...head('23/11/26', '0.00', '13/12/26'), 'PREVIOUS BALANCE | 0.00', 'TOTAL BALANCE | 0.00'])).toThrow(StatementError)
  })

  it('reads a zero-amount row without making it an installment', () => {
    const s = parseLines([
      ...head('23/11/26', '10.00', '13/12/26'),
      'PREVIOUS BALANCE | 10.00',
      '05/11 | 05/11 | Fake Transfer | 001/010 | 0.00',
      'TOTAL BALANCE | 10.00',
    ])
    expect(s.cards[0].lines[0].kind).not.toBe('installment')
    expect(s.cards[0].balanceChecks).toBe(true)
  })

  it('reads a foreign refund as negative and keeps its foreign amount positive', () => {
    const s = parseLines([
      ...head('23/11/26', '3.41', '13/12/26'),
      'PREVIOUS BALANCE | 100.00',
      '17/11 | 13/11 | REVERSAL FAKE STORE | EUR | 1,000.50 | 96.59',
      'TOTAL BALANCE | 3.41',
    ])
    expect(s.cards[0].lines[0]).toMatchObject({ kind: 'credit', amount: -96.59, foreign: { currency: 'EUR', amount: 1000.5 } })
  })

  it('still reads ttb and UOB files as themselves, even when they mention CardX', () => {
    expect(parseLines(['x | 411111XXXXXX1234 | วงเงินบัตร | 50,000.00', 'NAME | วันทีŮสรุปยอด | 10 ธ.ค. 69 | ยอดทีŮต้องชําระ | 100.00', 'วันครบกําหนดชําระ | 03 ม.ค. 70 | ยอดชําระขัűนตƇา | 100.00', '10 ธ.ค. 69 | 10 ธ.ค. 69 | Payment to CardX via ttb | 100.00 THB']).bank).toBe('ttb')
  })
})
