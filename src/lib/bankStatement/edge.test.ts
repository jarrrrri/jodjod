import { describe, expect, it } from 'vitest'
import { parseLines } from '../statement/parse'
import { StatementError } from '../statement/types'
import { KBANK_EN_FOOT, KBANK_EN_HEAD, KBANK_EN_ROWS } from './kbank.fixtures'
import { parseBankLines } from './parse'

// Edge cases for the bank account statement parsers. All names, numbers and amounts are made up.

const code = (fn: () => unknown) => {
  try {
    fn()
  } catch (e) {
    return e instanceof StatementError ? e.code : 'other'
  }
  return 'none'
}

interface ScbOpts {
  period?: string
  opening?: string | null
  rows: string[]
  debit: string
  credit: string
  items: [number, number]
  account?: boolean
}

function scb({ period = '01/12/2026 - 15/12/2026', opening = '2,500.00', rows, debit, credit, items, account = true }: ScbOpts) {
  return [
    'THE SIAM COMMERCIAL BANK PUBLIC COMPANY LIMITED',
    'ชื่อ - สกุล | นาย ทดสอบ ตัวอย่าง',
    'STATEMENT OF SAVING ACCOUNT',
    ...(account ? ['เลขที่บัญชี | 111-222333-4'] : []),
    `วันที่ | ${period}`,
    'Date | Time | Code | Channel | Debit/Credit | Balance/Baht | Description',
    ...(opening === null ? [] : [`ยอดเงินคงเหลือยกมา (BALANCE BROUGHT FORWARD) | ${opening}`]),
    ...rows,
    `TOTAL AMOUNTS (Debit) | ${debit}`,
    `TOTAL AMOUNTS (Credit) | ${credit}`,
    `TOTAL ITEMS | ${items[0]} | ${items[1]}`,
  ]
}

interface KbankOpts {
  period?: string
  ending?: string | null
  withdrawal: [number, string]
  deposit: [number, string]
  opening: [string, string]
  rows: string[]
  account?: boolean
}

function kbank({ period = '01/12/2026 - 15/12/2026', ending = '0.00', withdrawal, deposit, opening, rows, account = true }: KbankOpts) {
  return [
    'PAGE/OF 1/1',
    'Account MR. SAMPLE TEST | Reference Code 00000000000000000000',
    ...(account ? ['1 Sample Road Bangkok 10000 | Account Number 111-2-33344-4'] : []),
    `Period | ${period}`,
    ...(ending === null ? [] : [`Ending Balance | ${ending}`]),
    `Total Withdrawal ${withdrawal[0]} Items | ${withdrawal[1]}`,
    `Total Deposit ${deposit[0]} Items | ${deposit[1]}`,
    'Date | Descriptions | Withdrawal / Deposit | Channel | Details',
    `${opening[0]} | Beginning Balance | ${opening[1]}`,
    ...rows,
    ...KBANK_EN_FOOT,
  ]
}

const pick = (s: ReturnType<typeof parseBankLines>) => s.lines.map(({ date, amount, balance, kind, key }) => ({ date, amount, balance, kind, key }))

