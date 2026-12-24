import { Check, Pencil, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { digitsOnly, ErrorNote, Field, FormButtons, ProgressBar, Segmented, Switch } from '../../components/ui/controls'
import { MoneyField } from '../../components/ui/MoneyField'
import { OnCard, Sheet } from '../../components/ui/Sheet'
import { balanceAfter, dayInMonth, firstPayment, installmentSchedule, interestTypeOf, onBillAt, round2, type CardView, type InstallmentView } from '../../lib/calculators'
import { baht, shortDate, toNumber } from '../../lib/format'
import { addInstallment, closeInstallment, deleteInstallment, deleteTransaction, payInstallmentMonth, updateInstallment } from '../../store/data'
import { closeSheet, openSheet } from '../../store/ui'
import type { InterestType, NewInstallment } from '../../types/database'
import { FlatRate, ReducingRates, ScheduleTable } from './InstallmentInterest'
import { INTEREST_TYPES, interestLabel, tierRate, tiersOk, tiersToSave, type TierDraft } from './installmentRates'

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
            ['ต่องวด', baht(item.closed ? item.monthly_amount : item.due)],
            ['จ่ายแล้ว', `${item.paid}/${item.total_months} งวด`],
            ['เหลือ', `${item.left} งวด`],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col">
              <span className="text-[11px] text-violet-800">{label}</span>
              <span className="text-sm font-bold">{value}</span>
            </div>
          ))}
        </div>
        <span className="text-xs text-violet-800">{interestLabel(item)}</span>
      </div>

      {notBilled && (
        <p className="text-center text-xs text-muted">งวดแรกจะอยู่ในบิลวันที่ {shortDate(firstBill)}</p>
      )}
      {!done && !notBilled && (
        <div className="flex flex-col gap-1.5">
          <button onClick={() => void payInstallmentMonth(card, item)} className="flex h-[52px] items-center justify-center gap-2 rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white">
            <Check size={16} strokeWidth={2.6} /> ผ่อนเดือนนี้แล้ว (งวดที่ {item.paid + 1})
          </button>
          <p className="text-center text-xs text-muted">จะบันทึกการจ่าย {baht(item.due)} จากโอน/เงินสดให้อัตโนมัติ</p>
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

      <ScheduleTable inst={item} paid={item.paid} />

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

const initialTiers = (item?: InstallmentView): TierDraft[] =>
  item && interestTypeOf(item) === 'reducing' && item.interest_rates?.length
    ? [...item.interest_rates].sort((a, b) => a.from - b.from).map((t, i) => ({ from: String(i === 0 ? 1 : t.from), rate: String(t.rate) }))
    : [{ from: '1', rate: '' }]

export function InstallmentForm({ card, item }: { card: CardView; item?: InstallmentView }) {
  const [name, setName] = useState(item?.item_name ?? '')
  const [type, setTypeRaw] = useState<InterestType>(item ? interestTypeOf(item) : 'zero')
  const [principalText, setPrincipal] = useState(item && interestTypeOf(item) !== 'manual' ? String(item.total_amount) : '')
  const [monthly, setMonthly] = useState(item && interestTypeOf(item) === 'manual' ? String(item.monthly_amount) : '')
  const [flatRate, setFlatRate] = useState(item && interestTypeOf(item) === 'flat' && item.interest_rates?.[0] ? String(item.interest_rates[0].rate) : '')
  const [tiers, setTiers] = useState<TierDraft[]>(() => initialTiers(item))
  const [paidText, setPaid] = useState(item ? String(item.paid) : '')
  const [totalText, setTotal] = useState(item ? String(item.total_months) : '')
  const [tried, setTried] = useState(false)
  // A new installment is usually one the bank already shows in the card's "used" amount.
  const [inBalance, setInBalance] = useState(true)

  // A new type starts from its own default rate: % per month and % per year never carry over.
  function setType(next: InterestType) {
    if (next === type) return
    setTypeRaw(next)
    setFlatRate('')
    setTiers([{ from: '1', rate: '' }])
  }

  const principal = toNumber(principalText)
  const paid = Number(paidText || 0)
  const months = Number(totalText)
  const periodsOk = months >= 1 && paid <= months
  const rates = type === 'flat' ? [tierRate(flatRate, 'flat')] : type === 'reducing' ? tiers.map((t) => tierRate(t.rate, 'reducing')) : []
  // Each range must start after the one before and within the plan's months (JJ-01).
  const ratesOk = rates.every((r) => Number.isFinite(r) && r >= 0 && r <= 100) && (type !== 'reducing' || tiersOk(tiers, months))
  const amountOk = type === 'manual' ? toNumber(monthly) > 0 : principal > 0
  const valid = name.trim() !== '' && amountOk && periodsOk && ratesOk
  const interest_rates = type === 'flat' ? [{ from: 1, rate: rates[0] }] : type === 'reducing' ? tiersToSave(tiers) : null
  const perPeriod = valid ? firstPayment(type, principal, months, interest_rates, toNumber(monthly)) : 0
  const plan: Omit<NewInstallment, 'id' | 'user_id'> | null = valid
    ? {
        card_id: card.id,
        item_name: name.trim(),
        interest_type: type,
        interest_rates,
        monthly_amount: perPeriod,
        total_months: months,
        total_amount: type === 'manual' ? round2(perPeriod * months) : principal,
        // Periods already recorded as payments are counted separately.
        paid_months: item ? item.paid_months + paid - item.paid : paid,
      }
    : null
  const schedule = plan ? installmentSchedule(plan) : []
  const left = plan ? balanceAfter(plan, paid) : 0
  const totalInterest = round2(schedule.reduce((n, r) => n + r.interest, 0))

  function save(e: FormEvent) {
    e.preventDefault()
    if (!plan) return setTried(true)
    closeSheet()
    void (item ? updateInstallment(item.id, plan) : addInstallment(plan, inBalance ? Math.min(left, Math.max(0, card.normalSigned)) : 0))
  }

  return (
    <Sheet title={item ? 'แก้ไขรายการผ่อน' : 'เพิ่มรายการผ่อน'} subtitle={<OnCard label="บนบัตร" card={card} />}>
      <form noValidate onSubmit={save} className="flex flex-col gap-3.5">
        <Field label="ชื่อรายการ" placeholder="เช่น iPhone 16, ประกันรถ, โซฟา" value={name} onValue={setName} />
        <Segmented label="รูปแบบการผ่อน" options={INTEREST_TYPES} value={type} onValue={setType} />
        <div className="grid grid-cols-3 gap-2.5">
          {type === 'manual' ? (
            <MoneyField label="ยอดต่องวด" placeholder="0" value={monthly} onValue={setMonthly} />
          ) : (
            <MoneyField label="ยอดต้น" placeholder="0" value={principalText} onValue={setPrincipal} />
          )}
          <Field label="จ่ายแล้ว (งวด)" inputMode="numeric" placeholder="0" value={paidText} onValue={(v) => setPaid(digitsOnly(v, 3))} />
          <Field label="ทั้งหมด (งวด)" inputMode="numeric" placeholder="10" value={totalText} onValue={(v) => setTotal(digitsOnly(v, 3))} />
        </div>
        {type === 'flat' && <FlatRate rate={flatRate} onRate={setFlatRate} />}
        {type === 'reducing' && <ReducingRates tiers={tiers} months={months} onTiers={setTiers} />}
        <div className="flex flex-col gap-2 rounded-[14px] bg-violet-50 p-3 text-xs text-violet-800">
          {plan && (
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span>{type === 'reducing' && schedule.some((r) => r.payment !== schedule[0].payment) ? 'งวดแรก' : 'งวดละ'}</span>
              <span className="font-bold">
                {baht(perPeriod)}
                {totalInterest > 0 && <span className="ml-1 text-xs font-normal">· ดอกรวม {baht(totalInterest)}</span>}
              </span>
            </div>
          )}
          <ProgressBar percent={periodsOk ? (paid / months) * 100 : 0} className="h-1.5 bg-violet-200 text-violet-600" />
          <div className="flex justify-between gap-2">
            <span>{periodsOk ? `จ่ายแล้ว ${paid} จาก ${months} งวด` : 'กรอกจำนวนงวดเพื่อดูความคืบหน้า'}</span>
            {plan && <span className="font-semibold">{paid === months ? 'ผ่อนครบแล้ว' : `เหลือ ${months - paid} งวด · ${baht(left)}`}</span>}
          </div>
        </div>
        {!item && (
          <div className="flex items-center gap-3 rounded-[14px] border border-slate-200 px-3 py-2.5">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-semibold">รวมอยู่ใน “ยอดที่ใช้ไป” ของบัตรแล้ว</span>
              <span className="text-xs leading-normal text-muted">
                {inBalance ? 'แอปจะย้ายยอดผ่อนที่เหลือออกจากยอดรูดปกติ ไม่นับซ้ำ' : 'ผ่อนใหม่ที่ยังไม่อยู่ในยอดบัตร แอปจะบวกเพิ่ม'}
              </span>
            </span>
            <Switch on={inBalance} label="รวมอยู่ในยอดที่ใช้ไปของบัตรแล้ว" onClick={() => setInBalance(!inBalance)} />
          </div>
        )}
        {tried && !valid && <ErrorNote>กรุณากรอกชื่อรายการ {type === 'manual' ? 'ยอดต่องวด' : 'ยอดต้น'} และจำนวนงวด (งวดที่จ่ายแล้วต้องไม่เกินจำนวนงวดทั้งหมด อัตราดอกเบี้ย 0–100% และแต่ละช่วงอัตราต้องเริ่มหลังช่วงก่อนหน้า ไม่เกินจำนวนงวด)</ErrorNote>}
        <FormButtons saveLabel={item ? 'บันทึกการแก้ไข' : 'เพิ่มรายการผ่อน'} onDelete={item && (() => askDelete(item, 2))} />
      </form>
    </Sheet>
  )
}
