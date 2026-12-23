import { Sheet } from '../../components/ui/Sheet'
import { baht } from '../../lib/format'
import { useLeftToSpend } from './billActions'
import { leftLabel } from './billAsk'

/** How "เหลือใช้ได้" is worked out: wallets less what is still to pay this month. */
export function LeftToSpendSheet() {
  const left = useLeftToSpend()
  const value = leftLabel(left.value)
  return (
    <Sheet title={`เหลือใช้ได้ ${value}`}>
      <div className="flex flex-col gap-2 rounded-2xl bg-slate-50 px-4 py-3.5 text-sm">
        <span className="text-xs font-semibold text-muted">เหลือใช้ได้ คิดยังไง</span>
        <Line label="เงินในกระเป๋าทั้งหมด" amount={baht(left.walletsTotal)} />
        {left.cards > 0 && <Line label="− บิลบัตรที่ยังไม่จ่าย" amount={`−${baht(left.cards)}`} />}
        {left.recurring > 0 && <Line label="− สินเชื่อและจ่ายประจำที่ยังไม่จ่ายเดือนนี้" amount={`−${baht(left.recurring)}`} />}
        <div className="flex items-baseline justify-between gap-3 border-t border-dashed border-slate-300 pt-2 font-bold">
          <span>เหลือใช้ได้</span>
          <span className="text-base">{value}</span>
        </div>
      </div>
      <p className="text-xs leading-relaxed text-muted">ไม่หักยอดรูดรอบนี้ เพราะยังไม่ถึงกำหนดจ่าย · ทรัพย์สินสุทธิอยู่ที่หน้าบัญชีของฉัน</p>
    </Sheet>
  )
}

function Line({ label, amount }: { label: string; amount: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-slate-700">
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 font-semibold">{amount}</span>
    </div>
  )
}
