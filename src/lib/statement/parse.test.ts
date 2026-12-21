import { describe, expect, it } from 'vitest'
import { pageLines } from './lines'
import { parseLines } from './parse'
import { StatementError } from './types'

// Made-up statements in the shape pdf.js gives for real ones: names, card numbers and amounts are fake.
// The Thai is garbled the way these PDFs garble it.
const TTB = [
  'หน้า 1 /1',
  'ชืŮอผู้ถือบัตร | 411111XXXXXX1234 | วงเงินบัตร | 50,000.00',
  'NAME SURNAME | วันทีŮสรุปยอด | 10 ธ.ค. 69 | ยอดทีŮต้องชําระ | 12,345.67',
  'วันครบกําหนดชําระ | 03 ม.ค. 70 | ยอดชําระขัűนตƇา | 1,000.00',
  'วันทีŮทํารายการ | วันทีŮบันทึกรายการ | รายละเอียด | จํานวนเงิน',
  '10 ธ.ค. 69 | 10 ธ.ค. 69 | INTEREST-CASH | 100.00 THB',
  '08 ธ.ค. 69 | 08 ธ.ค. 69 | Cash Back INT Bot | -1.50 THB',
  '03 ธ.ค. 69 | 03 ธ.ค. 69 | Payment via ttb touch BANGKOK TH | -2,000.00 THB',
  '02 ธ.ค. 69 | 02 ธ.ค. 69 | Cash advance via ttb toucBANGKOK TH | 5,000.00 THB',
  '30 พ.ย. 69 | 30 พ.ย. 69 | SC IPP PRINCIPLE 00000000001 004/010 | 1,500.00 THB',
  '30 พ.ย. 69 | 30 พ.ย. 69 | LOAN INSTALMENT INTEREST | 50.25 THB',
  '29 พ.ย. 69 | 29 พ.ย. 69 | Cash Chill Chill via MIB 035/048 | 900.00 THB',
  '29 พ.ย. 69 | 29 พ.ย. 69 | LOAN INSTALMENT INTEREST | 30.00 THB',
  '27 พ.ย. 69 | 28 พ.ย. 69 | SOME SHOP BANGKOK TH | 1,250.00 THB',
]

const UOB = [
  '» μ¦·μ¦r',
  'ª´ | ¦»¥°´ ¸ / STATEMENT DATE | 22 NOV 2026',
  '¦»Á¡¤®μ¦ | ªÁ·´ ¦ / TOTAL CREDIT LINE | 100,000',
  'μÎ ®μÎ / PAYMENT DUE DATE | 14 DEC 2026',
  'CARD NUMBER (S) | TOTAL BALANCE | MINIMUM PAYMENT | DIRECT DEBIT ACCOUNT NO. / BANK',
  '5555 55XX XXXX 1111 | 1,500.00 | 500.00',
  '5555 55XX XXXX 2222 | 500.00 | 500.00',
  'μ¦μ ¦»³Â / UOB REWARDS POINT SUMMARY',
  '5555 55XX XXXX 1111 | 182 | 0 | 0 | 8,804 | 0 | 31 DEC 26',
  'POST DATE | TRANS DATE | DESCRIPTION | AMOUNT (THB)',
  'UOB PREMIER',
  '5555 55XX XXXX 1111 | FAKE NAME',
  'PREVIOUS BALANCE | 2,000.00',
  'Page 1/2',
  'POST DATE | TRANS DATE | DESCRIPTION | AMOUNT (THB)',
  '26 OCT | 24 OCT | PAYMENT THANK YOU - UOBT TMRW APP | 2,000.00 CR',
  '04 NOV | 04 NOV | INTEREST REBATE BOT | 1.00 CR',
  '26 OCT | 22 OCT | SOME APP PALO ALTO | USD 7.69 | 266.35',
  '16 NOV | 15 NOV | MRT-BEM Bangkok | 42.00',
  '20 NOV | 20 NOV | ABCDEF00001 MONTHLY INT 22/24 | 64.06',
  '20 NOV | 20 NOV | ABCDEF00001 MONTHLY PRIN 22/24 | 798.19',
  '22 NOV | 22 NOV | INTERESTS | 330.40',
  'SUB TOTAL | 1,500.00',
  'TOTAL BALANCE - UOB PREMIER | 1,500.00',
  'TOTAL FEE - UOB PREMIER | 0.00',
  'UOB CASHPLUS | 5555 55XX XXXX 2222',
  'PREVIOUS BALANCE | 500.00',
  '26 OCT | 24 OCT | PAYMENT THANK YOU - UOBT TMRW APP | 500.00 CR',
  '20 NOV | 20 NOV | ZZZZZZ00003 MONTHLY PRIN 06/24 | 400.00',
  '20 NOV | 20 NOV | ZZZZZZ00003 MONTHLY INT 06/24 | 100.00',
  'TOTAL BALANCE | 500.00',
  'Page 2/2',
  // The payment slip repeats the card without its rows.
  'UOB PREMIER',
  'ºÉ° ¤μ·´ ¦ | FAKE NAME | ®¤μ¥Á¨´ ¦ | 5555 55XX XXXX 1111',
]

