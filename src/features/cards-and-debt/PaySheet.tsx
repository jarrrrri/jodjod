import { Info } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { MoneyInput } from '../../components/ui/MoneyField'
import { OnCard, Sheet } from '../../components/ui/Sheet'
import { cycleView } from '../../lib/billingCycle'
import { round2, type CardView } from '../../lib/calculators'
import { baht, shortDate, toNumber } from '../../lib/format'
import { checkSpend, findWallet } from '../../lib/wallets'
import { payBill, useData } from '../../store/data'
import { closeSheet, showToast, useUi } from '../../store/ui'
import { pickedWalletId } from '../chat-logger/payMethod'
import { PayFromChips } from '../wallets/PayFromChips'

type Type = 'min' | 'custom' | 'full'

export function PaySheet({ card }: { card: CardView }) {
  const [type, setType] = useState<Type>('full')
  const [custom, setCustom] = useState('')
  const accounts = useData((s) => s.accounts)
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  // JJ-51: "เต็มบิล" is what is left of the latest bill, "ขั้นต่ำ" that bill's minimum (JJ-50).
  const { due, minimum, minimumStored, dueDate } = useMemo(() => cycleView(card, transactions, today), [card, transactions, today])
  const [pickedWallet, setPickedWallet] = useState<string | null>(null)
  // The default wallet until one is picked, and again if the one picked is deleted from another device.
  const walletId = pickedWalletId({ cardId: null, walletId: pickedWallet }, undefined, accounts)
  const wallet = findWallet(accounts, walletId)
  const typed = toNumber(custom)
  const amount = type === 'full' ? due : type === 'min' ? minimum : typed > 0 ? typed : 0
  const tooMuch = amount > due
  const valid = amount > 0 && !tooMuch

  const warning = tooMuch
    ? `ยอดที่ระบุเกินยอดที่ต้องชำระ (${baht(due)})`
    : type === 'custom' && amount > 0 && amount < minimum
      ? `ต่ำกว่ายอดขั้นต่ำ ${baht(minimum)} อาจมีค่าปรับและดอกเบี้ยผิดนัดชำระ`
      : amount > 0 && amount < due
        ? `ส่วนที่เหลือ ${baht(round2(due - amount))} อาจถูกคิดดอกเบี้ย ${card.interest_rate}% ต่อปี`
        : ''

  // Only a warning, as in the chat: the balance in the app may be behind the real one.
  const spend = wallet && valid ? checkSpend(wallet, amount, transactions) : undefined

  function confirm(e: FormEvent) {
    e.preventDefault()
    if (!valid) return
    closeSheet()
    void payBill(card, amount, type, walletId).then((saved) => {
      if (saved) showToast(`บันทึกการชำระ ${baht(amount)} แล้ว`)
    })
  }

  const options: { type: Type; label: string; sub: string; amount: string; disabled?: boolean }[] = [
    {
      type: 'min',
      label: 'ขั้นต่ำ',
      sub: minimum <= 0 ? 'จ่ายขั้นต่ำครบแล้ว' : minimumStored ? 'ตามใบแจ้งยอด หักที่จ่ายไปแล้ว' : 'ประมาณ 8% รวมงวดผ่อน · ดูยอดจริงในใบแจ้งหนี้',
      amount: baht(minimum),
      disabled: minimum <= 0,
    },
    { type: 'custom', label: 'ระบุเอง', sub: type === 'custom' ? 'พิมพ์ยอดในช่องทางขวา' : 'ใส่ยอดที่ต้องการชำระ', amount: typed > 0 ? baht(typed) : '฿—' },
    { type: 'full', label: 'ตามยอด (เต็มจำนวน)', sub: 'ไม่เสียดอกเบี้ย', amount: baht(due) },
  ]

  return (
    <Sheet title="ชำระบิลบัตร" subtitle={<span className="flex flex-wrap gap-x-1.5"><OnCard label="" card={card} />· ครบกำหนด {shortDate(dueDate)}</span>}>
      <form noValidate onSubmit={confirm} className="flex flex-col gap-3.5">
        <div role="radiogroup" aria-label="เลือกยอดที่จะชำระ" className="flex flex-col gap-2">
          {options.map((o) => {
            const on = type === o.type
            return (
              <div key={o.type} className={`flex items-center rounded-[14px] border-[1.5px] ${on ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'} ${o.disabled ? 'bg-slate-50' : ''}`}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={o.disabled}
                  onClick={() => setType(o.type)}
                  className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 text-left disabled:text-slate-400"
                >
                  <span className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-indigo-600' : 'border-slate-300'}`}>{on && <span className="size-2.5 rounded-full bg-indigo-600" />}</span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-[15px] font-semibold">{o.label}</span>
                    <span className={`text-xs ${o.disabled ? '' : 'text-muted'}`}>{o.sub}</span>
                  </span>
                  {!(on && o.type === 'custom') && <span className="shrink-0 font-bold">{o.amount}</span>}
                </button>
                {on && o.type === 'custom' && (
                  <label className="mr-3 flex h-11 w-[148px] shrink-0 items-center gap-1 rounded-[10px] border-[1.5px] border-indigo-500 bg-white px-2.5 font-bold">
                    <span aria-hidden="true" className="text-slate-600">฿</span>
                    <MoneyInput autoFocus aria-label="ยอดที่จะชำระ (บาท)" placeholder="0" value={custom} onValue={setCustom} className="w-full min-w-0 bg-transparent text-right text-base outline-none placeholder:text-slate-400" />
                  </label>
                )}
              </div>
            )
          })}
        </div>
        {warning && (
          <div role="alert" className={`rounded-xl px-3 py-2.5 text-[13px] leading-relaxed ${tooMuch ? 'bg-rose-50 text-rose-700' : 'bg-amber-50 text-amber-800'}`}>
            {warning}
          </div>
        )}
        <PayFromChips accounts={accounts} walletId={walletId} onPick={setPickedWallet} />
        {spend && spend.status !== 'ok' && <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] leading-relaxed break-words text-amber-800">{spend.message}</p>}
        <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
          <Info size={16} className="mt-px shrink-0" />
          กดยืนยันแล้ว แอปจะบันทึกรายการ “ชำระบัตรเครดิต” ของวันนี้ให้อัตโนมัติ {wallet && `และหักยอดจาก ${wallet.name} `}แอปไม่ได้โอนเงินให้ ต้องชำระกับธนาคารเอง
        </div>
        <button disabled={!valid} className="h-[52px] rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white disabled:bg-slate-200 disabled:text-slate-600">
          {valid ? `ยืนยันชำระ ${baht(amount)}` : 'ระบุยอดที่จะชำระ'}
        </button>
      </form>
    </Sheet>
  )
}