describe('SCB edge cases', () => {
  it('reads amounts of a million and more with several commas', () => {
    const s = parseBankLines(
      scb({
        opening: '1,000,000.00',
        rows: ['02/12/26 10:00 | X1 | ENET | 1,250,000.50 | 2,250,000.50 รับโอน ตัวอย่าง', '03/12/26 11:00 | X2 | ENET | 999,999.99 | 1,250,000.51 โอนออก ตัวอย่าง'],
        debit: '999,999.99',
        credit: '1,250,000.50',
        items: [1, 1],
      }),
    )
    expect(s.openingBalance).toBe(1000000)
    expect(s.closingBalance).toBe(1250000.51)
    expect(pick(s)).toEqual([
      { date: '2026-12-02', amount: 1250000.5, balance: 2250000.5, kind: 'in', key: '2026-12-02|10:00|125000050|225000050' },
      { date: '2026-12-03', amount: -999999.99, balance: 1250000.51, kind: 'out', key: '2026-12-03|11:00|-99999999|125000051' },
    ])
    expect(s.balanceChecks).toBe(true)
  })

  it('keeps satang exact (.05 .10 .99 and amounts that float badly: .29 .57 1.15)', () => {
    const s = parseBankLines(
      scb({
        opening: '10.00',
        rows: [
          '01/12/26 08:00 | X2 | ENET | 0.05 | 9.95 a',
          '01/12/26 08:01 | X1 | ENET | 0.10 | 10.05 b',
          '01/12/26 08:02 | X2 | ENET | 0.99 | 9.06 c',
          '01/12/26 08:03 | X1 | ENET | 0.29 | 9.35 d',
          '01/12/26 08:04 | X2 | ENET | 0.57 | 8.78 e',
          '01/12/26 08:05 | X1 | ENET | 1.15 | 9.93 f',
        ],
        debit: '1.61',
        credit: '1.54',
        items: [3, 3],
      }),
    )
    expect(s.lines.map((l) => l.amount)).toEqual([-0.05, 0.1, -0.99, 0.29, -0.57, 1.15])
    expect(s.lines.map((l) => l.balance)).toEqual([9.95, 10.05, 9.06, 9.35, 8.78, 9.93])
    expect(s.lines.map((l) => l.key.split('|').slice(2).join('|'))).toEqual(['-5|995', '10|1005', '-99|906', '29|935', '-57|878', '115|993'])
    expect(s.closingBalance).toBe(9.93)
    expect(s.balanceChecks).toBe(true)
  })

  it('signs the first row against the opening balance when the code gives no hint', () => {
    const row = ['05/12/26 09:00 | Z9 | ATM | 100.00 | 1,100.00 ทดสอบ']
    const up = parseBankLines(scb({ opening: '1,000.00', rows: row, debit: '0.00', credit: '100.00', items: [0, 1] }))
    expect(up.lines[0]).toMatchObject({ amount: 100, kind: 'in' })
    expect(up.balanceChecks).toBe(true)
    const down = parseBankLines(scb({ opening: '1,200.00', rows: row, debit: '100.00', credit: '0.00', items: [1, 0] }))
    expect(down.lines[0]).toMatchObject({ amount: -100, kind: 'out' })
    expect(down.balanceChecks).toBe(true)
    // 1,300 -> 1,100 is neither +100 nor -100.
    expect(parseBankLines(scb({ opening: '1,300.00', rows: row, debit: '100.00', credit: '0.00', items: [1, 0] })).balanceChecks).toBe(false)
  })

  it('a wrong opening balance breaks the first row', () => {
    const rows = ['05/12/26 09:15 | X2 | ENET | 300.00 | 2,200.00 a', '06/12/26 12:00 | X1 | ENET | 1,000.00 | 3,200.00 b']
    expect(parseBankLines(scb({ rows, debit: '300.00', credit: '1,000.00', items: [1, 1] })).balanceChecks).toBe(true)
    expect(parseBankLines(scb({ opening: '2,500.01', rows, debit: '300.00', credit: '1,000.00', items: [1, 1] })).balanceChecks).toBe(false)
  })

  it('a period across the new year dates each row in its own year (CE)', () => {
    const s = parseBankLines(
      scb({
        period: '15/12/2026 - 14/01/2027',
        opening: '500.00',
        rows: ['31/12/26 23:59 | X1 | ENET | 50.00 | 550.00 a', '01/01/27 00:01 | X2 | ENET | 20.00 | 530.00 b'],
        debit: '20.00',
        credit: '50.00',
        items: [1, 1],
      }),
    )
    expect(s).toMatchObject({ periodFrom: '2026-12-15', periodTo: '2027-01-14', balanceChecks: true })
    expect(s.lines.map((l) => l.key)).toEqual(['2026-12-31|23:59|5000|55000', '2027-01-01|00:01|-2000|53000'])
  })

  it('a period across the new year in Buddhist era gives the same CE dates', () => {
    const s = parseBankLines(
      scb({
        period: '15/12/2569 - 14/01/2570',
        opening: '500.00',
        rows: ['31/12/69 23:59 | X1 | ENET | 50.00 | 550.00 a', '01/01/70 00:01 | X2 | ENET | 20.00 | 530.00 b'],
        debit: '20.00',
        credit: '50.00',
        items: [1, 1],
      }),
    )
    expect(s).toMatchObject({ periodFrom: '2026-12-15', periodTo: '2027-01-14' })
    expect(s.lines.map((l) => l.date)).toEqual(['2026-12-31', '2027-01-01'])
  })

  it('reads 29 February in a leap year', () => {
    const s = parseBankLines(scb({ period: '15/02/2028 - 14/03/2028', opening: '500.00', rows: ['29/02/28 12:00 | X1 | ENET | 10.00 | 510.00 x'], debit: '0.00', credit: '10.00', items: [0, 1] }))
    expect(s.lines[0].date).toBe('2028-02-29')
    expect(s.balanceChecks).toBe(true)
  })

  it('a row with no description keeps an empty one', () => {
    const s = parseBankLines(scb({ rows: ['05/12/26 09:15 | X2 | ATM | 300.00 | 2,200.00'], debit: '300.00', credit: '0.00', items: [1, 0] }))
    expect(s.lines[0]).toMatchObject({ description: '', amount: -300, balance: 2200 })
    expect(s.balanceChecks).toBe(true)
  })

  it('splits the shared cell at the first space even when the description starts with a number', () => {
    const s = parseBankLines(scb({ rows: ['05/12/26 09:15 | X2 | ENET | 300.00 | 2,200.00 100.00 THB ref 7-11'], debit: '300.00', credit: '0.00', items: [1, 0] }))
    expect(s.lines[0]).toMatchObject({ balance: 2200, description: '100.00 THB ref 7-11' })
    expect(s.balanceChecks).toBe(true)
  })

  it('a balance glued to its description (no space) never passes the check silently', () => {
    const s = parseBankLines(scb({ rows: ['05/12/26 09:15 | X2 | ENET | 300.00 | 2,200.00PromptPay x1111'], debit: '300.00', credit: '0.00', items: [1, 0] }))
    expect(s.balanceChecks).toBe(false)
  })

  it('reads the English template labels', () => {
    const s = parseBankLines([
      'THE SIAM COMMERCIAL BANK PUBLIC COMPANY LIMITED',
      'STATEMENT OF SAVING ACCOUNT',
      'Name | MR. SAMPLE TEST',
      'Account No. | 111-222333-4',
      'Date | 01/12/2026 - 15/12/2026',
      'BALANCE BROUGHT FORWARD | 100.00',
      '02/12/26 10:00 | X1 | ENET | 25.50 | 125.50 Transfer from X0000',
      'TOTAL AMOUNTS (Debit) | 0.00',
      'TOTAL AMOUNTS (Credit) | 25.50',
      'TOTAL ITEMS | 0 | 1',
    ])
    expect(s).toMatchObject({ bank: 'scb', accountLast4: '3334', holderName: 'MR. SAMPLE TEST', openingBalance: 100, closingBalance: 125.5, balanceChecks: true })
  })

  it('a wrong total with a right chain still fails', () => {
    const rows = ['05/12/26 09:15 | X2 | ENET | 300.00 | 2,200.00 a']
    expect(parseBankLines(scb({ rows, debit: '300.00', credit: '0.01', items: [1, 0] })).balanceChecks).toBe(false)
    expect(parseBankLines(scb({ rows, debit: '300.00', credit: '0.00', items: [1, 1] })).balanceChecks).toBe(false)
  })

  it('no account number is unknown_bank, no opening balance is no_lines', () => {
    expect(code(() => parseBankLines(scb({ account: false, rows: [], debit: '0.00', credit: '0.00', items: [0, 0] })))).toBe('unknown_bank')
    expect(code(() => parseBankLines(scb({ opening: null, rows: [], debit: '0.00', credit: '0.00', items: [0, 0] })))).toBe('no_lines')
  })

  it('SCB bank name without a savings statement is not read as one', () => {
    expect(code(() => parseBankLines(['THE SIAM COMMERCIAL BANK PUBLIC COMPANY LIMITED', 'PREVIOUS BALANCE | 1,000.00']))).toBe('unknown_bank')
    // Bank name and brought-forward line, but no savings account number (another SCB document).
    expect(code(() => parseBankLines(['THE SIAM COMMERCIAL BANK PUBLIC COMPANY LIMITED', 'BALANCE BROUGHT FORWARD | 1,000.00']))).toBe('unknown_bank')
  })
})

