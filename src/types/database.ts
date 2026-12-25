export type PayoffStrategy = 'AVALANCHE' | 'SNOWBALL'
/**
 * TRANSFER: money moved into a savings or investment account, back out of it, or from one wallet
 * to another; see `TxMetadata.transfer`. Neither income nor an expense.
 */
export type TxType = 'INCOME' | 'EXPENSE' | 'CARD_BILL_PAYMENT' | 'TRANSFER'
export type PaymentMethod = 'CASH_TRANSFER' | 'CREDIT_CARD'

export const PAYMENT_CATEGORY = 'ชำระบัตรเครดิต'
export const TRANSFER_CATEGORY = 'ออม/ลงทุน'
/** A loan payment recorded from the accounts tab: an expense, paid in cash. */
export const LOAN_CATEGORY = 'ผ่อนสินเชื่อ'
export const EXPENSE_CATEGORIES = ['อาหาร', 'เดินทาง', 'ช้อปปิ้ง', 'บิล', 'อื่นๆ'] as const
export const INCOME_CATEGORY = 'รายรับ'
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]
export type Category = ExpenseCategory | typeof INCOME_CATEGORY | typeof PAYMENT_CATEGORY | typeof TRANSFER_CATEGORY | typeof LOAN_CATEGORY

export interface Profile {
  id: string
  display_name: string | null
  monthly_income: number
  payoff_strategy: PayoffStrategy
  /** null until the user has answered; see `aiConsent`. */
  ai_consent: boolean | null
  ai_consent_at: string | null
  ai_consent_version: number | null
  created_at: string
}

/** A category the user made. */
export interface CustomCategory {
  id: string
  user_id: string
  label: string
  kind: 'in' | 'out'
  /** Index into `PALETTE`. */
  color: number
  /** An item whose name contains one of these goes into this category. */
  keywords: string[]
  created_at: string
}

export interface CreditCard {
  id: string
  user_id: string
  bank_name: string
  card_name: string
  last_four_digits: string | null
  card_color: string
  credit_limit: number
  initial_balance: number
  interest_rate: number
  statement_day: number
  due_day: number
  is_pinned: boolean
  /** Lower comes first. */
  sort_order: number
  /** Cards with the same group share one credit limit; see `limitPools`. null: its own limit. */
  limit_group: string | null
  /** JJ-82: when the user deleted the card; null: in use. The row stays so its history keeps its name. Missing before migration 0014. */
  deleted_at?: string | null
  /** JJ-57: statement date printed on the latest imported statement (yyyy-mm-dd); null: never imported. Missing before migration 0015. */
  last_statement_date?: string | null
  /** JJ-57: when that statement was imported (ISO). */
  last_statement_imported_at?: string | null
  /** JJ-141: statement date of the bill figures below (yyyy-mm-dd). Missing before migration 0019. */
  bill_date?: string | null
  /** The bill's total as printed, or as the user typed it. */
  bill_total?: number | null
  /** The bank's minimum for that bill; null: not known. */
  bill_minimum?: number | null
  bill_source?: 'statement' | 'user' | null
  /**
   * JJ-151: normal part of the "used" amount typed from the bank app (installments in it taken out),
   * at `used_anchor_at`. null: never typed since 0022, the limit follows `initial_balance` as before.
   */
  used_anchor?: number | null
  /** When `used_anchor` was saved (ISO). Rows logged after it move "used"; see `usedNormalOf`. */
  used_anchor_at?: string | null
  created_at: string
}

export interface Installment {
  id: string
  user_id: string
  card_id: string
  item_name: string
  total_amount: number
  monthly_amount: number
  total_months: number
  /** Periods not billed inside the app (the user's correction); see `installmentView` for the real progress. */
  paid_months: number
  /** JJ-117: periods are billed in the app on the card's statement dates after this day (`YYYY-MM-DD`); see `startAnchor`. */
  paid_as_of?: string | null
  /** Which plan of a card statement this is (see `src/lib/statement/installments.ts`); null when added by hand. */
  statement_ref?: string | null
  created_at: string
}

