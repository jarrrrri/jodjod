import { ChevronRight, FileText, Landmark, Receipt, ScrollText, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ErrorNote } from '../../components/ui/controls'
import { Sheet } from '../../components/ui/Sheet'
import { categoryStyle } from '../../lib/categories'
import { baht, shortDate } from '../../lib/format'
import { useData } from '../../store/data'
import { closeSheet, replaceSheet, showToast, useUi } from '../../store/ui'
import { saveChatMessage } from '../chat-logger/payFrom'
import type { Slip } from '../qr-slip-scanner/readSlip'
import { readSlipFile } from '../qr-slip-scanner/readSlipFile'
import { SlipResult } from '../qr-slip-scanner/SlipResult'
import { slipCategory, slipMessage, slipPayMethod, slipTitle } from '../qr-slip-scanner/slipCaption'
import { ATTACH_FEATURES } from './attachFeatures'

/**
 * What the "+" in the chat can read: a slip picture first (used most often), then a card or bank account statement.
 * A clean slip is shown below and saved into the chat from here. Entries without a reader yet show as "เร็วๆ นี้" (`ATTACH_FEATURES`).
 */
export function AttachSheet() {
  const progress = useUi((s) => s.slipProgress)
  const reading = progress !== null
  const [slip, setSlip] = useState<Slip | null>(null)
  const [failed, setFailed] = useState(false)
  const [caption, setCaption] = useState('')

  async function pick(file: File) {
    setFailed(false)
    const read = await readSlipFile(file)
    if (read.kind === 'clean') setSlip(read.slip)
    else if (read.kind === 'error') setFailed(true)
  }

  return (
    <Sheet title="แนบไฟล์" subtitle="ให้ระบบอ่านยอดและบันทึกให้อัตโนมัติ">
      <span className="text-xs font-semibold text-muted">แนบรูปจากเครื่อง</span>
      <div className="grid grid-cols-2 gap-2.5">
        <label
          className={`relative flex min-w-0 items-center gap-2.5 rounded-2xl border border-slate-200 bg-white p-3 has-focus-visible:ring-2 has-focus-visible:ring-indigo-500 ${reading ? 'cursor-wait opacity-60' : 'cursor-pointer'}`}
        >
          <input
            type="file"
            accept="image/*"
            aria-label="แนบสลิปจากธนาคาร เลือกรูปจากแกลเลอรี"
            disabled={reading}
            className="absolute size-px opacity-0"
            onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void pick(file)
            }}
          />
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-emerald-50 text-emerald-700">
            <Receipt size={19} />
          </span>
          <span className="flex min-w-0 flex-col gap-px">
            <span className="text-[13px] font-bold">สลิปจากธนาคาร</span>
            <span className="text-[11px] text-muted">เลือกจากแกลเลอรี</span>
          </span>
        </label>
        {!ATTACH_FEATURES.receipt && <ComingSoonTile icon={ScrollText} title="ใบเสร็จ" />}
      </div>
      <span className="text-xs font-semibold text-muted">หรือนำเข้าทั้งเดือนจาก Statement</span>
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
      {ATTACH_FEATURES.bankStatement ? (
        <button onClick={() => replaceSheet({ kind: 'bankStatement' })} className="flex w-full items-center gap-2.5 rounded-2xl border border-indigo-200 bg-white p-3 text-left">
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-indigo-50 text-indigo-700">
            <Landmark size={19} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-px">
            <span className="text-[13px] font-bold">นำเข้า Statement บัญชีธนาคาร</span>
            <span className="text-[11px] text-muted">ดึงรายการเงินเข้า–ออกทั้งเดือนอัตโนมัติ</span>
          </span>
          <ChevronRight size={16} strokeWidth={2.4} className="shrink-0 text-indigo-500" />
        </button>
      ) : (
        <ComingSoonTile icon={Landmark} title="นำเข้า Statement บัญชีธนาคาร" />
      )}
      {reading ? (
        <span role="status" className="text-xs font-semibold text-slate-600">
          กำลังอ่านสลิป{progress > 0 && ` ${progress}%`}
        </span>
      ) : failed ? (
        <ErrorNote>เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น</ErrorNote>
      ) : (
        slip && <SlipSave slip={slip} caption={caption} onCaption={setCaption} />
      )}
    </Sheet>
  )
}

/** A clean slip (amount and date read) ready to save into the chat with the caption typed. */
function SlipSave({ slip, caption, onCaption }: { slip: Slip; caption: string; onCaption: (caption: string) => void }) {
  const custom = useData((s) => s.categories)
  const cards = useData((s) => s.cards)
  const accounts = useData((s) => s.accounts)
  const payWith = useUi((s) => s.payWith)
  const chatWalletId = useUi((s) => s.chatWalletId)
  const ref = useRef<HTMLDivElement>(null)
  // The sheet closes on the next popstate; a second tap before then must not save the slip twice.
  const saving = useRef(false)
  useEffect(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), [slip])

  const amount = slip.amount!
  const date = slip.date!
  const title = slipTitle(caption, slip.payee)
  const category = slipCategory(title, custom)
  const pay = slipPayMethod(slip, cards, payWith, chatWalletId, accounts)

  function save() {
    if (saving.current) return
    saving.current = true
    closeSheet()
    void saveChatMessage(slipMessage(caption), [{ title, amount, ...category }], pay.to, date, { slip: { ref: slip.ref } }).then(({ saved, check }) => {
      // An older slip lands further up the chat, out of view.
      if (saved) showToast(check.status === 'ok' ? `บันทึก ${baht(amount)} ลงวันที่ ${shortDate(date)} แล้ว` : check.message)
    })
  }

  return (
    <div ref={ref}>
      <SlipResult amount={amount} date={date} payee={slip.payee} caption={caption} onCaption={onCaption} category={categoryStyle(category, custom)} pay={pay} onSave={save} />
    </div>
  )
}

/**
 * An entry without a reader yet: visible so people know it is planned, but holds no file input, handler or tab stop.
 * The group's aria-label is what screen readers announce; the visible text is aria-hidden so it is not read twice.
 */
function ComingSoonTile({ icon: Icon, title }: { icon: LucideIcon; title: string }) {
  return (
    <div
      role="group"
      aria-disabled="true"
      aria-label={`${title} ยังใช้งานไม่ได้ เร็วๆ นี้`}
      className="relative flex min-w-0 cursor-not-allowed items-center gap-2.5 rounded-2xl border border-dashed border-slate-300 bg-slate-50 p-3 text-slate-500 select-none"
    >
      <span aria-hidden="true" className="absolute -top-2 right-2 rounded-full bg-slate-200 px-1.5 py-px text-[10px] font-bold text-slate-600">เร็วๆ นี้</span>
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-slate-100">
        <Icon size={19} />
      </span>
      <span aria-hidden="true" className="flex min-w-0 flex-col gap-px">
        <span className="text-[13px] font-bold">{title}</span>
        <span className="text-[11px]">ยังใช้งานไม่ได้</span>
      </span>
    </div>
  )
}
