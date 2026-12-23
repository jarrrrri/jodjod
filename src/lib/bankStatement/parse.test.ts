import { describe, expect, it } from 'vitest'
import { parseLines } from '../statement/parse'
import { StatementError } from '../statement/types'
import { KBANK_EN_FOOT, KBANK_EN_HEAD, KBANK_EN_ROWS } from './kbank.fixtures'
import { parseBankLines } from './parse'

const code = (fn: () => unknown) => {
  try {
    fn()
  } catch (e) {
    return e instanceof StatementError ? e.code : 'other'
  }
  return 'none'
}

// Made-up card statement lines (UOB shape) and SCB savings lines that name another bank.
const CARD = ['STATEMENT DATE | 22 NOV 2026', 'UOB PREMIER', 'PREVIOUS BALANCE | 2,000.00', '16 NOV | 15 NOV | MRT-BEM Bangkok | 42.00', 'TOTAL BALANCE | 2,042.00']
const SCB = [
  'THE SIAM COMMERCIAL BANK PUBLIC COMPANY LIMITED',
  'STATEMENT OF SAVING ACCOUNT',
  'เลขที่บัญชี | 123-456789-0',
  'วันที่ | 01/12/2026 - 15/12/2026',
  'ยอดเงินคงเหลือยกมา (BALANCE BROUGHT FORWARD) | 500.00',
  '06/12/26 12:00 | X1 | ENET | 100.00 | 600.00 รับโอนจาก TTB x2222 นาย ทดสอบ ตัวอย่าง',
  'TOTAL AMOUNTS (Debit) | 0.00',
  'TOTAL AMOUNTS (Credit) | 100.00',
  'TOTAL ITEMS | 0 | 1',
]

describe('parseBankLines bank detection', () => {
  it('turns away text from no known bank', () => {
    expect(code(() => parseBankLines(['hello', 'world']))).toBe('unknown_bank')
  })

  it('turns away a card statement', () => {
    expect(code(() => parseBankLines(CARD))).toBe('unknown_bank')
  })

  it('the card import turns away bank account statements', () => {
    expect(code(() => parseLines(SCB))).toBe('unknown_bank')
    expect(code(() => parseLines([...KBANK_EN_HEAD, ...KBANK_EN_ROWS, ...KBANK_EN_FOOT]))).toBe('unknown_bank')
  })

  it('reads a Buddhist-era header period with Buddhist-era row years', () => {
    const lines = SCB.map((l) => l.replace('01/12/2026 - 15/12/2026', '01/12/2569 - 15/12/2569').replace('06/12/26', '06/12/69'))
    const s = parseBankLines(lines)
    expect(s.periodFrom).toBe('2026-12-01')
    expect(s.lines[0].date).toBe('2026-12-06')
  })
})
