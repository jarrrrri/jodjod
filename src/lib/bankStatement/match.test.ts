// JJ-43: which wallet a bank statement belongs to, and which of its rows start unticked.
// All names, account numbers and amounts are made up.
import { describe, expect, it } from 'vitest'
import { INCOME_CATEGORY, type Account, type CreditCard, type Transaction } from '../../types/database'
import { KBANK_EN_FOOT, KBANK_EN_HEAD, KBANK_EN_ROWS } from './kbank.fixtures'
import { buildBankRows, cardPaidBy, looksLikeSelf, UNREADABLE_REASON, walletMatch, type BankRow } from './match'
import { parseBankLines } from './parse'
import { pinDefaultRows } from '../wallets'
import type { BankLine, BankStatement } from './types'

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0 })
const ew = wallet({ id: 'ew', kind: 'ewallet', name: 'วอลเล็ต', sort_order: 2 })

const card = (over: Partial<CreditCard>): CreditCard => ({
  id: 'c', user_id: 'u', bank_name: 'Fake Bank', card_name: 'Fake Card', last_four_digits: '0000', card_color: '#000', credit_limit: 50000,
  initial_balance: 0, interest_rate: 16, statement_day: 10, due_day: 28, is_pinned: false, sort_order: 0, limit_group: null, created_at: '', ...over,
})
const cardx = card({ id: 'cx', bank_name: 'SCB', card_name: 'CardX สมมติ', last_four_digits: '9876' })
const firstChoice = card({ id: 'fc', bank_name: 'Krungsri', card_name: 'First Choice สมมติ', last_four_digits: '5432' })

const s100 = (n: number) => Math.round(n * 100)
const line = (date: string, time: string, amount: number, balance: number, description = 'ร้านสมมติ'): BankLine => ({
  date, time, amount, balance, description, kind: amount > 0 ? 'in' : 'out', key: `${date}|${time}|${s100(amount)}|${s100(balance)}`,
})
const statement = (lines: BankLine[], over: Partial<BankStatement> = {}): BankStatement => ({
  fingerprint: 'fp-en', bank: 'scb', accountLast4: '1234', holderName: 'นาย ทดสอบ ตัวอย่าง', periodFrom: '2026-12-01', periodTo: '2026-12-15',
  openingBalance: 2500, closingBalance: 2500, lines, balanceChecks: true, ...over,
})

let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: new Date(2026, 11, 5, 12).toISOString(), type: 'EXPENSE', category: 'อาหาร', category_id: null,
  item_title: 'รายการสมมติ', amount: 100, payment_method: 'CASH_TRANSFER', card_id: null, card_name_snapshot: null, account_id: null,
  is_edited: false, metadata: {}, created_at: '', ...over,
})
/** A row already imported from a bank statement into `account_id`. */
const imported = (l: BankLine, account_id: string, fp = 'fp-en') =>
  tx({ type: l.amount > 0 ? 'INCOME' : 'EXPENSE', amount: Math.abs(l.amount), tx_date: new Date(`${l.date}T12:00:00`).toISOString(), account_id, metadata: { statement: { fp, line: l.key, at: '', until: '2026-12-15' } } })

const build = (s: BankStatement, w: Account, transactions: Transaction[] = [], cards: CreditCard[] = []) => {
  const r = buildBankRows(s, w, { transactions, cards, custom: [] })
  if (!r.ok) throw new Error(r.reason)
  return r.rows
}
const flags = (rows: BankRow[]) => rows.map((r) => [r.flag ?? null, r.on])

describe('walletMatch', () => {
  const file = { bank: 'scb' as const, accountLast4: '1234' }

  it('same: the wallet has the file bank + last 4', () => {
    const w = { ...main, statement_bank: 'scb', account_last4: '1234' }
    expect(walletMatch(file, w, [w, ew])).toEqual({ status: 'same', owner: w })
  })

  it('unknown: nothing saved, owner found when another wallet has the pair', () => {
    const owner = { ...ew, statement_bank: 'scb', account_last4: '1234' }
    expect(walletMatch(file, main, [main, owner])).toEqual({ status: 'unknown', owner })
  })

  it('unknown with no owner', () => {
    expect(walletMatch(file, main, [main, ew])).toEqual({ status: 'unknown', owner: null })
  })

  it('other: a different pair saved; same last 4 at another bank is not the owner', () => {
    const w = { ...main, statement_bank: 'scb', account_last4: '9999' }
    const kb = { ...ew, statement_bank: 'kbank', account_last4: '1234' }
    expect(walletMatch(file, w, [w, kb])).toEqual({ status: 'other', owner: null })
  })

  it('other, with the owner named', () => {
    const w = { ...main, statement_bank: 'kbank', account_last4: '1234' }
    const owner = { ...ew, statement_bank: 'scb', account_last4: '1234' }
    expect(walletMatch(file, w, [w, owner])).toEqual({ status: 'other', owner })
  })

  it('a deleted wallet with the pair is not the owner', () => {
    const gone = { ...ew, statement_bank: 'scb', account_last4: '1234', archived_at: '2026-12-01T00:00:00Z' }
    expect(walletMatch(file, main, [main, gone]).owner).toBeNull()
  })
})

