import { ChevronRight, CreditCard, Landmark } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { digitsOnly, ErrorNote, Field, FormButtons, moneyOnly } from '../../components/ui/controls'
import { MoneyField } from '../../components/ui/MoneyField'
import { Sheet } from '../../components/ui/Sheet'
import { LOAN_TYPES } from '../../lib/loans'
import { monthShort, toNumber } from '../../lib/format'
import { addLoan, deleteLoan, updateLoan, useLoanViews } from '../../store/data'
import { closeSheet, openSheet, replaceSheet } from '../../store/ui'
import type { LoanType } from '../../types/database'

/** "เพิ่ม" on the cards list: a credit card or a loan. */
export function AddDebtSheet() {
  const choices = [
    { icon: <CreditCard size={20} />, title: 'บัตรเครดิต', sub: 'มีรอบบิล ยอดรูด ผ่อน 0% และรายจ่ายประจำ', colors: 'bg-indigo-100 text-indigo-700', sheet: { kind: 'cardForm' } as const },
    { icon: <Landmark size={20} />, title: 'สินเชื่อ', sub: 'ผ่อนบ้าน ผ่อนรถ สินเชื่อส่วนบุคคล จ่ายค่างวดเท่ากันทุกเดือน', colors: 'bg-orange-100 text-orange-700', sheet: { kind: 'loanForm' } as const },
  ]
  return (
    <Sheet title="เพิ่มอะไรดี?">
      <div className="flex flex-col gap-2.5">
        {choices.map((c) => (
          <button
            key={c.title}
            onClick={() => replaceSheet(c.sheet)}
            className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left"
          >
            <span className={`grid size-11 shrink-0 place-items-center rounded-xl ${c.colors}`}>{c.icon}</span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[15px] font-bold">{c.title}</span>
              <span className="text-xs leading-relaxed text-muted">{c.sub}</span>
            </span>
            <ChevronRight size={18} className="shrink-0 text-slate-400" />
          </button>
        ))}
      </div>
    </Sheet>
  )
}

const PLACEHOLDER: Record<LoanType, { name: string; lender: string; rate: string; total: string }> = {
  home: { name: 'เช่น ผ่อนคอนโด', lender: 'เช่น ธอส., KBank', rate: 'เช่น 3.5', total: 'เช่น 360' },
  car: { name: 'เช่น ผ่อนรถ City', lender: 'เช่น KKP, TISCO', rate: 'เช่น 2.79 (คงที่)', total: 'เช่น 60' },
  personal: { name: 'เช่น สินเชื่อเงินสด', lender: 'เช่น KTC, UOB', rate: 'เช่น 25', total: 'เช่น 36' },
  other: { name: 'เช่น ยืมเงินผ่อนคืน', lender: 'เช่น ธนาคาร หรือชื่อคน', rate: 'เช่น 5', total: 'เช่น 12' },
}

const optionalNumber = (text: string) => (text.trim() ? toNumber(text) : null)