/** A recurring item: money out (a subscription, rent) or money in (a salary). */
export interface Subscription {
  id: string
  user_id: string
  kind: 'in' | 'out'
  /** null: paid by transfer or cash. Always null for money in. */
  card_id: string | null
  /**
   * JJ-73: the wallet it is paid from or goes into, when there is no card (0017). null: the default
   * wallet at the time of recording; see `subscriptionWallet`. Always null with a card.
   */
  account_id: string | null
  service_name: string
  /** Amount per cycle, which is a month unless `cycle_months` says otherwise. */
  monthly_amount: number
  billing_day: number
  cycle_months: number
  /** First day of a month it is billed in; null when monthly. */
  anchor_month: string | null
  /** Off: the user types the expense in the chat instead. */
  auto_record: boolean
  is_active: boolean
  /** A date in the last month already handled; see `dueCharges`. */
  billed_through: string
  /** null: 'บิล' for money out, 'รายรับ' for money in. */
  category: Category | null
  category_id: string | null
  /** A billing day on a weekend moves to the Friday before, within the same month. */
  weekend_shift: boolean
  /** First day of a month not to record. */
  skip_month: string | null
  created_at: string
}

export type PayType = 'min' | 'custom' | 'full' | 'installment' | 'installment_close'

/** How a CARD_BILL_PAYMENT was split between installments and normal spending. */
export interface PaymentDetails {
  pay_type: PayType
  /** Part of the amount that went to installment periods. */
  installment_amount: number
  installments: { id: string; periods: number }[]
}

export interface TxMetadata {
  /** Items typed in one chat message share these. */
  message_id?: string
  message_text?: string
  /** Keeps items in the order they were typed. */
  item_index?: number
  /** Set while an expense is switched to income, to undo the switch. */
  before_income?: Pick<Transaction, 'category' | 'payment_method' | 'card_id' | 'card_name_snapshot'> & { category_id?: string | null }
  payment?: PaymentDetails
  /** The AI split and categorised the message. */
  ai?: boolean
  /** The message was spoken. */
  voice?: boolean
  /** Set on items read from a slip. `ref` is "bank:reference" from its QR code. */
  slip?: { ref?: string }
  /**
   * Set on items imported from a statement: `fp` is the file's fingerprint, `line` the row in it and `at`
   * when it was imported. `period` is a card statement's date and `until` the last day of a bank account's
   * statement (JJ-43): exactly one is set, and it tells the two apart. `account_id` can't, as switching
   * the default wallet writes it on old rows.
   */
  statement?: { fp: string; line: string; at: string; period?: string; until?: string }
  /** Set on items recorded automatically on a recurring item's day. */
  subscription_id?: string
  /**
   * Set on a TRANSFER. `deposit`: from the default wallet (or `to_account_id`) into `account_id`;
   * `withdraw`: back out of it. `wallet`: from the wallet `account_id` to the wallet `to_account_id`.
   */
  transfer?: 'deposit' | 'withdraw' | 'wallet'
  /** Set on a loan payment (category LOAN_CATEGORY). */
  loan_id?: string
  /** JJ-142: a loan payment on top of this month's period (โปะ): not a period, no interest, all principal. */
  loan_extra?: true
}

export interface Transaction {
  id: string
  user_id: string
  tx_date: string
  type: TxType
  /** Always a built-in name; 'อื่นๆ' or 'รายรับ' when `category_id` is set. */
  category: Category
  category_id: string | null
  item_title: string
  amount: number
  payment_method: PaymentMethod
  card_id: string | null
  card_name_snapshot: string | null
  /**
   * The wallet a row paid by transfer or cash spends or receives; null: the default wallet.
   * On a TRANSFER, the account money goes into (deposit), comes out of (withdraw) or leaves (wallet).
   * Missing on rows saved before it existed.
   */
  account_id?: string | null
  /**
   * The wallet a 'wallet' TRANSFER goes to; null once it is deleted. On a deposit or withdrawal, its
   * wallet side once the default wallet has changed (JJ-38); null: the default wallet.
   */
  to_account_id?: string | null
  is_edited: boolean
  metadata: TxMetadata
  created_at: string
}

/**
 * Where money is kept. Every kind but `invest` is a wallet: a bank account, an e-wallet, cash, or
 * savings (`save`: deposits). `invest`: stocks, funds, crypto.
 */
