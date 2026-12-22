import { describe, expect, it } from 'vitest'
import { parseLines } from './parse'
import { StatementError } from './types'

// Made-up Krungsri statements in the shape pdf.js gives for real ones. "ÄĴ¸ÂÎ" stands for Thai the
// fonts garble. Names, card numbers, shops and amounts are fake.
const G = 'ÄĴ¸ÂÎ'

function file({ closing = `01 ${G} 2569`, due = `21 ${G} 2569`, card = CARD_ROWS, others = OTHER_ROWS, total = '13,399.34', loan = true } = {}) {
  return [
    `${G}${G} // ${G}`,
    `KFS-X_XX0000000_KFV_01112026_000002 (A) | 0000000000000`,
    `${G} | ${G}`,
    `${closing} | ${due}`,
    'Statement Closing DateStatement Closing Date | Payment Due DatePayment Due Date',
    `Fake header words | ${G} | 16,000.00 | ${G} | 4,000.00`,
    `${G} | 38,000.00 | ${G} | 30,000.00`,
    'Credit Line | Outstanding Balance',
    `${G}${G} / Credit Card | 8,000.00`,
    'Available Credit Line',
    `${G} ${G} | 10,000.00`,
    `07/10/69 | 07/10/69 | ${G} ( ${G} 500.00 ) | -500.00`,
    `${G} / Total Payments | -500.00`,
    ...card,
    ...others,
    `${G} / Interest and Other Fees Amount | 200.34`,
    `${G} / Total Payment Due For Credit Card | ${total}`,
    `${G} / Minimum Payment Amount For Credit Card | 3,500.00`,
    ...(loan
      ? [
          `${G} / ${G} | 50,000.00 | ${G} | 20,000.00`,
          'Loan / Cash Credit Line | Fake Loan Words',
          `${G} | 2,000.00`,
          `03/10/69 | 03/10/69 | ${G} (${G} 1,000.00 ) | -1,000.00`,
          `${G} / Total Payments | -1,000.00`,
          `20/10/69 | 20/10/69 | ${G}${G} | 1,500.00`,
          `${G} / Total Payment Due For Personal Loan | 2,500.00`,
        ]
      : []),
    `Service Code : AYCAP | ${G} | 5555 55XX XXXX 9999`,
  ]
}

const CARD_ROWS = [
  '5555 55XX XXXX 1111 (MR. FAKE NAME)',
  '11/10/69 | 12/10/69 | SOME SHOP IE | 699.00',
  '15/10/69 | 16/10/69 | SOME TRAVEL CO., BANGKOK TH | 9,000.00',
  `${G}${G} -${G}`,
  '15/10/69 | 17/10/69 | REV-FC PLAN ON DEMAND: SOME TRAVEL | -9,000.00',
  'SUBTOTAL FOR 5555 55XX XXXX 1111 (MR. FAKE NAME) | 699.00',
  `${G} / Fake Words | 699.00`,
  '5555 55XX XXXX 1111(MR. FAKE NAME)',
  '15/10/69 | 01/11/69 | FIRST CHOICE PLAN ON DEMAND | 9,000.00 | 001/003 | 3,000.00',
  `SOME TRAVEL CO., BAN (${G} 3,000.00)`,
  'SUBTOTAL OF 5555 55XX XXXX 1111(MR. FAKE NAME) | 3,000.00',
  `${G} FIRST CHOICE PLAN ON DEMAND / Fake | 3,000.00`,
]

const OTHER_ROWS = [
  'X0000-X00000-0/0',
  `02/10/69 | 02/10/69 | ${G} | -4.66`,
  `01/11/69 | 01/11/69 | ${G}/ ${G}ก${G} | 205.00`,
]

