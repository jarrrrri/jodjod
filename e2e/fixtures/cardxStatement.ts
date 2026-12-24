// A made-up CardX statement for the e2e tests: the shape of src/lib/statement/cardx.test.ts, nothing from a real file.
// Closing 23 Nov 2026, previous balance 10,000.00, payment 4,000.00, charges 3,000.00 => total 9,000.00 (the rows add up).
import { buildPdf } from './pdf'

export const STATEMENT_PASSWORD = 'fake-pass-0000'

const ROWS: string[][] = [
  ['CardX Contact Center Tel. 0000', 'CardX CREDIT CARD STATEMENT'],
  ['CENTER 10 DAYS BEFORE PAYMENT DUE DATE', 'CARD NUMBER', 'CARD TYPE', 'TOTAL CREDIT LIMIT'],
  ['5555 55XX XXXX 1111', 'CardX FAKE CARD', '40,000', '60,000'],
  ['BANGKOK 10000', 'CLOSING DATE (D/M/Y)', 'MINIMUM PAYMENT', 'PAYMENT DATE (D/M/Y)'],
  ['OVER PAYMENT ()'],
  ['23/11/26', '9,000.00', '1,000.00', '13/12/26'],
  ['POSTING DATE', 'TRANS DATE', 'DESCRIPTION', 'AMOUNT'],
  ['PREVIOUS BALANCE', '10,000.00'],
  ['24/10', '24/10', 'Payment received from Fake App', '4,000.00'],
  ['29/10', '28/10', 'FAKE SHOP SOMEWHERE USA', '1,200.00'],
  ['12/11', '11/11', 'FAKE CAFE SOMEWHERE USA', '800.00'],
  ['15/11', '14/11', 'FAKE MARKET SOMEWHERE USA', '1,000.00'],
  ['TOTAL BALANCE', '9,000.00'],
]

export const cardxPdf = (password?: string) => ({ name: 'fake-cardx-statement.pdf', mimeType: 'application/pdf', buffer: buildPdf(ROWS, { password }) })

/** The card the statement belongs to: same last four digits as the fake card number above. */
export const CARDX_LAST4 = '1111'
