// Typed builders for the demo database (localStorage key DEMO_KEY, shape = Store in src/lib/db.ts).
// Row types come from the app, so a schema change becomes a TypeScript error here.
// Fake data only: never names, card numbers or amounts from real statements or slips.
import type { Account, CreditCard, CustomCategory, Installment, Loan, Profile, Subscription, TableName, Tables, Transaction } from '../../src/types/database'

export const DEMO_KEY = 'jodjai:demo'
/** Set by the app's demo login; without it the app shows the login screen. */
export const DEMO_SESSION_KEY = 'jodjai:demo-session'

/** The frozen "now" of every test (Asia/Bangkok), see fixtures.ts. */
export const NOW = new Date('2026-12-15T10:00:00+07:00')

/** What gets written to localStorage: every table, as the app stores it. */
export type SeedStore = { [T in TableName]: Tables[T][] }

const BASE = { user_id: 'demo', created_at: '2026-12-01T00:00:00.000Z' }
let counter = 0
const nextId = (prefix: string) => `${prefix}-${++counter}`

const wallet = (over: Partial<Account> = {}): Account => ({
  id: nextId('wallet'),
  ...BASE,
  kind: 'bank',
  type: 'บัญชีธนาคาร',
  name: 'กระเป๋าทดสอบ',
  institution: null,
  base_amount: 0,
  value_updated_at: null,
  sort_order: 1,
  color: 0,
  show_in_chat: true,
  is_default: false,
  ...over,
})

/** "บัญชีหลัก": the one wallet every user has. */
const mainWallet = (over: Partial<Account> = {}): Account =>
  wallet({ id: 'wallet-main', name: 'บัญชีหลัก', sort_order: 0, is_default: true, ...over })

const card = (over: Partial<CreditCard> = {}): CreditCard => ({
  id: nextId('card'),
  ...BASE,
  bank_name: 'ธนาคารทดสอบ',
  card_name: 'บัตรทดสอบ',
  last_four_digits: '0000',
  card_color: '#4F46E5',
  credit_limit: 50000,
  initial_balance: 0,
  interest_rate: 16,
  statement_day: 25,
  due_day: 10,
  is_pinned: true,
  sort_order: 0,
  limit_group: null,
  ...over,
})

/** A transaction dated "now"; an expense of ฿40 paid from the default wallet unless overridden. */
const tx = (over: Partial<Transaction> = {}): Transaction => ({
  id: nextId('tx'),
  ...BASE,
  tx_date: NOW.toISOString(),
  type: 'EXPENSE',
  category: 'อาหาร',
  category_id: null,
  item_title: 'ข้าว',
  amount: 40,
  payment_method: 'CASH_TRANSFER',
  card_id: null,
  card_name_snapshot: null,
  account_id: null,
  to_account_id: null,
  is_edited: false,
  metadata: {},
  ...over,
})

const category = (over: Partial<CustomCategory> = {}): CustomCategory => ({
  id: nextId('category'),
  ...BASE,
  label: 'หมวดทดสอบ',
  kind: 'out',
  color: 0,
  keywords: [],
  ...over,
})

const loan = (over: Partial<Loan> = {}): Loan => ({
  id: nextId('loan'),
  ...BASE,
  type: 'personal',
  name: 'สินเชื่อทดสอบ',
  lender: null,
  base_balance: 60000,
  monthly_amount: 5000,
  due_day: 5,
  interest_rate: null,
  total_months: 12,
  paid_months: 0,
  sort_order: 0,
  ...over,
})

const installment = (cardId: string, over: Partial<Installment> = {}): Installment => ({
  id: nextId('installment'),
  ...BASE,
  card_id: cardId,
  item_name: 'ผ่อนทดสอบ',
  total_amount: 12000,
  monthly_amount: 1000,
  total_months: 12,
  paid_months: 0,
  ...over,
})

const subscription = (over: Partial<Subscription> = {}): Subscription => ({
  id: nextId('subscription'),
  ...BASE,
  kind: 'out',
  card_id: null,
  account_id: null,
  service_name: 'บริการทดสอบ',
  monthly_amount: 100,
  billing_day: 20,
  cycle_months: 1,
  anchor_month: null,
  auto_record: true,
  is_active: true,
  // Handled up to last month, so nothing is recorded on load unless a test wants it.
  billed_through: '2026-11-30',
  category: null,
  category_id: null,
  weekend_shift: false,
  skip_month: null,
  ...over,
})

const profile = (over: Partial<Profile> = {}): Profile => ({
  id: 'demo',
  display_name: null,
  monthly_income: 0,
  payoff_strategy: 'AVALANCHE',
  ai_consent: null,
  ai_consent_at: null,
  ai_consent_version: null,
  ...BASE,
  ...over,
})

/**
 * A whole store. Tables you leave out are empty; the default wallet "บัญชีหลัก" (฿0) is added
 * unless you pass your own default one in `accounts`.
 */
function store(tables: Partial<SeedStore> = {}): SeedStore {
  const accounts = tables.accounts ?? []
  return {
    profiles: [],
    loans: [],
    goals: [],
    categories: [],
    credit_cards: [],
    installments: [],
    subscriptions: [],
    transactions: [],
    ...tables,
    accounts: accounts.some((a) => a.is_default) ? accounts : [mainWallet(), ...accounts],
  }
}

export const seed = { store, mainWallet, wallet, card, tx, category, loan, installment, subscription, profile }
