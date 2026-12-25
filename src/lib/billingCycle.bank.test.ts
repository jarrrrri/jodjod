// JJ-43 risk: a card bill paid from a bank statement import carries `metadata.statement` too. It must
// not make the card look "from the card statement" (exactSource / importedAt). Fake data only.
import { describe, expect, it } from 'vitest'
import type { CreditCard, Transaction } from '../types/database'
import { cycleView } from './billingCycle'
import { cardView } from './calculators'

const today = new Date(2026, 11, 20, 12)
const card: CreditCard = {
  id: 'c', user_id: 'u', bank_name: 'SCB', card_name: 'CardX สมมติ', last_four_digits: '9876', card_color: '#000', credit_limit: 50000, initial_balance: 6000,
  interest_rate: 16, statement_day: 15, due_day: 28, is_pinned: false, sort_order: 0, limit_group: null, created_at: '',
}
let seq = 0
const tx = (over: Partial<Transaction>): Transaction => ({
  id: `t${++seq}`, user_id: 'u', tx_date: new Date(2026, 11, 16, 12).toISOString(), type: 'CARD_BILL_PAYMENT', category: 'ชำระบัตรเครดิต', category_id: null,
  item_title: 'ชำระบัตรเครดิต CARDX', amount: 2000, payment_method: 'CASH_TRANSFER', card_id: 'c', card_name_snapshot: 'CardX สมมติ', account_id: null,
  is_edited: false, metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] } }, created_at: '', ...over,
})
const cycle = (rows: Transaction[], c = card) => cycleView(cardView(c, [], [], rows, today), rows, today)

describe('cycleView with a bank statement pay row', () => {
  // The bank statement ends on the card's statement date (15 Dec), so its `until` is that date.
  const bankPay = tx({ account_id: 'main', metadata: { payment: { pay_type: 'custom', installment_amount: 0, installments: [] }, statement: { fp: 'fp-bank', line: '2026-12-16|09:00|-200000|50000', at: '2026-12-20T05:00:00Z', until: '2026-12-15' } } })

  it('the card has no card statement imported: not exact from a statement', () => {
    const v = cycle([bankPay])
    expect(v.statementDate.getDate()).toBe(15)
    expect(v.exactSource).toBe('typed')
    expect(v.importedAt).toBeNull()
    expect(v.paid).toBe(2000)
  })

  it('a real card statement row still counts', () => {
    const fromCard = tx({ type: 'EXPENSE', payment_method: 'CREDIT_CARD', amount: 500, tx_date: new Date(2026, 11, 10, 12).toISOString(), metadata: { statement: { fp: 'fp-card', line: '0-1', at: '2026-12-18T05:00:00Z', period: '2026-12-15' } } })
    const v = cycle([bankPay, fromCard], { ...card, bill_date: '2026-12-15', bill_total: 6500, bill_source: 'statement' })
    expect(v.exactSource).toBe('statement')
    expect(v.importedAt).toBe('2026-12-18T05:00:00Z')
  })
})
