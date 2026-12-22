import { ChevronRight, FileText, Receipt, ScrollText } from 'lucide-react'
import { Sheet } from '../../components/ui/Sheet'
import { closeSheet, replaceSheet } from '../../store/ui'
import { readSlipFile } from '../qr-slip-scanner/readSlipFile'

/** What the "+" in the chat can read: a slip picture first (used most often), then a card statement. Receipts are announced but not readable yet. */
export function AttachSheet() {
  return (
    <Sheet title="แนบไฟล์" subtitle="ให้ระบบอ่านยอดและบันทึกให้อัตโนมัติ">
      <span className="text-xs font-semibold text-muted">แนบรูปจากเครื่อง</span>
      <div className="grid grid-cols-2 gap-2.5">
        <label className="relative flex min-w-0 cursor-pointer items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 has-focus-visible:ring-2 has-focus-visible:ring-indigo-500">
          <input
            type="file"
            accept="image/*"
            aria-label="แนบสลิปจากธนาคาร เลือกรูปจากแกลเลอรี"
            className="absolute size-px opacity-0"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (!file) return
              closeSheet()
              void readSlipFile(file)
            }}
          />
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-emerald-50 text-emerald-700">
            <Receipt size={19} />
          </span>
          <span className="flex min-w-0 flex-col gap-px">
            <span className="text-[13px] font-bold">สลิปจากธนาคาร</span>
            <span className="text-[11px] text-muted">อ่านยอด วันที่ เวลาให้</span>
          </span>
        </label>
        <ReceiptComingSoon />
      </div>
      <span className="text-xs font-semibold text-muted">หรือนำเข้าทั้งรอบบิล</span>
      <button onClick={() => replaceSheet({ kind: 'statement' })} className="flex w-full items-center gap-2.5 rounded-2xl border border-indigo-200 bg-white p-3 text-left">
        <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-indigo-50 text-indigo-700">
          <FileText size={19} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-[13px] font-bold">นำเข้า Statement บัตรเครดิต</span>
          <span className="text-[11px] text-muted">อัปโหลด PDF ระบบอ่านทุกรายการให้ ไม่ต้องพิมพ์ทีละรายการ</span>
        </span>
        <ChevronRight size={16} strokeWidth={2.4} className="shrink-0 text-indigo-500" />
      </button>
    </Sheet>
  )
}

/** Placeholder tile for receipt reading (JJ-04): visible so people know it is planned, but holds no file input.
 * The group's aria-label is what screen readers announce; the visible text is aria-hidden so it is not read twice. */
function ReceiptComingSoon() {
  return (
    <div
      role="group"
      aria-disabled="true"
      aria-label="ใบเสร็จ ยังใช้งานไม่ได้ เร็วๆ นี้"
      className="relative flex min-w-0 cursor-not-allowed items-center gap-2.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-3 text-slate-400 select-none"
    >
      <span aria-hidden="true" className="absolute -top-2 right-2 rounded-full bg-slate-200 px-1.5 py-px text-[10px] font-bold text-slate-500">เร็วๆ นี้</span>
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-slate-100">
        <ScrollText size={19} />
      </span>
      <span aria-hidden="true" className="flex min-w-0 flex-col gap-px">
        <span className="text-[13px] font-bold">ใบเสร็จ</span>
        <span className="text-[11px]">ยังใช้งานไม่ได้</span>
      </span>
    </div>
  )
}