/** Adds a loan, or edits the one with `id`. */
export function LoanForm({ id }: { id?: string }) {
  const loan = useLoanViews().find((l) => l.id === id)
  const [f, setF] = useState({
    type: loan?.type ?? ('home' as LoanType),
    name: loan?.name ?? '',
    lender: loan?.lender ?? '',
    balance: loan ? String(loan.balance) : '',
    monthly: loan ? String(loan.monthly_amount) : '',
    day: loan ? String(loan.due_day) : '',
    rate: loan?.interest_rate != null ? String(loan.interest_rate) : '',
    total: loan?.total_months ? String(loan.total_months) : '',
    paid: loan ? String(loan.paid) : '',
  })
  const [tried, setTried] = useState(false)
  const set = (patch: Partial<typeof f>) => setF((old) => ({ ...old, ...patch }))
  const ph = PLACEHOLDER[f.type]

  const balance = toNumber(f.balance)
  const monthly = toNumber(f.monthly)
  const day = Number(f.day)
  const rate = optionalNumber(f.rate)
  const total = f.total ? Number(f.total) : null
  const paid = f.paid ? Number(f.paid) : 0
  const valid = f.name.trim() !== '' && balance > 0 && monthly > 0 && day >= 1 && day <= 31 && (rate === null || rate < 100) && (total === null || paid <= total)
  const left = total ? Math.max(0, total - paid) : monthly > 0 ? Math.ceil(balance / monthly) : 0
  const now = new Date()
  // Paid this month: the periods left start next month, as in the list.
  const preview = left > 0 && monthly > 0 ? `เหลืออีก ${left} งวด · ผ่อนครบประมาณ ${monthShort(new Date(now.getFullYear(), now.getMonth() + left - (loan?.paidTx ? 0 : 1), 1))}` : 'ใส่ยอดและค่างวด เพื่อดูว่าจะผ่อนครบเมื่อไหร่'

  function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return setTried(true)
    const input = { type: f.type, name: f.name, lender: f.lender, balance, monthly, day, rate, total, paid }
    closeSheet()
    void (loan ? updateLoan(loan.id, input) : addLoan(input))
  }

  const remove =
    loan &&
    (() =>
      openSheet({
        kind: 'confirm',
        title: `ลบ “${loan.name}”?`,
        body: 'ลบสินเชื่อนี้ออกจากแอป ค่างวดที่บันทึกไปแล้วยังอยู่ในประวัติรายจ่าย',
        yes: 'ลบเลย',
        closes: 1,
        onYes: () => void deleteLoan(loan.id),
      }))

  return (
    <Sheet title={loan ? 'แก้ไขสินเชื่อ' : 'เพิ่มสินเชื่อ'} subtitle="ค่างวดเท่ากันทุกเดือน ไม่มีรอบบิลแบบบัตร">
      <form noValidate onSubmit={save} className="flex flex-col gap-3.5">
        <div className="flex flex-col gap-2">
          <span id="loan-type" className="text-[13px] font-semibold text-slate-700">
            ประเภทสินเชื่อ
          </span>
          <div role="radiogroup" aria-labelledby="loan-type" className="flex flex-wrap gap-2">
            {LOAN_TYPES.map((t) => {
              const on = f.type === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => set({ type: t.id })}
                  style={on ? { background: t.bg, color: t.fg, borderColor: t.fg } : undefined}
                  className="h-[38px] rounded-full border border-slate-200 bg-white px-3.5 text-[13px] font-semibold text-slate-700"
                >
                  {t.label}
                </button>
              )
            })}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="ชื่อเรียก" maxLength={30} placeholder={ph.name} value={f.name} onValue={(name) => set({ name })} />
          <Field label="ผู้ให้กู้ (ไม่บังคับ)" maxLength={30} placeholder={ph.lender} value={f.lender} onValue={(lender) => set({ lender })} />
          <MoneyField label={f.type === 'car' ? 'ยอดคงเหลือ (บาท)' : 'เงินต้นคงเหลือ (บาท)'} placeholder="0" value={f.balance} onValue={(balance) => set({ balance })} />
          <MoneyField label="ค่างวด / เดือน" placeholder="0" value={f.monthly} onValue={(monthly) => set({ monthly })} />
          <Field label="ตัดงวดทุกวันที่" inputMode="numeric" placeholder="1–31" value={f.day} onValue={(v) => set({ day: digitsOnly(v, 2) })} />
          <Field label="ดอกเบี้ย %/ปี (ถ้ารู้)" inputMode="decimal" placeholder={ph.rate} value={f.rate} onValue={(v) => set({ rate: moneyOnly(v).replace(/,/g, '').slice(0, 5) })} />
          <Field label="จำนวนงวดทั้งหมด" inputMode="numeric" placeholder={ph.total} value={f.total} onValue={(v) => set({ total: digitsOnly(v, 3) })} />
          <Field label="จ่ายไปแล้วกี่งวด" inputMode="numeric" placeholder="0" value={f.paid} onValue={(v) => set({ paid: digitsOnly(v, 3) })} />
        </div>
        <div className="flex flex-col gap-1 rounded-xl bg-orange-50 px-3 py-2.5 text-xs leading-relaxed text-orange-900">
          <span className="font-semibold">{preview}</span>
          <span>
            กด “จ่ายงวดนี้แล้ว” ค่างวดจะนับเป็นการจ่ายหนี้ในช่อง “จ่ายหนี้ + เก็บ” ของสรุปรายเดือน
            {f.type === 'car' ? ' · ผ่อนรถส่วนใหญ่คิดดอกเบี้ยคงที่ ใส่ยอดคงเหลือที่รวมดอกเบี้ยแล้ว ค่างวดจะหักจากยอดนี้ทั้งก้อน' : rate ? ' · ค่างวดจะหักดอกเบี้ยก่อน ที่เหลือลดเงินต้น' : ''}
          </span>
        </div>
        {tried && !valid && <ErrorNote>กรอกชื่อ เงินต้นคงเหลือ ค่างวด และวันที่ตัดงวด (1–31) ให้ครบ{total !== null && paid > total ? ' · งวดที่จ่ายแล้วต้องไม่เกินจำนวนงวดทั้งหมด' : ''}</ErrorNote>}
        <FormButtons saveLabel={loan ? 'บันทึก' : 'เพิ่มสินเชื่อ'} onDelete={remove} />
      </form>
    </Sheet>
  )
}

