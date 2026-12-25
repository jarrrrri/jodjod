import { Info } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Sheet } from '../../components/ui/Sheet'
import { baht, toNumber } from '../../lib/format'
import type { LoanView } from '../../lib/loans'
import { checkSpend, findWallet } from '../../lib/wallets'
import { payLoan, useData, useLoanViews } from '../../store/data'
import { closeSheet, showToast } from '../../store/ui'
import { PayOptions, type PayOption } from '../cards-and-debt/PayOptions'
import { pickedWalletId } from '../chat-logger/payMethod'
import { PayFromChips } from '../wallets/PayFromChips'

type Type = 'period' | 'custom' | 'full'

/**
 * JJ-142 "จ่ายค่างวด": how much was paid and from which wallet. `extra`: an extra payment (โปะ) once
 * this month's period is paid; it is not a period and all of it reduces principal.
 */
export function LoanPaySheet({ loan, extra = false }: { loan: LoanView; extra?: boolean }) {
  const [type, setType] = useState<Type>(extra ? 'custom' : 'period')
  const [custom, setCustom] = useState('')
  const accounts = useData((s) => s.accounts)
  const transactions = useData((s) => s.transactions)
  const [pickedWallet, setPickedWallet] = useState<string | null>(null)
  // The default wallet until one is picked, and again if the one picked is deleted from another device.
  const walletId = pickedWalletId({ cardId: null, walletId: pickedWallet }, undefined, accounts)
  const wallet = findWallet(accounts, walletId)

  // A regular payment pays this month's interest too; an extra one goes to principal only.
  const payoff = extra ? loan.balance : loan.payoff
  const period = Math.min(loan.monthly_amount, payoff)
  const typed = toNumber(custom)
  const amount = type === 'full' ? payoff : type === 'period' ? period : typed > 0 ? typed : 0
  const valid = amount > 0

  const warning =
    amount > payoff
      ? `เกินยอดปิดทั้งหมด (${baht(payoff)}) เงินต้นคงเหลือจะเป็น ฿0`
      : !extra && type === 'custom' && amount > 0 && amount < period
        ? `ต่ำกว่าค่างวด ${baht(period)} อาจมีค่าปรับหรือดอกเบี้ยผิดนัด`
        : ''

  // Only a warning, as in the card PaySheet: the balance in the app may be behind the real one.
  const spend = wallet && valid ? checkSpend(wallet, amount, transactions) : undefined

  function confirm(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    closeSheet()
    void payLoan(loan, amount, walletId, extra).then((saved) => {
      if (saved) showToast(`บันทึก${extra ? 'การโปะ' : 'ค่างวด'} ${baht(amount)} แล้ว`)
    })
  }

  const options: PayOption<Type>[] = [
    ...(extra ? [] : [{ type: 'period' as const, label: 'ค่างวดนี้', sub: `ตัดทุกวันที่ ${loan.due_day}`, amount: baht(period) }]),
    { type: 'custom', label: 'ระบุเอง', sub: type === 'custom' ? 'พิมพ์ยอดในช่องทางขวา' : extra ? 'ยอดที่โปะเพิ่ม ลดเงินต้นทั้งหมด' : 'ใส่ยอดที่จ่ายจริง', amount: typed > 0 ? baht(typed) : '฿—' },
    { type: 'full', label: 'ปิดยอดทั้งหมด', sub: extra || payoff === loan.balance ? 'เงินต้นคงเหลือทั้งหมด' : 'เงินต้นคงเหลือ + ดอกเบี้ยเดือนนี้', amount: baht(payoff) },
  ]

  return (
    <Sheet title={extra ? 'โปะเพิ่ม' : 'จ่ายค่างวด'} subtitle={`${loan.name} · ${loan.type === 'car' ? 'ยอดคงเหลือ' : 'เงินต้นคงเหลือ'} ${baht(loan.balance)}`}>
      <form noValidate onSubmit={confirm} className="flex flex-col gap-3.5">
        <PayOptions options={options} value={type} onPick={setType} customType="custom" custom={custom} onCustom={setCustom} />
        {warning && (
          <div role="alert" className="rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] leading-relaxed text-amber-800">
            {warning}
          </div>
        )}
        <PayFromChips accounts={accounts} walletId={walletId} onPick={setPickedWallet} />
        {spend && spend.status !== 'ok' && <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] leading-relaxed break-words text-amber-800">{spend.message}</p>}
        <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
          <Info size={16} className="mt-px shrink-0" />
          {extra ? 'ยอดโปะไม่นับเป็นงวด หักเงินต้นทั้งก้อน' : loan.payoff > loan.balance ? 'นับเป็น 1 งวด หักดอกเบี้ยเดือนนี้ก่อน ที่เหลือลดเงินต้น' : 'นับเป็น 1 งวด หักจากยอดคงเหลือทั้งก้อน'} แอปจะบันทึกรายการของวันนี้ให้ {wallet && `และหักยอดจาก ${wallet.name} `}แอปไม่ได้โอนเงินให้ ต้องจ่ายกับผู้ให้กู้เอง
        </div>
        <button disabled={!valid} className="h-[52px] rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white disabled:bg-slate-200 disabled:text-slate-600">
          {valid ? `ยืนยัน${extra ? 'โปะ' : 'จ่าย'} ${baht(amount)}` : 'ระบุยอดที่จ่าย'}
        </button>
      </form>
    </Sheet>
  )
}

/** The sheet for the loan `id`, as it is now; nothing once the loan is deleted. */
export function LoanPaySheetFor({ id, extra }: { id: string; extra?: boolean }) {
  const loan = useLoanViews().find((l) => l.id === id)
  return loan ? <LoanPaySheet loan={loan} extra={extra} /> : null
}
