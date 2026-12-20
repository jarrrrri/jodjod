export type PayoffStrategy = 'AVALANCHE' | 'SNOWBALL'
export type TxType = 'INCOME' | 'EXPENSE' | 'CARD_BILL_PAYMENT'
export type PaymentMethod = 'CASH_TRANSFER' | 'CREDIT_CARD'

export const PAYMENT_CATEGORY = 'ชำระบัตรเครดิต'
export const EXPENSE_CATEGORIES = ['อาหาร', 'เดินทาง', 'ช้อปปิ้ง', 'บิล', 'อื่นๆ'] as const
export const INCOME_CATEGORY = 'รายรับ'
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]
export type Category = ExpenseCategory | typeof INCOME_CATEGORY | typeof PAYMENT_CATEGORY

export interface Profile {
  id: string
  display_name: string | null
  monthly_income: number
  payoff_strategy: PayoffStrategy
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
  /** Periods paid outside the app; see `installmentView` for the real progress. */
  paid_months: number
  created_at: string
}

export interface Subscription {
  id: string
  user_id: string
  /** null: paid by transfer or cash. */
  card_id: string | null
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
  before_income?: Pick<Transaction, 'category' | 'payment_method' | 'card_id' | 'card_name_snapshot'>
  payment?: PaymentDetails
  /** Set on items read from a slip. `ref` is "bank:reference" from its QR code. */
  slip?: { ref?: string }
  /** Set on expenses recorded automatically on a subscription's billing day. */
  subscription_id?: string
}

export interface Transaction {
  id: string
  user_id: string
  tx_date: string
  type: TxType
  category: Category
  item_title: string
  amount: number
  payment_method: PaymentMethod
  card_id: string | null
  card_name_snapshot: string | null
  is_edited: boolean
  metadata: TxMetadata
  created_at: string
}

export interface Tables {
  profiles: Profile
  credit_cards: CreditCard
  installments: Installment
  subscriptions: Subscription
  transactions: Transaction
}
export type TableName = keyof Tables

type ServerSet = 'user_id' | 'created_at'
export type NewCard = Omit<CreditCard, ServerSet>
export type NewInstallment = Omit<Installment, ServerSet>
export type NewSubscription = Omit<Subscription, ServerSet>
export type NewTransaction = Omit<Transaction, ServerSet>
