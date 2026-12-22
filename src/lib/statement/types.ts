export type StatementBank = 'ttb' | 'uob' | 'cardx' | 'krungsri'

/** How each bank writes its own name. */
export const BANK_LABEL: Record<StatementBank, string> = { ttb: 'ttb', uob: 'UOB', cardx: 'CardX', krungsri: 'กรุงศรี' }

export type LineKind = 'purchase' | 'interest' | 'fee' | 'credit' | 'payment' | 'installment' | 'cash_advance'

export interface StatementLine {
  /** The day the card was used, YYYY-MM-DD. */
  txDate: string
  /** The day the bank booked it, YYYY-MM-DD. */
  postDate: string
  description: string
  /** Baht. Positive is charged, negative is a payment or a credit. */
  amount: number
  foreign?: { currency: string; amount: number }
  kind: LineKind
  installment?: { ref?: string; period: number; of: number; part: 'principal' | 'interest' }
}

export interface StatementCard {
  last4: string
  /** e.g. UOB PREMIER, UOB CASHPLUS, CardX UP2ME. */
  product?: string
  /** null where the bank doesn't print it (ttb). */
  previousBalance: number | null
  totalBalance: number
  minimumPayment?: number
  /** Previous balance + lines = total balance, to the satang. null when it can't be checked. */
  balanceChecks: boolean | null
  lines: StatementLine[]
}

export interface Statement {
  /** A hash of the text, to notice the same file imported twice. */
  fingerprint: string
  bank: StatementBank
  statementDate: string
  dueDate?: string
  /** For UOB, the limit all cards on the statement share. */
  creditLimit?: number
  cards: StatementCard[]
  /** The file also bills loans (Krungsri). Only the card's rows are read. */
  hasLoanSection?: boolean
}

export type ParsedStatement = Omit<Statement, 'fingerprint'>

/** Plain words for each kind of line, for the review screen. */
export const KIND_LABEL: Record<LineKind, string> = {
  purchase: 'รายการใช้จ่าย',
  interest: 'ดอกเบี้ย',
  fee: 'ค่าธรรมเนียม',
  credit: 'เครดิต / เงินคืน',
  payment: 'ชำระบัตร',
  installment: 'ค่างวดผ่อน',
  cash_advance: 'เบิกเงินสด',
}

export type StatementErrorCode = 'password_cancelled' | 'not_pdf' | 'unknown_bank' | 'no_lines'

export class StatementError extends Error {
  readonly code: StatementErrorCode
  constructor(code: StatementErrorCode) {
    super(code)
    this.code = code
  }
}
