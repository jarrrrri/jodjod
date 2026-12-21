import { ChevronRight, FileText, Receipt } from 'lucide-react'
import { Sheet } from '../../components/ui/Sheet'
import { closeSheet, replaceSheet } from '../../store/ui'
import { readSlipFile } from '../qr-slip-scanner/readSlipFile'

/** What the "+" in the chat can read: a card statement, or a slip picture. */
export function AttachSheet() {
  return (
    <Sheet title="แนบไฟล์" subtitle="ให้ระบบอ่านยอดและบันทึกให้อัตโนมัติ">
      <button onClick={() => replaceSheet({ kind: 'statement' })} className="flex w-full items-center gap-3 rounded-[18px] border-[1.5px] border-indigo-200 bg-white p-3.5 text-left">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700">
          <FileText size={22} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[15px] font-bold">นำเข้า Statement บัตรเครดิต</span>
          <span className="text-xs text-muted">อัปโหลด PDF ระบบอ่านทุกรายการในรอบบิลให้</span>
        </span>
        <ChevronRight size={16} strokeWidth={2.4} className="shrink-0 text-indigo-500" />
      </button>
      <span className="text-xs font-semibold text-muted">หรือแนบรูปจากเครื่อง</span>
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
          <span className="text-[11px] text-muted">เลือกจากแกลเลอรี · อ่านยอด วันที่ และเวลาให้</span>
        </span>
      </label>
    </Sheet>
  )
}
