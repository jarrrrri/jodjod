import { CircleAlert, Link2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { ErrorNote, Switch } from '../../components/ui/controls'
import { MoneyField } from '../../components/ui/MoneyField'
import { OnCard, Sheet } from '../../components/ui/Sheet'
import { bankFormStart, bankUpdate, type BankForm } from '../../lib/bankUpdate'
import { limitPools, poolKey, round2, type CardView } from '../../lib/calculators'
import { baht, shortDate } from '../../lib/format'
import { saveBankUpdate, useCycleViews } from '../../store/data'
import { closeSheet, showToast } from '../../store/ui'

/**
 * JJ-152: "อัปเดตยอดจากแอปธนาคาร", the one place to type what the bank app shows: the limit (the
 * pool's, JJ-150), this card's own used, the latest bill and its minimum. `isNew`: opened right
 * after the card was added.
 */
export function BankUpdateSheet({ card, isNew = false }: { card: CardView; isNew?: boolean }) {
  const cycles = useCycleViews()
  const cycle = cycles.find((v) => v.card.id === card.id)
  const pool = limitPools(cycles.map((v) => v.card)).get(poolKey(card))
  const [start] = useState(() => (cycle ? bankFormStart(card, cycle, pool) : null))
  const [f, setF] = useState<BankForm | null>(start)
  const [tried, setTried] = useState(false)
  if (!cycle || !start || !f) return null
  const set = (patch: Partial<BankForm>) => setF({ ...f, ...patch })

  const u = bankUpdate(card, cycle, start, f)
  // Untouched, the field follows the switch: the app's own figure in the bank's way of counting.
  const appUsed = (holdsFuture: boolean) => String(round2(Math.max(0, card.usedNormal) + (holdsFuture ? card.instRemain : 0)))
  const toggleHoldsFuture = () => {
    const holdsFuture = !f.holdsFuture
    set(f.used === appUsed(f.holdsFuture) ? { holdsFuture, used: appUsed(holdsFuture) } : { holdsFuture })
  }
  const others = (pool?.cards ?? []).filter((c) => c.id !== card.id)
  const shared = others.length > 0
  const names = others.map((c) => c.card_name).join(', ')
  const othersUsed = round2(cycles.filter((v) => others.some((c) => c.id === v.card.id)).reduce((n, v) => n + v.limitUsed, 0))
  const limit = u.limit ?? pool?.limit ?? card.credit_limit
  const free = round2(limit - u.ownUsed - othersUsed)

  function save(e: FormEvent) {
    e.preventDefault()
    if (u.error) return setTried(true)
    closeSheet()
    void saveBankUpdate(card.id, u, isNew).then((ok) => ok && showToast('บันทึกยอดแล้ว'))
  }

  return (
    <Sheet title="อัปเดตยอดจากแอปธนาคาร" subtitle={<OnCard label="" card={card} />}>
      <form noValidate onSubmit={save} className="flex flex-col gap-3.5">
        {isNew && <p className="rounded-xl bg-emerald-50 px-3 py-2.5 text-[13px] font-semibold text-emerald-800">บันทึกบัตรแล้ว · กรอกยอดตอนนี้จากแอปธนาคาร</p>}

        <div className="flex flex-col gap-1.5">
          <MoneyField label={shared ? `วงเงินร่วม (${others.length + 1} ใบ)` : 'วงเงิน'} placeholder="เช่น 50,000" value={f.limit} onValue={(limit) => set({ limit })} />
          {shared && (
            <span className="flex items-start gap-1.5 text-xs leading-relaxed text-muted">
              <Link2 size={13} className="mt-0.5 shrink-0" /> ใช้ร่วมกับ {names} · แก้ตรงนี้ วงเงินของ {names} เปลี่ยนด้วย
            </span>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <MoneyField label="ใช้ไป (Credit used)" placeholder="0" value={f.used} onValue={(used) => set({ used })} />
          {shared && <span className="text-xs leading-relaxed text-muted">กรอก "ใช้ไป" เฉพาะของใบนี้ ไม่ใช่ยอดรวมทั้งกลุ่ม</span>}
        </div>
        {card.instRemain > 0 && (
          <div className="flex items-center gap-3 rounded-[14px] border border-slate-200 px-3 py-2.5">
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-semibold">ยอดใช้ไปนี้รวมงวดผ่อนที่ยังไม่ถึงกำหนด</span>
              <span className="text-xs leading-normal text-muted">ธนาคารส่วนใหญ่รวม · ttb ไม่รวม</span>
            </span>
            <Switch on={f.holdsFuture} label="ยอดใช้ไปนี้รวมงวดผ่อนที่ยังไม่ถึงกำหนด" onClick={toggleHoldsFuture} />
          </div>
        )}

        {u.conflict && (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-amber-900">
            <CircleAlert size={16} className="mt-0.5 shrink-0" />
            <span className="flex flex-col gap-0.5">
              <b className="text-[13px] font-bold">ยอดไม่ตรง ลองเช็กกับแอปธนาคาร</b>
              <span className="text-xs leading-relaxed">
                ยอดใช้ไป {baht(u.ownUsed)} น้อยกว่าบิลที่ยังไม่จ่าย + ผ่อน ({baht(round2(u.unpaid + card.instRemain))}) อาจพิมพ์ผิด หรือรายการผ่อนในแอปยังไม่ครบ บันทึกต่อได้
              </span>
            </span>
          </div>
        )}

        <div className="flex flex-col gap-3 border-t border-slate-100 pt-3.5">
          <h3 className="text-sm font-bold">บิลล่าสุด · บิลวันที่ {shortDate(cycle.statementDate)}</h3>
          <div className="flex flex-col gap-1.5">
            <MoneyField label="ยอดบิลเต็มจำนวน" placeholder="0" value={f.bill} onValue={(bill) => set({ bill })} />
            <span className="text-xs text-muted">ก่อนหักที่จ่ายไปแล้ว</span>
          </div>
          <MoneyField label="ขั้นต่ำ (ไม่บังคับ)" placeholder="ให้แอปประมาณ" value={f.minimum} onValue={(minimum) => set({ minimum })} />
        </div>

        <div role="list" aria-label="แอปจะแยกยอดใช้ไปเป็น" className="flex flex-col gap-1.5 rounded-[14px] bg-slate-50 px-3 py-2.5 text-[13px]">
          <span className="text-xs font-semibold text-slate-600">แอปจะแยกยอดใช้ไปเป็น</span>
          <Line label="บิลที่ยังไม่จ่าย" amount={u.unpaid} />
          <Line label="ผ่อน (ธนาคารกันวงเงิน)" amount={card.instRemain} />
          <Line label="ยอดรูดหลังตัดรอบ" amount={Math.max(0, u.spending)} />
        </div>

        {shared && (
          <div className="flex flex-col gap-1 rounded-[14px] border border-indigo-100 bg-indigo-50 px-3 py-2.5 text-indigo-900">
            <b className="text-[13px] font-bold">{free < 0 ? `เกินวงเงินร่วม ${baht(-free)} · ทุกใบในกลุ่มเห็นเลขเดียวกัน` : `วงเงินคงเหลือรวม ${baht(free)} · ทุกใบในกลุ่มเห็นเลขเดียวกัน`}</b>
            <span className="text-xs">
              {baht(limit)} − (ใบนี้ {baht(u.ownUsed)} + {names} {baht(othersUsed)})
            </span>
          </div>
        )}

        {tried && u.error && <ErrorNote>{u.error}</ErrorNote>}
        <button className="h-[50px] rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white">บันทึกยอด</button>
        {isNew && (
          <button type="button" onClick={() => closeSheet()} className="-mt-1 min-h-11 text-[13px] font-semibold text-slate-600">
            ข้ามไปก่อน กรอกทีหลังได้
          </button>
        )}
      </form>
    </Sheet>
  )
}

function Line({ label, amount }: { label: string; amount: number }) {
  return (
    <div role="listitem" className="flex items-center gap-2">
      <span className="flex-1 text-slate-700">{label}</span>
      <span className="font-bold">{baht(amount)}</span>
    </div>
  )
}