describe('parseLines: ttb', () => {
  const s = parseLines(TTB)

  it('reads the card, dates and totals from the header', () => {
    expect(s).toMatchObject({ bank: 'ttb', statementDate: '2026-12-10', dueDate: '2027-01-03', creditLimit: 50000 })
    expect(s.cards).toHaveLength(1)
    expect(s.cards[0]).toMatchObject({ last4: '1234', totalBalance: 12345.67, minimumPayment: 1000, previousBalance: null, balanceChecks: null })
  })

  it('tells each kind of line apart', () => {
    expect(s.cards[0].lines.map((l) => [l.kind, l.amount])).toEqual([
      ['interest', 100], ['credit', -1.5], ['payment', -2000], ['cash_advance', 5000],
      ['installment', 1500], ['installment', 50.25], ['installment', 900], ['installment', 30], ['purchase', 1250],
    ])
  })

  it('uses the day the card was used, and the day it was booked', () => {
    expect(s.cards[0].lines.at(-1)).toMatchObject({ txDate: '2026-11-27', postDate: '2026-11-28', description: 'SOME SHOP BANGKOK TH' })
  })

  it('pairs installment interest with its principal', () => {
    const inst = s.cards[0].lines.filter((l) => l.kind === 'installment').map((l) => l.installment)
    expect(inst).toEqual([
      { ref: '00000000001', period: 4, of: 10, part: 'principal' },
      { ref: '00000000001', period: 4, of: 10, part: 'interest' },
      { ref: undefined, period: 35, of: 48, part: 'principal' },
      { ref: undefined, period: 35, of: 48, part: 'interest' },
    ])
  })
})

describe('parseLines: UOB', () => {
  const s = parseLines(UOB)

  it('reads every card on the statement, and only once', () => {
    expect(s).toMatchObject({ bank: 'uob', statementDate: '2026-11-22', dueDate: '2026-12-14', creditLimit: 100000 })
    expect(s.cards.map((c) => [c.last4, c.product, c.lines.length])).toEqual([
      ['1111', 'UOB PREMIER', 7],
      ['2222', 'UOB CASHPLUS', 3],
    ])
  })

  it('checks that the lines add up to the total balance', () => {
    expect(s.cards.map((c) => [c.previousBalance, c.totalBalance, c.minimumPayment, c.balanceChecks])).toEqual([
      [2000, 1500, 500, true],
      [500, 500, 500, true],
    ])
  })

  it('reads credits, foreign amounts and installments', () => {
    const [pay, rebate, app, , prinInt] = s.cards[0].lines
    expect(pay).toMatchObject({ kind: 'payment', amount: -2000, txDate: '2026-10-24', postDate: '2026-10-26' })
    expect(rebate).toMatchObject({ kind: 'credit', amount: -1 })
    expect(app).toMatchObject({ kind: 'purchase', amount: 266.35, foreign: { currency: 'USD', amount: 7.69 } })
    expect(prinInt).toMatchObject({ kind: 'installment', installment: { ref: 'ABCDEF00001', period: 22, of: 24, part: 'interest' } })
    expect(s.cards[0].lines.at(-1)).toMatchObject({ kind: 'interest', amount: 330.4 })
  })

  it('puts rows from a month after the statement in the year before', () => {
    const jan = parseLines(UOB.map((l) => l.replace('22 NOV 2026', '05 JAN 2027')))
    expect(jan.cards[0].lines[0].txDate).toBe('2026-10-24')
  })
})

describe('parseLines: errors', () => {
  it('refuses a file from another bank', () => {
    expect(() => parseLines(['hello', 'world'])).toThrow(StatementError)
  })

  it('refuses a statement with no rows', () => {
    expect(() => parseLines(TTB.slice(0, 5))).toThrow('no_lines')
  })
})

describe('pageLines', () => {
  it('joins pieces on one baseline, with columns kept apart', () => {
    const lines = pageLines([
      { str: 'TOTAL', x: 10, y: 700, width: 30 },
      { str: '1,000.00', x: 200, y: 700.5, width: 40 },
      { str: 'BALANCE', x: 42, y: 699.8, width: 40 },
      { str: 'NEXT', x: 10, y: 680, width: 20 },
    ])
    expect(lines).toEqual(['TOTAL BALANCE | 1,000.00', 'NEXT'])
  })
})
