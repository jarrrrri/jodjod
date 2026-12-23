// Bank account (savings) statements. Kept apart from the credit card types in ../statement/types.
export type BankCode = 'scb' | 'kbank'

/** How each bank writes its own name. */
export const BANK_CODE_LABEL: Record<BankCode, string> = { scb: 'SCB', kbank: 'KBank' }

export type BankLineKind = 'in' | 'out' | 'interest'

export interface BankLine {
  /** YYYY-MM-DD */
  date: string
  /** HH:MM */
  time?: string
  /** As the bank prints it, cut where the bank cuts it. */
  description: string
  /** Baht. Positive is money in, negative is money out. */
  amount: number
  /** Baht left in the account after this row. */
  balance: number
  kind: BankLineKind
  /**
   * `date|time|amountSatang|balanceSatang`. The same in the Thai and English copy of one statement
   * and in two statements whose periods overlap, so a row can be recognised as already imported.
   */
  key: string
}

export interface BankStatement {
  /** A hash of the text, to notice the same file imported twice. */
  fingerprint: string
  bank: BankCode
  accountLast4: string
  /** Only for spotting transfers between own accounts. Never saved, never logged. */
  holderName?: string
  /** YYYY-MM-DD */
  periodFrom: string
  periodTo: string
  openingBalance: number
  closingBalance: number
  lines: BankLine[]
  /**
   * Every row moves the running balance by exactly its amount, opening + ins − outs = closing,
   * and the printed totals and item counts match.
   */
  balanceChecks: boolean
}

export type ParsedBankStatement = Omit<BankStatement, 'fingerprint'>