export type AccountKind = 'bank' | 'ewallet' | 'cash' | 'save' | 'invest'
export type WalletKind = Exclude<AccountKind, 'invest'>

export interface Account {
  id: string
  user_id: string
  kind: AccountKind
  /** e.g. ออมทรัพย์, หุ้น; see `accountTypes`. */
  type: string
  name: string
  institution: string | null
  /** Balance before anything recorded in the app; see `accountBalance` and `walletBalance`. */
  base_amount: number
  /** When the user last typed in the value. */
  value_updated_at: string | null
  sort_order: number
  /** Index into the palette of 6 wallet colours. */
  color: number
  /** Offered as "จ่ายจาก" in the chat. */
  show_in_chat: boolean
  /**
   * "บัญชีหลัก": one per user, made by the database. Moved to another wallet only by
   * `set_default_wallet` / `archive_wallet` (migration 0012, store `setDefaultWallet`), never by an update.
   */
  is_default: boolean
  /**
   * When the user deleted the wallet; null: in use. The row stays so its history keeps its name and
   * its rows are not counted as the default wallet's. Missing before migration 0010.
   */
  archived_at?: string | null
  /** JJ-43: the bank (`BankCode`) whose statements belong to this wallet; with `account_last4` it tells the account. Missing before migration 0013. */
  statement_bank?: string | null
  /** Last 4 digits of that account, never the whole number. */
  account_last4?: string | null
  created_at: string
}

export type LoanType = 'home' | 'car' | 'personal' | 'other'

/** A loan paid in equal monthly amounts, with no billing cycle. */
export interface Loan {
  id: string
  user_id: string
  type: LoanType
  name: string
  lender: string | null
  /** Principal owed before any payment recorded in the app; see `loanView`. */
  base_balance: number
  monthly_amount: number
  due_day: number
  /** %/year; null when the user doesn't know it. */
  interest_rate: number | null
  total_months: number | null
  /** Periods paid outside the app. */
  paid_months: number
  sort_order: number
  created_at: string
}

export type GoalKind = 'debt' | 'save'
/** `done`: reached; `ended`: the user stopped it. */
export type GoalStatus = 'active' | 'done' | 'ended'

/** A card or loan with debt when a debt goal was set, and what it owed then. */
export interface GoalStartItem {
  kind: 'card' | 'loan'
  id: string
  balance: number
}

/** JJ-83 (migration 0016): one active goal per user per kind; progress is worked out in `src/lib/goals.ts`. */
export interface Goal {
  id: string
  user_id: string
  kind: GoalKind
  /** Savings only; debt: null. */
  name: string | null
  /** Savings: the amount wanted; debt: null (the target is no debt). */
  target_amount: number | null
  /** First day of the target month, `YYYY-MM-01`. */
  target_month: string
  /** Savings: the linked wallet; null once it is deleted, and for debt. */
  account_id: string | null
  /** `YYYY-MM-DD`. */
  start_date: string
  /** Debt: "หนี้ทั้งหมด" at start; savings: the wallet balance at start. */
  start_amount: number
  /** Debt only. */
  start_items: GoalStartItem[]
  /** Shown when the goal was set; kept for history, screens recompute it. */
  monthly_amount: number
  status: GoalStatus
  completed_at: string | null
  created_at: string
  updated_at: string
}

export interface Tables {
  profiles: Profile
  loans: Loan
  accounts: Account
  categories: CustomCategory
  credit_cards: CreditCard
  installments: Installment
  subscriptions: Subscription
  transactions: Transaction
  goals: Goal
}
export type TableName = keyof Tables

type ServerSet = 'user_id' | 'created_at'
export type NewCategory = Omit<CustomCategory, ServerSet>
export type NewAccount = Omit<Account, ServerSet>
export type NewCard = Omit<CreditCard, ServerSet>
export type NewLoan = Omit<Loan, ServerSet>
export type NewInstallment = Omit<Installment, ServerSet>
export type NewSubscription = Omit<Subscription, ServerSet>
export type NewTransaction = Omit<Transaction, ServerSet>
export type NewGoal = Omit<Goal, ServerSet | 'updated_at'>