describe('KBank edge cases', () => {
  it('reads amounts of a million and more', () => {
    const s = parseBankLines(
      kbank({
        ending: '236,067.89',
        withdrawal: [1, '1,000,000.00'],
        deposit: [1, '1,234,567.89'],
        opening: ['01-12-26', '1,500.00'],
        rows: ['02-12-26 | 09:00 Transfer Deposit | 1,234,567.89 | 1,236,067.89 K PLUS | From X1111 TEST', '03-12-26 | 10:00 Transfer Withdrawal | 1,000,000.00 | 236,067.89 K PLUS | To X2222 TEST'],
      }),
    )
    expect(pick(s)).toEqual([
      { date: '2026-12-02', amount: 1234567.89, balance: 1236067.89, kind: 'in', key: '2026-12-02|09:00|123456789|123606789' },
      { date: '2026-12-03', amount: -1000000, balance: 236067.89, kind: 'out', key: '2026-12-03|10:00|-100000000|23606789' },
    ])
    expect(s.balanceChecks).toBe(true)
  })

  it('a period across the new year dates each row in its own year', () => {
    const s = parseBankLines(
      kbank({
        period: '15/12/2026 - 14/01/2027',
        ending: '1,450.00',
        withdrawal: [1, '100.00'],
        deposit: [1, '50.00'],
        opening: ['15-12-26', '1,500.00'],
        rows: ['31-12-26 | 23:00 Transfer Withdrawal | 100.00 | 1,400.00 K PLUS | To X1 TEST', '02-01-27 | 09:00 Transfer Deposit | 50.00 | 1,450.00 K PLUS | From X2 TEST'],
      }),
    )
    expect(s).toMatchObject({ periodFrom: '2026-12-15', periodTo: '2027-01-14', balanceChecks: true })
    expect(s.lines.map((l) => l.key)).toEqual(['2026-12-31|23:00|-10000|140000', '2027-01-02|09:00|5000|145000'])
  })

  const ONE_ROW = (rows: string[]) =>
    kbank({ ending: '1,415.00', withdrawal: [1, '85.00'], deposit: [0, '0.00'], opening: ['01-12-26', '1,500.00'], rows })
  const ROW = '03-12-26 | 10:20 Transfer Withdrawal | 85.00 | 1,415.00 K PLUS | To X3333 MR. SAMPLE'

  it('joins several continuation lines with single spaces and strips the last +', () => {
    const s = parseBankLines(ONE_ROW([ROW, 'LINE A', 'LINE B', 'LINE C+']))
    expect(s.lines[0].description).toBe('Transfer Withdrawal · K PLUS · To X3333 MR. SAMPLE LINE A LINE B LINE C')
    expect(s.balanceChecks).toBe(true)
  })

  it('a lone + after a wrapped line is dropped', () => {
    const s = parseBankLines(ONE_ROW([ROW.replace('MR. SAMPLE', 'นาย ทด'), 'สอบ ตัวอย', '+']))
    expect(s.lines[0].description).toBe('Transfer Withdrawal · K PLUS · To X3333 นาย ทด สอบ ตัวอย')
  })

  it.each([
    'KBPDF-FM000-CA_SA-V.0-00-00',
    'For more information, call K-Contact Center (Individuals) at 00-0000000.',
    'Issued by K PLUS',
    'ออกโดย K PLUS',
    'สอบถามข้อมูลเพิ่มเติม บุคคลธรรมดา K-Contact Center 00-0000000',
    'PAGE/OF 2/2',
    'หน้าที่ (PAGE/OF) 2/2',
    'Ref. No. DD.000 : N00000000000000000000I/0000',
  ])('stops joining at the page edge %s', (edge) => {
    const s = parseBankLines(ONE_ROW([ROW, edge, 'STRAY LINE']))
    expect(s.lines).toHaveLength(1)
    expect(s.lines[0].description).toBe('Transfer Withdrawal · K PLUS · To X3333 MR. SAMPLE')
  })

  it('a row with a channel and no details', () => {
    const s = parseBankLines(ONE_ROW(['03-12-26 | 10:20 Transfer Withdrawal | 85.00 | 1,415.00 K PLUS']))
    expect(s.lines[0].description).toBe('Transfer Withdrawal · K PLUS')
    expect(s.balanceChecks).toBe(true)
  })

  it('a row type it does not know is still signed from the balance', () => {
    const s = parseBankLines(ONE_ROW([ROW.replace('Transfer Withdrawal', 'Cash Withdrawal')]))
    expect(s.lines[0]).toMatchObject({ amount: -85, kind: 'out' })
    expect(s.balanceChecks).toBe(true)
  })

  it('a type that says the other direction fails the check', () => {
    const s = parseBankLines(ONE_ROW([ROW.replace('Transfer Withdrawal', 'Transfer Deposit')]))
    expect(s.lines[0].amount).toBe(-85)
    expect(s.balanceChecks).toBe(false)
  })

  it('one item written as "1 Item" is read', () => {
    const s = parseBankLines(ONE_ROW([ROW]).map((l) => l.replace('Total Withdrawal 1 Items', 'Total Withdrawal 1 Item')))
    expect(s.balanceChecks).toBe(true)
  })

  it('a wrong opening balance breaks the first row', () => {
    expect(parseBankLines(ONE_ROW([ROW]).map((l) => l.replace('Beginning Balance | 1,500.00', 'Beginning Balance | 1,500.10'))).balanceChecks).toBe(false)
  })

  it('a missing deposit total fails the check', () => {
    expect(parseBankLines(ONE_ROW([ROW]).filter((l) => !l.startsWith('Total Deposit'))).balanceChecks).toBe(false)
  })

  it('no savings account number is unknown_bank, no ending balance is no_lines', () => {
    expect(code(() => parseBankLines(kbank({ account: false, withdrawal: [0, '0.00'], deposit: [0, '0.00'], opening: ['01-12-26', '0.00'], rows: [] })))).toBe('unknown_bank')
    expect(code(() => parseBankLines(kbank({ ending: null, withdrawal: [0, '0.00'], deposit: [0, '0.00'], opening: ['01-12-26', '0.00'], rows: [] })))).toBe('no_lines')
  })

  it('two statements whose periods overlap give the same keys for the shared rows', () => {
    const a = parseBankLines([...KBANK_EN_HEAD, ...KBANK_EN_ROWS, ...KBANK_EN_FOOT])
    const b = parseBankLines(
      kbank({
        period: '08/12/2026 - 20/12/2026',
        ending: '1,416.35',
        withdrawal: [1, '300.00'],
        deposit: [1, '1.10'],
        opening: ['08-12-26', '1,715.25'],
        rows: KBANK_EN_ROWS.slice(4),
      }),
    )
    expect(b.balanceChecks).toBe(true)
    expect(b.lines.map((l) => l.key)).toEqual(a.lines.slice(3).map((l) => l.key))
  })

  it('a Thai copy over two pages reads the repeated ยอดยกมา only once', () => {
    const head = (page: string, opening: string) => [
      `หน้าที่ (PAGE/OF) ${page}`,
      'ชื่อบัญชี นาย ทดสอบ ตัวอย่าง | เลขที่อ้างอิง | 00000000000000000000',
      '1 ถนนตัวอย่าง | เลขที่บัญชีเงินฝาก 111-2-33344-4',
      'รอบระหว่างวันที่ | 01/12/2026 - 15/12/2026',
      'ยอดยกไป | 1,450.00',
      'รวมถอนเงิน 1 รายการ | 100.00',
      'รวมฝากเงิน 1 รายการ | 50.00',
      `01-12-26 | ยอดยกมา | ${opening}`,
    ]
    const foot = ['KBPDF-FM000-CA_SA-V.0-00-00', 'ออกโดย K PLUS']
    const s = parseBankLines([
      ...head('1/2', '1,500.00'),
      '03-12-26 | 10:00 โอนเงิน | 100.00 | 1,400.00 K PLUS | โอนไป X1 นาย ทด',
      '+',
      ...foot,
      ...head('2/2', '1,400.00'),
      '04-12-26 | 11:00 รับโอนเงิน | 50.00 | 1,450.00 K PLUS | รับจาก X2',
      ...foot,
    ])
    expect(s).toMatchObject({ openingBalance: 1500, closingBalance: 1450, balanceChecks: true })
    expect(s.lines.map((l) => l.description)).toEqual(['โอนเงิน · K PLUS · โอนไป X1 นาย ทด', 'รับโอนเงิน · K PLUS · รับจาก X2'])
  })
})