describe('parseLines: Krungsri', () => {
  const s = parseLines(file())
  const c = s.cards[0]

  it('reads the header: dates, limit, balances', () => {
    expect(s).toMatchObject({ bank: 'krungsri', statementDate: '2026-11-01', dueDate: '2026-11-21', creditLimit: 38000, hasLoanSection: true })
    expect(c).toMatchObject({ last4: '1111', previousBalance: 10000, totalBalance: 13399.34, minimumPayment: 3500, balanceChecks: true })
  })

  it('reads tx date before post date, in Buddhist-era years', () => {
    const rev = c.lines.find((l) => l.description.startsWith('REV-FC'))
    expect(rev).toMatchObject({ txDate: '2026-10-15', postDate: '2026-10-17', amount: -9000, kind: 'credit' })
  })

  it('tells payments, purchases, installments, interest and credits apart', () => {
    expect(c.lines.map((l) => [l.kind, l.amount])).toEqual([
      ['payment', -500],
      ['purchase', 699],
      ['purchase', 9000],
      ['credit', -9000],
      ['installment', 3000],
      ['credit', -4.66],
      ['interest', 205],
    ])
  })

  it('uses this period of a plan, with the shop from the next line', () => {
    const plan = c.lines.find((l) => l.kind === 'installment')
    expect(plan).toMatchObject({
      description: 'FIRST CHOICE PLAN ON DEMAND: SOME TRAVEL CO., BAN',
      amount: 3000,
      installment: { period: 1, of: 3, part: 'principal' },
      txDate: '2026-10-15',
      postDate: '2026-11-01',
    })
  })

  it('names garbled rows by their kind, never with garbled letters', () => {
    expect(c.lines[0].description).toBe('ชำระบัตร')
    expect(c.lines[5].description).toBe('เครดิต / เงินคืน')
    expect(c.lines[6].description).toBe('ดอกเบี้ยและค่าธรรมเนียม')
    expect(c.lines.some((l) => /[^\s -~\u0E00-\u0E7F]/.test(l.description))).toBe(false)
  })

  it('leaves the loans out', () => {
    expect(c.lines).toHaveLength(7)
    expect(c.lines.some((l) => l.amount === -1000 || l.amount === 1500)).toBe(false)
  })

  it('reads a file without loans', () => {
    const plain = parseLines(file({ loan: false }))
    expect(plain.hasLoanSection).toBe(false)
    expect(plain.cards[0]).toMatchObject({ balanceChecks: true, minimumPayment: 3500 })
  })

  it('takes the month due after the statement month when the day comes earlier', () => {
    const s2 = parseLines(file({ closing: `20 ${G} 2569`, due: `05 ${G} 2569` }))
    expect(s2).toMatchObject({ statementDate: '2026-11-20', dueDate: '2026-12-05' })
  })

  it('crosses into the next year: December rows, a January statement', () => {
    const december = [
      '5555 55XX XXXX 1111 (MR. FAKE NAME)',
      '28/12/69 | 30/12/69 | SOME SHOP IE | 699.00',
      'SUBTOTAL FOR 5555 55XX XXXX 1111 (MR. FAKE NAME) | 699.00',
    ]
    const s3 = parseLines(file({ closing: `01 ${G} 2570`, due: `21 ${G} 2570`, card: december, others: [], total: '10,199.00', loan: false }))
    expect(s3).toMatchObject({ statementDate: '2027-01-01', dueDate: '2027-01-21' })
    expect(s3.cards[0].balanceChecks).toBe(true)
    const s4 = parseLines(file({ closing: `31 ${G} 2569`, due: `10 ${G} 2570`, card: december, others: [], total: '10,199.00', loan: false }))
    expect(s4).toMatchObject({ statementDate: '2026-12-31', dueDate: '2027-01-10' })
  })

  it('stops at the loans and imports nothing when the card total is missing', () => {
    const noTotal = file().filter((l) => !/Total Payment Due For Credit Card/.test(l))
    expect(() => parseLines(noTotal)).toThrow(expect.objectContaining({ code: 'no_lines' }))
  })

  it('stops at the total of a loan even without the loan heading', () => {
    const noHeading = file().filter((l) => !/Total Payment Due For Credit Card|Loan \/ Cash Credit Line/.test(l))
    expect(() => parseLines(noHeading)).toThrow(expect.objectContaining({ code: 'no_lines' }))
  })

  it('does not take an ad that says Loan for a loan section', () => {
    const ad = [...file({ loan: false }), 'Apply now for a Fake Personal Loan at any branch']
    expect(parseLines(ad).hasLoanSection).toBe(false)
  })

  it('notices a total that does not add up', () => {
    expect(parseLines(file({ total: '13,000.00' })).cards[0].balanceChecks).toBe(false)
  })

  it('says no_lines for a Krungsri file without rows', () => {
    const empty = file({ card: [], others: [] }).filter((l) => !/^\d{2}\/\d{2}\/\d{2} \|/.test(l))
    expect(() => parseLines(empty)).toThrow(StatementError)
  })
})