describe('buildBankRows', () => {
  const a = line('2026-12-02', '09:00', -300, 2200)
  const b = line('2026-12-05', '10:00', 1000, 3200, 'รับโอนจาก ผู้จ่ายสมมติ')
  const c = line('2026-12-12', '11:00', -450.5, 2749.5)

  it('balanceChecks false: refuses with a reason', () => {
    expect(buildBankRows(statement([a, b], { balanceChecks: false }), main, { transactions: [], cards: [], custom: [] })).toEqual({ ok: false, reason: UNREADABLE_REASON })
  })

  it('empty statement: no rows', () => {
    expect(build(statement([]), main)).toEqual([])
  })

  it('plain rows are ticked, amount positive to the satang, income gets the income category', () => {
    const rows = build(statement([a, b, c]), main)
    expect(flags(rows)).toEqual([[null, true], [null, true], [null, true]])
    expect(rows.map((r) => [r.amount, r.income, r.date])).toEqual([[300, false, '2026-12-02'], [1000, true, '2026-12-05'], [450.5, false, '2026-12-12']])
    expect(rows[1].category).toEqual({ category: INCOME_CATEGORY, category_id: null })
  })

  describe('done', () => {
    it('a Thai copy is done when the English copy (other fingerprint) was imported', () => {
      const saved = [a, b, c].map((l) => imported(l, 'main', 'fp-en'))
      const th = statement([a, b, c].map((l) => ({ ...l, description: 'คำอธิบายภาษาไทย' })), { fingerprint: 'fp-th' })
      expect(flags(build(th, main, saved))).toEqual([['done', false], ['done', false], ['done', false]])
    })

    it('overlapping periods: only the rows already saved are done', () => {
      const d = line('2026-12-20', '08:00', -50, 2699.5)
      const saved = [a, b, c].map((l) => imported(l, 'main'))
      const rows = build(statement([c, d], { periodFrom: '2026-12-10', periodTo: '2026-12-31' }), main, saved)
      expect(flags(rows)).toEqual([['done', false], [null, true]])
    })

    it('per wallet: the same key saved in another wallet does not make it done', () => {
      expect(flags(build(statement([a]), main, [imported(a, 'ew')]))).toEqual([[null, true]])
      expect(flags(build(statement([a]), ew, [imported(a, 'ew')]))).toEqual([['done', false]])
    })

    it('a transfer into the wallet saved from its statement is done there', () => {
      const t = tx({ type: 'TRANSFER', amount: 1000, account_id: 'ew', to_account_id: 'main', metadata: { transfer: 'wallet', statement: { fp: 'fp-en', line: b.key, at: '', until: '2026-12-15' } } })
      expect(flags(build(statement([b]), main, [t]))).toEqual([['done', false]])
    })
  })

  describe('repeated key (+100, -100, +100 in one minute)', () => {
    const r1 = line('2026-12-03', '10:00', 100, 200)
    const r2 = line('2026-12-03', '10:00', -100, 100)
    const r3 = line('2026-12-03', '10:00', 100, 200)
    const s = statement([r1, r2, r3])

    it('rows 1 and 3 really share a key', () => {
      expect(r1.key).toBe(r3.key)
    })

    it('first import: all three ticked', () => {
      expect(flags(build(s, main))).toEqual([[null, true], [null, true], [null, true]])
    })

    it('one of the two saved: exactly one of them is offered', () => {
      const rows = build(s, main, [imported(r1, 'main')])
      expect(flags(rows)).toEqual([['done', false], [null, true], [null, true]])
      expect(rows.filter((r) => r.line.key === r1.key && r.on)).toHaveLength(1)
    })

    it('both saved (and the -100): nothing offered', () => {
      const rows = build(s, main, [imported(r1, 'main'), imported(r3, 'main'), imported(r2, 'main')])
      expect(rows.filter((r) => r.on)).toHaveLength(0)
      expect(rows.every((r) => r.flag === 'done')).toBe(true)
    })
  })

  describe('dup', () => {
    const typed = (over: Partial<Transaction>) => tx({ item_title: 'ข้าวสมมติ', amount: 450.5, tx_date: new Date(2026, 11, 10, 19).toISOString(), ...over })

    it('matches a typed row of the default wallet with no account_id', () => {
      const rows = build(statement([c]), main, [typed({ account_id: null })])
      expect(rows[0]).toMatchObject({ flag: 'dup', flagRef: 'ข้าวสมมติ', on: false })
    })

    it('that row is not the e-wallet\'s', () => {
      expect(flags(build(statement([c]), ew, [typed({ account_id: null })]))).toEqual([[null, true]])
    })

    it('needs the same direction, the same satang, within 3 days, paid by transfer', () => {
      const s = statement([c])
      expect(flags(build(s, main, [typed({ amount: 450.51 })]))).toEqual([[null, true]])
      expect(flags(build(s, main, [typed({ type: 'INCOME' })]))).toEqual([[null, true]])
      expect(flags(build(s, main, [typed({ tx_date: new Date(2026, 11, 8, 12).toISOString() })]))).toEqual([[null, true]])
      expect(flags(build(s, main, [typed({ payment_method: 'CREDIT_CARD', card_id: 'cx' })]))).toEqual([[null, true]])
      expect(flags(build(s, main, [typed({ tx_date: new Date(2026, 11, 15, 12).toISOString() })]))).toEqual([['dup', false]])
    })

    it('one existing row marks only one statement row', () => {
      const x = line('2026-12-12', '11:00', -200, 1000)
      const y = line('2026-12-12', '11:05', -200, 800)
      expect(flags(build(statement([x, y]), main, [typed({ amount: 200 })]))).toEqual([['dup', false], [null, true]])
      expect(flags(build(statement([x, y]), main, [typed({ amount: 200 }), typed({ amount: 200 })]))).toEqual([['dup', false], ['dup', false]])
    })

    it('matches a card bill payment and wallet transfers in and out', () => {
      const out = line('2026-12-12', '11:00', -3000, 1000)
      const into = line('2026-12-12', '12:00', 700, 1700)
      const rows = build(statement([out, into]), main, [
        typed({ type: 'CARD_BILL_PAYMENT', amount: 3000, card_id: 'cx', item_title: 'จ่ายบัตร' }),
        typed({ type: 'TRANSFER', amount: 700, account_id: 'ew', to_account_id: 'main', metadata: { transfer: 'wallet' }, item_title: 'โอนเข้า' }),
      ])
      expect(rows.map((r) => [r.flag, r.flagRef])).toEqual([['dup', 'จ่ายบัตร'], ['dup', 'โอนเข้า']])
    })

    it('a card bill payment saved from the card statement is a twin of the bank row paying it', () => {
      // importStatement saves it with no account_id (the default wallet's), so without this both would count.
      const fromCard = tx({ type: 'CARD_BILL_PAYMENT', amount: 3000, card_id: 'cx', item_title: 'PAYMENT THANK YOU', tx_date: new Date(2026, 11, 11, 12).toISOString(), metadata: { statement: { fp: 'fp-card', line: '0-4', at: '', period: '2026-12-10' } } })
      const pay = line('2026-12-12', '11:00', -3000, 1000, 'ชำระบัตรเครดิต CARDX')
      expect(build(statement([pay]), main, [fromCard], [cardx])[0]).toMatchObject({ flag: 'dup', on: false })
      // Switching the default wallet writes account_id on the card statement's row: still a twin.
      const [pinned] = pinDefaultRows([fromCard], 'main')
      expect(pinned.account_id).toBe('main')
      expect(build(statement([pay]), { ...main, is_default: false }, [pinned], [cardx])[0]).toMatchObject({ flag: 'dup', on: false })
    })
  })

  describe('pay', () => {
    it('names a card of the app: ticked, with that card', () => {
      const rows = build(statement([line('2026-12-12', '11:00', -3000, 1000, 'ชำระบัตรเครดิต CARDX')]), main, [], [cardx, firstChoice])
      expect(rows[0]).toMatchObject({ flag: 'pay', cardId: 'cx', flagRef: 'CardX สมมติ', on: true })
    })

    it('a CardX-bank card is matched by an SCB-named row with a credit word', () => {
      const cx = { ...cardx, bank_name: 'CardX' }
      const rows = build(statement([line('2026-12-12', '11:00', -3000, 1000, 'ชำระบัตรเครดิต SCB')]), main, [], [cx])
      expect(rows[0]).toMatchObject({ flag: 'pay', cardId: 'cx', on: true })
    })

    it('a card payment with no card of the app: unticked, no card', () => {
      const rows = build(statement([line('2026-12-12', '11:00', -3000, 1000, 'KTC CREDIT CARD PAYMENT')]), main, [], [cardx])
      expect(rows[0]).toMatchObject({ flag: 'pay', cardId: null, on: false })
    })

    it('plain SCB without a credit word is a transfer, not a card payment', () => {
      const rows = build(statement([line('2026-12-12', '11:00', -3000, 1000, 'Transfer Withdrawal · K PLUS · To SCB X4444 คนอื่น สมมติ')]), main, [], [cardx])
      expect(rows[0].flag).toBeUndefined()
      expect(rows[0]).toMatchObject({ cardId: null, on: true })
    })

    it('money in is never a card payment', () => {
      expect(build(statement([line('2026-12-12', '11:00', 300, 1300, 'CARDX CASHBACK')]), main, [], [cardx])[0].flag).toBeUndefined()
    })
  })

  describe('cardPaidBy', () => {
    it('a card bill paid by direct debit is a card payment, in both copies', () => {
      const fc = { ...cardx, id: 'fc', bank_name: 'Krungsri', card_name: 'First Choice สมมติ' }
      for (const text of ['Direct Debit · Online Direct Debit · To X6666 KRUNGSRI FIRST CHOICE', 'หักบัญชี · Online Direct Debit · เพื่อชำระ X6666 KRUNGSRI FIRST CHOICE']) expect(cardPaidBy(text, [fc])).toEqual({ pays: true, card: fc })
    })

    it('debit card spending and shops with a similar name are not card payments', () => {
      const the1 = { ...cardx, id: 'c1', bank_name: 'Central The 1', card_name: 'The 1 สมมติ' }
      for (const text of ['Debit Card Spending EDC CENTRAL WORLD', 'ชำระด้วยบัตรเดบิต เซ็นทรัล', 'THE 101 COFFEE']) expect(cardPaidBy(text, [the1])).toEqual({ pays: false, card: null })
      expect(cardPaidBy('Bill Payment THE 1', [the1]).card).toBe(the1)
    })

    it('a plain bank name counts with the card last 4', () => {
      expect(cardPaidBy('โอนไป SCB x9876', [cardx])).toEqual({ pays: true, card: cardx })
      expect(cardPaidBy('โอนไป SCB x1111', [cardx])).toEqual({ pays: false, card: null })
    })

    it('two cards of one issuer: only the last 4 picks one', () => {
      const other = card({ id: 'cx2', bank_name: 'SCB', card_name: 'CardX อีกใบ', last_four_digits: '1357' })
      expect(cardPaidBy('ชำระบัตร CARDX', [cardx, other])).toEqual({ pays: true, card: null })
      expect(cardPaidBy('ชำระบัตร CARDX 1357', [cardx, other])).toEqual({ pays: true, card: other })
    })

    it('Krungsri First Choice by card name alone', () => {
      expect(cardPaidBy('Bill Payment KRUNGSRI FIRST CHOICE', [cardx, firstChoice]).card).toBe(firstChoice)
    })
  })

  describe('self', () => {
    it('SCB-shaped row to the holder\'s own PromptPay', () => {
      const rows = build(statement([line('2026-12-05', '09:15', -300, 2200, 'PromptPay x1111 นาย ทดสอบ ตัวอย่าง')]), main)
      expect(rows[0]).toMatchObject({ flag: 'self', on: false, toWalletId: null })
    })

    it('KBank rows as the parser gives them: the transfers to and from the holder are self', () => {
      const s = { ...parseBankLines([...KBANK_EN_HEAD, ...KBANK_EN_ROWS, ...KBANK_EN_FOOT]), fingerprint: 'fp-kb' }
      expect(build(s, main).map((r) => r.flag ?? null)).toEqual(['self', 'self', null, null, null])
    })

    it('a title and a trailing + are left out; prefix either way', () => {
      expect(looksLikeSelf('โอนไป น.ส. ทดสอบตัวอย่าง', 'นางสาว ทดสอบตัวอย่าง')).toBe(true)
      expect(looksLikeSelf('To MR. SAMPLE TES+', 'MR. SAMPLE TEST')).toBe(true)
      expect(looksLikeSelf('from sample test extra', 'Ms. Sample Test')).toBe(true)
    })

    it('fewer than 6 letters, another name or no holder: not self', () => {
      expect(looksLikeSelf('To MR. SAMP', 'MR. SAMPLE TEST')).toBe(false)
      expect(looksLikeSelf('PromptPay x1111 นาย สมมติ คนอื่น', 'นาย ทดสอบ ตัวอย่าง')).toBe(false)
      expect(looksLikeSelf('To MR. SAMPLE TEST')).toBe(false)
    })
  })
})
