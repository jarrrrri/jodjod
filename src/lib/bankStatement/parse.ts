// Reads the lines of a bank account statement (see ../statement/lines.ts) into a BankStatement.
import { StatementError } from '../statement/types'
import { isKbank, parseKbank } from './kbank'
import { isScb, parseScb } from './scb'
import type { ParsedBankStatement } from './types'

/** A bank account statement, which the card statement import must turn away. */
export const isBankStatement = (text: string) => isScb(text) || isKbank(text)

export function parseBankLines(lines: string[]): ParsedBankStatement {
  const text = lines.join('\n')
  if (isScb(text)) return parseScb(lines)
  if (isKbank(text)) return parseKbank(lines)
  throw new StatementError('unknown_bank')
}
