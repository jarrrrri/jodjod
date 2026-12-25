import { cycleView } from '../../lib/billingCycle'
import { cardView, type CardView, type InstallmentView } from '../../lib/calculators'
import { PAYMENT_CATEGORY, type PaymentDetails, type PayType, type TxMetadata } from '../../types/database'
import { useData, newId } from './core'
import { addTransactions } from './transactions'

// Payments ------------------------------------------------------------------

/** `walletId`: the wallet it is paid from; null: the default wallet. */
const addPayment = (
  card: { id: string; card_name: string },
  title: string,
  amount: number,
  payment: PaymentDetails,
  { walletId = null, date = new Date(), slip, id = newId() }: { walletId?: string | null; date?: Date; slip?: TxMetadata['slip']; id?: string } = {},
) =>
  addTransactions([
    {
      id,
      tx_date: date.toISOString(),
      type: 'CARD_BILL_PAYMENT',
      category: PAYMENT_CATEGORY,
      category_id: null,
      item_title: title,
      amount,
      payment_method: 'CASH_TRANSFER',
      card_id: card.id,
      card_name_snapshot: card.card_name,
      account_id: walletId,
      is_edited: false,
      metadata: slip ? { payment, slip } : { payment },
    },
  ])

export const PAY_LABEL: Record<PayType, string> = {
  min: 'ขั้นต่ำ',
  custom: 'ระบุเอง',
  full: 'ตามยอด',
  installment: 'ผ่อนรายเดือน',
  installment_close: 'ปิดยอดผ่อน',
}

/** A bill payment carries no installment split (JJ-117): installment periods move on with the statement dates. */
const noSplit = (payType: PayType): PaymentDetails => ({ pay_type: payType, installment_amount: 0, installments: [] })

export const payBill = (card: CardView, amount: number, type: 'min' | 'custom' | 'full', walletId: string | null = null) =>
  addPayment(card, `ชำระบัตร ${card.card_name} (${PAY_LABEL[type]})`, amount, noSplit(type), { walletId })

/**
 * "จ่ายเต็มบิลแล้ว" in the chat: the same row as PaySheet "เต็มบิล", for `amount` (what is left of the
 * latest bill). `id` is the new row's, so the toast can undo it.
 */
export function payFullBill(card: CardView, amount: number, walletId: string | null = null) {
  const id = newId()
  return { id, saved: addPayment(card, `ชำระบัตร ${card.card_name} (${PAY_LABEL.full})`, amount, noSplit('full'), { walletId, id }) }
}

/** A bill payment read from a slip, on the slip's date: "full" when it is what was left of that day's bill. */
export function payBillFromSlip(card: CardView, amount: number, date: Date, ref?: string, walletId: string | null = null) {
  const { cards, installments, subscriptions, transactions } = useData.getState()
  const base = cards.find((c) => c.id === card.id) ?? card
  const due = cycleView(cardView(base, installments, subscriptions, transactions, date), transactions, date).due
  const type = amount === due ? 'full' : 'custom'
  return addPayment(card, `ชำระบัตร ${card.card_name} (${PAY_LABEL[type]})`, amount, noSplit(type), { walletId, date, slip: { ref } })
}

export const closeInstallment = (card: CardView, inst: InstallmentView) =>
  addPayment(card, `ปิดยอดผ่อน ${inst.item_name}`, inst.remaining, {
    pay_type: 'installment_close',
    installment_amount: inst.remaining,
    installments: [{ id: inst.id, periods: inst.left }],
  })