describe('card and bank detection, both ways', () => {
  // A made-up CardX card statement that also names SCB, as CardX papers may.
  const CARDX = [
    'CardX Contact Center Tel. 0000 | CardX CREDIT CARD STATEMENT',
    'THE SIAM COMMERCIAL BANK PUBLIC COMPANY LIMITED',
    'CENTER 10 DAYS BEFORE PAYMENT DUE DATE | CARD NUMBER | CARD TYPE | TOTAL CREDIT LIMIT',
    '5555 55XX XXXX 1111 | CardX FAKE CARD | 40,000 | 60,000',
    'กรุงเทพมหานคร 10000 | CLOSING DATE (D/M/Y) | MINIMUM PAYMENT | PAYMENT DATE (D/M/Y)',
    '23/11/26 | 10,375.20 | 1,000.00 | 13/12/26',
    'POSTING DATE | TRANS DATE | DESCRIPTION | AMOUNT',
    'PREVIOUS BALANCE | 10,000.00',
    '29/10 | 28/10 | FAKE SHOP SOMEWHERE | 375.20',
    'TOTAL BALANCE | 10,375.20',
  ]

  it('a card statement naming SCB is still read by the card import', () => {
    expect(code(() => parseLines(CARDX))).toBe('none')
  })

  it('the same card statement is unknown_bank for the bank import', () => {
    expect(code(() => parseBankLines(CARDX))).toBe('unknown_bank')
  })

  it('a KBank document without a savings account number is unknown_bank', () => {
    expect(code(() => parseBankLines(['KBANK CREDIT CARD STATEMENT', 'TOTAL BALANCE | 1,000.00', 'K-Contact Center 00-0000000']))).toBe('unknown_bank')
  })
})
