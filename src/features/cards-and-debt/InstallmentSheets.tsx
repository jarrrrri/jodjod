import { Check, Pencil, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { digitsOnly, ErrorNote, Field, FormButtons, ProgressBar, Switch } from '../../components/ui/controls'
import { MoneyField } from '../../components/ui/MoneyField'
import { OnCard, Sheet } from '../../components/ui/Sheet'
import { dayInMonth, onBillAt, round2, usedHoldsFuture, type CardView, type InstallmentView } from '../../lib/calculators'
import { baht, shortDate, toNumber } from '../../lib/format'
import { addInstallment, closeInstallment, deleteInstallment, deleteTransaction, payInstallmentMonth, updateInstallment } from '../../store/data'
import { closeSheet, openSheet } from '../../store/ui'

const askDelete = (item: InstallmentView, closes: number) =>
  openSheet({
    kind: 'confirm',
    title: `ลบรายการผ่อน “${item.item_name}”?`,
    body: 'ยอดผ่อนที่เหลือจะไม่ถูกนับในหนี้บัตรอีก งวดที่เคยบันทึกว่าจ่ายแล้วยังอยู่ในประวัติ',
    yes: 'ลบเลย',
    closes,
    onYes: () => void deleteInstallment(item.id),
  })

export function InstallmentSheet({ card, item }: { card: CardView; item: InstallmentView }) {
  // Added after the latest statement date (JJ-56): its first period is on the next bill, so it can't be paid yet.
  const notBilled = !item.closed && !onBillAt(item, card.statementDate)
  const firstBill = dayInMonth(card.statementDate.getFullYear(), card.statementDate.getMonth() + 1, card.statement_day)
  const done = item.closed || item.paidThisCycle
  return (
    <Sheet title={item.item_name} subtitle={<OnCard label="ผ่อนบนบัตร" card={card} />}>
      <div className="flex flex-col gap-3 rounded-[18px] bg-violet-50 p-4 text-violet-950">
        <div className="flex items-end justify-between gap-2.5">
          <div className="flex flex-col gap-0.5">
            <span className="text-xs text-violet-800">ยอดคงเหลือ</span>
            <span className="text-[26px] leading-tight font-bold">{baht(item.remaining)}</span>
          </div>
          <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${done ? 'bg-emerald-100 text-emerald-800' : notBilled ? 'bg-violet-100 text-violet-800' : 'bg-amber-100 text-amber-800'}`}>
            {item.closed ? 'ปิดยอดแล้ว' : item.paidThisCycle ? 'งวดนี้จ่ายแล้ว' : notBilled ? 'เริ่มในบิลรอบหน้า' : 'รอจ่ายงวดเดือนนี้'}
          </span>
        </div>
        <ProgressBar percent={(item.paid / item.total_months) * 100} className="bg-violet-200 text-violet-600" />
        <div className="grid grid-cols-3 gap-2">
          {[
            ['ต่องวด', baht(item.monthly_amount)],
            ['จ่ายแล้ว', `${item.paid}/${item.total_months} งวด`],
            ['เหลือ', `${item.left} งวด`],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col">
              <span className="text-[11px] text-violet-800">{label}</span>
              <span className="text-sm font-bold">{value}</span>
            </div>
          ))}
        </div>
      </div>

      {notBilled && (
        <p className="text-center text-xs text-muted">งวดแรกจะอยู่ในบิลวันที่ {shortDate(firstBill)}</p>
      )}
      {!done && !notBilled && (
        <div className="flex flex-col gap-1.5">
          <button onClick={() => void payInstallmentMonth(card, item)} className="flex h-[52px] items-center justify-center gap-2 rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white">
            <Check size={16} strokeWidth={2.6} /> ผ่อนเดือนนี้แล้ว (งวดที่ {item.paid + 1})
          </button>
          <p className="text-center text-xs text-muted">จะบันทึกการจ่าย {baht(item.monthly_amount)} จากโอน/เงินสดให้อัตโนมัติ</p>
        </div>
      )}
      {item.paidThisCycle && !item.closed && (
        <div className="flex min-h-14 items-center gap-2.5 rounded-[14px] bg-emerald-50 py-2.5 pr-2.5 pl-3.5 text-emerald-700">
          <Check size={16} strokeWidth={2.6} className="shrink-0" />
          <span className="flex-1 text-sm font-semibold">{item.cycleUndoTxId ? 'จ่ายงวดเดือนนี้แล้ว' : 'จ่ายงวดเดือนนี้แล้ว รวมกับการชำระบิล'}</span>
          {item.cycleUndoTxId && (
            <button onClick={() => void deleteTransaction(item.cycleUndoTxId!)} className="h-9 rounded-[10px] border border-emerald-200 bg-white px-3 text-[13px] font-semibold">
              ยกเลิก
            </button>
          )}
        </div>
      )}
      {item.closed ? (
        <div className="rounded-[14px] bg-emerald-50 px-3.5 py-3 text-center text-sm font-semibold text-emerald-700">ปิดยอดรายการนี้แล้ว ไม่นับเป็นภาระผ่อนอีก</div>
      ) : (
        <button
          onClick={() =>
            openSheet({
              kind: 'confirm',
              danger: false,
              title: `ปิดยอด ${item.item_name} ${baht(item.remaining)}?`,
              body: 'จะบันทึกว่าจ่ายครบทุกงวดจากโอน/เงินสด ยอดปิดจริงอาจต่างจากนี้ ตรวจสอบยอดกับธนาคารก่อนโอน แล้วแก้ยอดได้ในรายการที่บันทึก',
              yes: 'ยืนยันปิดยอด',
              onYes: () => void closeInstallment(card, item),
            })
          }
          className="flex h-[52px] flex-col items-center justify-center rounded-[14px] border-[1.5px] border-violet-300 text-violet-800"
        >
          <span className="text-[15px] leading-tight font-semibold">ปิดยอดทั้งหมด</span>
          <span className="text-[11px]">โปะที่เหลือ {baht(item.remaining)} ในครั้งเดียว</span>
        </button>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <button onClick={() => openSheet({ kind: 'installmentForm', cardId: card.id, id: item.id })} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700">
          <Pencil size={15} /> แก้ไข
        </button>
        <button onClick={() => askDelete(item, 1)} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 text-sm font-semibold text-rose-700">
          <Trash2 size={15} /> ลบ
        </button>
      </div>
    </Sheet>
  )
}

export function InstallmentForm({ card, item }: { card: CardView; item?: InstallmentView }) {
  const [name, setName] = useState(item?.item_name ?? '')
  const [monthly, setMonthly] = useState(item ? String(item.monthly_amount) : '')
  const [paidText, setPaid] = useState(item ? String(item.paid) : '')
  const [totalText, setTotal] = useState(item ? String(item.total_months) : '')
  const [tried, setTried] = useState(false)
  // A new installment is usually one the bank already shows in the card's "used" amount.
  const [inBalance, setInBalance] = useState(true)
  const allLeft = usedHoldsFuture(card.bank_name)

  const amount = toNumber(monthly)
  const paid = Number(paidText || 0)
  const months = Number(totalText)
  const periodsOk = months >= 1 && paid <= months
  const valid = name.trim() !== '' && amount > 0 && periodsOk

  function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return setTried(true)
    const row = {
      card_id: card.id,
      item_name: name.trim(),
      monthly_amount: amount,
      total_months: months,
      total_amount: round2(amount * months),
      // Periods already recorded as payments are counted separately.
      paid_months: item ? item.paid_months + paid - item.paid : paid,
    }
    closeSheet()
    const left = round2((months - paid) * amount)
    // JJ-141: ttb's "used" amount holds only the period already billed (a plan with periods paid is on the bill).
    const inUsed = allLeft ? left : paid > 0 ? Math.min(amount, left) : 0
    void (item ? updateInstallment(item.id, row) : addInstallment(row, inBalance ? Math.min(inUsed, Math.max(0, card.normalSigned)) : 0))
  }

  return (
    <Sheet title={item ? 'แก้ไขรายการผ่อน' : 'เพิ่มรายการผ่อน'} subtitle={<OnCard label="บนบัตร" card={card} />}>
      <form noValidate onSubmit={save} className="flex flex-col gap-3.5">
        <Field label="ชื่อรายการ" placeholder="เช่น iPhone 16, ประกันรถ, โซฟา" value={name} onValue={setName} />
        <div className="grid grid-cols-3 gap-2.5">
          <MoneyField label="ยอดต่องวด" placeholder="0" value={monthly} onValue={setMonthly} />
          <Field label="จ่ายแล้ว (งวด)" inputMode="numeric" placeholder="0" value={paidText} onValue={(v) => setPaid(digitsOnly(v, 3))} />
          <Field label="ทั้งหมด (งวด)" inputMode="numeric" placeholder="10" value={totalText} onValue={(v) => setTotal(digitsOnly(v, 3))} />
        </div>
        <div className="flex flex-col gap-2 rounded-[14px] bg-violet-50 p-3 text-xs text-violet-800">
          <ProgressBar percent={periodsOk ? (paid / months) * 100 : 0} className="h-1.5 bg-violet-200 text-violet-600" />
          <div className="flex justify-between gap-2">
            <span>{periodsOk ? `จ่ายแล้ว ${paid} จาก ${months} งวด` : 'กรอกจำนวนงวดเพื่อดูความคืบหน้า'}</span>
            {periodsOk && amount > 0 && <span className="font-semibold">{paid === months ? 'ผ่อนครบแล้ว' : `เหลือ ${months - paid} งวด · ${baht(round2((months - paid) * amount))}`}</span>}
          </div>
        </div>
        {!item && (
          <div className="flex items-center gap-3 rounded-[14px] border border-slate-200 px-3 py-2.5">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-semibold">รวมอยู่ใน “ยอดที่ใช้ไป” ของบัตรแล้ว</span>
              <span className="text-xs leading-normal text-muted">
                {inBalance ? `แอปจะย้าย${allLeft ? 'ยอดผ่อนที่เหลือ' : 'งวดที่เข้าบิลแล้ว'}ออกจากยอดรูดปกติ ไม่นับซ้ำ` : 'ผ่อนใหม่ที่ยังไม่อยู่ในยอดบัตร แอปจะบวกเพิ่ม'}
              </span>
            </span>
            <Switch on={inBalance} label="รวมอยู่ในยอดที่ใช้ไปของบัตรแล้ว" onClick={() => setInBalance(!inBalance)} />
          </div>
        )}
        {tried && !valid && <ErrorNote>กรุณากรอกชื่อรายการ ยอดต่องวด และจำนวนงวด (งวดที่จ่ายแล้วต้องไม่เกินจำนวนงวดทั้งหมด)</ErrorNote>}
        <FormButtons saveLabel={item ? 'บันทึกการแก้ไข' : 'เพิ่มรายการผ่อน'} onDelete={item && (() => askDelete(item, 2))} />
      </form>
    </Sheet>
  )
}
