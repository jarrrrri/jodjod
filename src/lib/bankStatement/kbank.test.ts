import { describe, expect, it } from 'vitest'
import { KBANK_EN_FOOT, KBANK_EN_HEAD, KBANK_EN_ROWS } from './kbank.fixtures'
import { parseBankLines } from './parse'

const KBANK_EN = [...KBANK_EN_HEAD, ...KBANK_EN_ROWS, ...KBANK_EN_FOOT]

describe('KBank savings, English copy', () => {
  it('reads the header, every row and checks the balance', () => {
    const s = parseBankLines(KBANK_EN)
    expect(s).toMatchObject({
      bank: 'kbank',
      accountLast4: '7890',
      holderName: 'MR. SAMPLE TEST',
      periodFrom: '2026-12-01',
      periodTo: '2026-12-15',
      openingBalance: 1500,
      closingBalance: 1416.35,
      balanceChecks: true,
    })
    expect(s.lines.map(({ date, time, amount, balance, kind }) => ({ date, time, amount, balance, kind }))).toEqual([
      { date: '2026-12-03', time: '10:20', amount: -85, balance: 1415, kind: 'out' },
      { date: '2026-12-05', time: '14:05', amount: 500.25, balance: 1915.25, kind: 'in' },
      { date: '2026-12-07', time: '08:00', amount: -200, balance: 1715.25, kind: 'out' },
      { date: '2026-12-09', time: '19:45', amount: -300, balance: 1415.25, kind: 'out' },
      { date: '2026-12-12', time: '06:00', amount: 1.1, balance: 1416.35, kind: 'interest' },
    ])
    expect(s.lines.map((l) => l.key)).toEqual([
      '2026-12-03|10:20|-8500|141500',
      '2026-12-05|14:05|50025|191525',
      '2026-12-07|08:00|-20000|171525',
      '2026-12-09|19:45|-30000|141525',
      '2026-12-12|06:00|110|141635',
    ])
  })

  it('joins wrapped lines to the row above and drops the trailing +', () => {
    const d = parseBankLines(KBANK_EN).lines.map((l) => l.description)
    expect(d[0]).toBe('Transfer Withdrawal · K PLUS · To PromptPay X3333 MR. SAMPLE TEST')
    expect(d[2]).toBe('Direct Debit · Online Direct Debit · To X6666 SAMPLE WALLET CO.,LTD. F+ Ref X7777 SAMPLE WALLET CO., LTD (ODD)')
    expect(d[3]).toBe('Payment · EDC/K SHOP/MYQR · Paid for Ref X5555 SAMPLE SHOP BRANCH')
    expect(d[4]).toBe('Interest Deposit · Automatic Transfer · Ref Code TEST0001')
  })

  it('never turns footer lines into rows or descriptions', () => {
    const s = parseBankLines(KBANK_EN)
    expect(s.lines).toHaveLength(5)
    expect(s.lines.some((l) => /KBPDF|Contact Center|Issued by/.test(l.description))).toBe(false)
  })

  it('a changed amount breaks the balance chain', () => {
    expect(parseBankLines(KBANK_EN.map((l) => l.replace('| 85.00 |', '| 86.00 |'))).balanceChecks).toBe(false)
  })

  it('a changed printed total, count or ending balance fails the check', () => {
    expect(parseBankLines(KBANK_EN.map((l) => l.replace('3 Items | 585.00', '3 Items | 584.00'))).balanceChecks).toBe(false)
    expect(parseBankLines(KBANK_EN.map((l) => l.replace('Total Deposit 2 Items', 'Total Deposit 1 Items'))).balanceChecks).toBe(false)
    expect(parseBankLines(KBANK_EN.map((l) => l.replace('Ending Balance | 1,416.35', 'Ending Balance | 1,416.00'))).balanceChecks).toBe(false)
  })

  it('a second page with the header and footer again reads the same', () => {
    const page2 = KBANK_EN_HEAD.map((l) => l.replace('PAGE/OF 1/1', 'PAGE/OF 2/2').replace('Beginning Balance | 1,500.00', 'Beginning Balance | 1,715.25'))
    const lines = [...KBANK_EN_HEAD, ...KBANK_EN_ROWS.slice(0, 4), ...KBANK_EN_FOOT, ...page2, ...KBANK_EN_ROWS.slice(4), ...KBANK_EN_FOOT]
    const s = parseBankLines(lines)
    expect(s.openingBalance).toBe(1500)
    expect(s.lines).toHaveLength(5)
    expect(s.lines[2].description).toBe('Direct Debit · Online Direct Debit · To X6666 SAMPLE WALLET CO.,LTD. F+ Ref X7777 SAMPLE WALLET CO., LTD (ODD)')
    expect(s.balanceChecks).toBe(true)
  })

  it('an empty month has no rows and still checks', () => {
    const head = KBANK_EN_HEAD.map((l) => l.replace('1,416.35', '1,500.00').replace('3 Items | 585.00', '0 Items | 0.00').replace('2 Items | 501.35', '0 Items | 0.00'))
    const s = parseBankLines([...head, ...KBANK_EN_FOOT])
    expect(s).toMatchObject({ openingBalance: 1500, closingBalance: 1500, lines: [], balanceChecks: true })
  })
})
