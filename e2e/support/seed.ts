// Typed builders for the demo database (localStorage key DEMO_KEY, shape = Store in src/lib/db.ts).
// Row types come from the app, so a schema change becomes a TypeScript error here.
// Fake data only: never names, card numbers or amounts from real statements or slips.
import type { Account, CreditCard, CustomCategory, Goal, Installment, Loan, Profile, Subscription, TableName, Tables, Transaction } from '../../src/types/database'

export const DEMO_KEY = 'jodjai:demo'
/** Set by the app's demo login; without it the app shows the login screen. */
export const DEMO_SESSION_KEY = 'jodjai:demo-session'

/** The frozen "now" of every test (Asia/Bangkok), see fixtures.ts. */
export const NOW = new Date('2026-12-15T10:00:00+07:00')

/** A moment in 2026 (Asia/Bangkok), month 1-12: `at(12, 20)` is 20 Dec 2026 = 20 ธ.ค. 2569, noon. */
export const at = (month: number, day: number, hour = 12) => new Date(`2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00+07:00`)

/** "Today" of the billing-cycle flows (JJ-50 worked example). Pass it as `app.open(store, { today: TODAY_20_DEC })`. */
export const TODAY_20_DEC = at(12, 20)

/** "Today" of the goal flows in docs/REGRESSION.md (DG-*, GP-*): 24 Dec 2569. */
export const TODAY_24_DEC = at(12, 24)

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

/** A card charge dated `date`. */
const charge = (cardId: string, amount: number, date: Date, over: Partial<Transaction> = {}): Transaction =>
  tx({ payment_method: 'CREDIT_CARD', card_id: cardId, amount, tx_date: date.toISOString(), item_title: 'รูดบัตรทดสอบ', ...over })

/** A bill payment on a card, as the pay sheet saves it (custom amount, no installment part). */
const cardPayment = (cardId: string, amount: number, date: Date, over: Partial<Transaction> = {}): Transaction =>
  tx({
    type: 'CARD_BILL_PAYMENT',
    category: 'ชำระบัตรเครดิต',
    item_title: 'ชำระบัตรทดสอบ',
    amount,
    card_id: cardId,
    tx_date: date.toISOString(),
    metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } },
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

/**
 * The JJ-50 worked example (fake data), meant for today = 20 Dec 2569 (`TODAY_20_DEC`):
 * card A statement 3 / due 23, typed balance 9,300 + charges 1 Dec 400, 3 Dec 300, 4 Dec 1,000, 20 Dec 800;
 * card B statement 24 / due 10, charge 10 Nov 3,000, paid 3,000 on 8 Dec, charges 5 Dec 1,000 and 15 Dec 1,500;
 * card C (new) statement 10 / due 25, charge 19 Dec 400; car loan 6,200 due 28 Dec, unpaid; cash spending 5,000.
 * Bill A ~10,000, B paid, C no bill; to pay 16,200; spent 10,400.
 */
function billingExample(options: { cards?: ('A' | 'B' | 'C')[]; loan?: boolean; extra?: Transaction[]; over?: Partial<SeedStore> } = {}) {
  const A = card({ id: 'card-A', card_name: 'บัตรเอทดสอบ', last_four_digits: '1111', credit_limit: 80000, initial_balance: 9300, statement_day: 3, due_day: 23, sort_order: 0 })
  const B = card({ id: 'card-B', card_name: 'บัตรบีทดสอบ', last_four_digits: '2222', credit_limit: 30000, initial_balance: 0, statement_day: 24, due_day: 10, sort_order: 1 })
  const C = card({ id: 'card-C', card_name: 'บัตรซีทดสอบ', last_four_digits: '3333', credit_limit: 20000, initial_balance: 0, statement_day: 10, due_day: 25, sort_order: 2 })
  const car = loan({ id: 'loan-car', name: 'รถทดสอบ', base_balance: 300000, monthly_amount: 6200, due_day: 28, total_months: 48, paid_months: 10 })
  const all = [
    charge(A.id, 400, at(12, 1)),
    charge(A.id, 300, at(12, 3)),
    charge(A.id, 1000, at(12, 4)),
    charge(A.id, 800, at(12, 20)),
    charge(B.id, 3000, at(11, 10)),
    cardPayment(B.id, 3000, at(12, 8)),
    charge(B.id, 1000, at(12, 5)),
    charge(B.id, 1500, at(12, 15)),
    charge(C.id, 400, at(12, 19)),
    tx({ item_title: 'ข้าวสดทดสอบ', amount: 5000, tx_date: at(12, 12).toISOString() }),
  ]
  const picked = (options.cards ?? ['A', 'B', 'C']).map((k) => ({ A, B, C })[k])
  const ids = new Set(picked.map((c) => c.id))
  // Cash spending has no card; keep it and the rows of the cards picked.
  const transactions = [...all.filter((t) => !t.card_id || ids.has(t.card_id)), ...(options.extra ?? [])]
  return {
    A,
    B,
    C,
    car,
    store: store({ accounts: [mainWallet({ base_amount: 20000 })], credit_cards: picked, loans: options.loan === false ? [] : [car], transactions, ...options.over }),
  }
}

/**
 * An active debt goal as DG-12 saves it: 6 months from 24 Dec 2569 (target พ.ค. 70), start ฿100,000
 * over `card` (฿30,000) and `loan` (฿70,000). Pass the ids of the seeded card and loan.
 */
const debtGoal = (cardId: string, loanId: string, over: Partial<Goal> = {}): Goal => ({
  id: nextId('goal'),
  ...BASE,
  kind: 'debt',
  name: null,
  target_amount: null,
  target_month: '2027-05-01',
  account_id: null,
  start_date: '2026-12-24',
  start_amount: 100000,
  start_items: [
    { kind: 'card', id: cardId, balance: 30000 },
    { kind: 'loan', id: loanId, balance: 70000 },
  ],
  monthly_amount: 16667,
  status: 'active',
  completed_at: null,
  updated_at: BASE.created_at,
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

export const seed = { store, mainWallet, wallet, card, tx, charge, cardPayment, billingExample, category, loan, installment, subscription, profile, debtGoal }
