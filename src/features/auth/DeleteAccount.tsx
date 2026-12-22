import { Check, TriangleAlert, X } from 'lucide-react'
import { useState } from 'react'
import { ErrorNote } from '../../components/ui/controls'
import { deleteAccount, signOut, type DeleteResult } from '../../services/authService'
import { useData } from '../../store/data'
import { closeSheet, useUi } from '../../store/ui'

const DELETED = [
  'บัญชีผู้ใช้และการเข้าสู่ระบบ (อีเมล / Google) ชื่อที่แสดง และการตั้งค่าทั้งหมด',
  'รายการรายรับ-รายจ่าย และข้อความในแชททั้งหมด',
  'บัตรเครดิต รายการผ่อน และประวัติชำระบิล',
  'สินเชื่อ บัญชีเงินออม และพอร์ตลงทุน',
  'รายการประจำ (subscription / เงินเดือน) และหมวดหมู่ที่สร้างเอง',
  'ประวัติความยินยอมใช้ AI',
]

type Problem = Exclude<DeleteResult, 'deleted'>
const PROBLEMS: Record<Problem, string> = {
  failed: 'ลบบัญชีไม่สำเร็จ ลองใหม่อีกครั้ง ข้อมูลยังไม่ถูกลบ',
  login: 'การเข้าสู่ระบบหมดอายุ ออกจากระบบแล้วเข้าสู่ระบบใหม่ก่อน จึงจะลบบัญชีได้',
  // The request may have arrived, so this can't say that nothing was deleted.
  unknown: 'ไม่ได้รับคำตอบจากระบบ ตรวจอินเทอร์เน็ตแล้วลองใหม่อีกครั้ง',
}

export function DeleteAccountDialog() {
  const user = useData((s) => s.user)
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  if (!user) return null

  const remove = async () => {
    if (!agreed || busy) return
    setBusy(true)
    setProblem(null)
    const result = await deleteAccount(user.id)
    if (result !== 'deleted') {
      setBusy(false)
      setProblem(result)
      return
    }
    // Set first, so the start page does not flash before the last page.
    useUi.setState({ deletedEmail: user.email })
    await signOut().catch(() => {})
  }
  return (
    <DeleteAccountView
      email={user.email}
      agreed={agreed}
      busy={busy}
      problem={problem}
      onAgree={setAgreed}
      onCancel={() => {
        if (!busy) closeSheet()
      }}
      onDelete={() => void remove()}
    />
  )
}

interface ViewProps {
  email: string
  agreed: boolean
  busy: boolean
  problem: Problem | null
  onAgree: (agreed: boolean) => void
  onCancel: () => void
  onDelete: () => void
}

export function DeleteAccountView({ email, agreed, busy, problem, onAgree, onCancel, onDelete }: ViewProps) {
  const off = !agreed || busy
  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center p-4"
      onKeyDown={(e) => {
        // The app closes the top sheet on Esc; not while deleting.
        if (e.key === 'Escape' && busy) e.stopPropagation()
      }}
    >
      <button aria-label="ไม่ลบ ปิดหน้าต่าง" tabIndex={-1} className="absolute inset-0 size-full bg-slate-900/50" onClick={onCancel} />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="delete-account-title"
        aria-describedby="delete-account-text"
        className="relative flex max-h-full w-full max-w-[360px] flex-col gap-3 overflow-y-auto rounded-[20px] bg-white p-5"
      >
        <span className="grid size-12 shrink-0 place-items-center self-center rounded-full bg-rose-50 text-rose-700">
          <TriangleAlert size={22} />
        </span>
        <h2 id="delete-account-title" className="text-center text-[17px] font-bold">
          ยกเลิกบัญชีและลบข้อมูล?
        </h2>
        <p id="delete-account-text" className="text-center text-[13px] leading-relaxed break-words text-slate-600">
          ข้อมูลทั้งหมดของ {email} จะถูกลบถาวร กู้คืนไม่ได้ ถ้าอยากใช้แอปอีก ต้องสมัครใหม่และเริ่มจดตั้งแต่ต้น
        </p>
        <div className="flex flex-col gap-2 rounded-[14px] bg-slate-50 p-3.5">
          <h3 className="text-[13px] font-bold">ข้อมูลที่จะถูกลบ</h3>
          <ul className="flex flex-col gap-1.5 text-xs leading-relaxed text-slate-700">
            {DELETED.map((text) => (
              <li key={text} className="flex gap-2">
                <X size={14} aria-hidden="true" className="mt-0.5 shrink-0 text-rose-600" />
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs leading-relaxed text-muted">ไฟล์ Statement และรูปสลิปไม่ได้เก็บไว้ในระบบอยู่แล้ว ถ้าต้องการเก็บตัวเลขไว้ดูเอง ให้จดหรือแคปหน้าจอไว้ก่อนลบ</p>
        <label className={`flex gap-2.5 rounded-[14px] border p-3 text-[13px] leading-relaxed font-semibold text-slate-700 ${agreed ? 'border-rose-300 bg-rose-50' : 'border-slate-300'}`}>
          <input type="checkbox" checked={agreed} disabled={busy} onChange={(e) => onAgree(e.target.checked)} className="mt-0.5 size-[18px] shrink-0 accent-rose-600" />
          ฉันเข้าใจว่าข้อมูลทั้งหมดจะถูกลบถาวรและกู้คืนไม่ได้
        </label>
        {problem && <ErrorNote>{PROBLEMS[problem]}</ErrorNote>}
        <div className="grid shrink-0 grid-cols-2 gap-2.5">
          <button type="button" autoFocus aria-disabled={busy} onClick={onCancel} className={`h-11 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 ${busy ? 'opacity-50' : ''}`}>
            ไม่ลบ กลับไป
          </button>
          <button
            type="button"
            aria-disabled={off}
            aria-busy={busy}
            onClick={() => {
              if (!off) onDelete()
            }}
            className={`h-11 rounded-xl text-sm font-semibold ${agreed ? 'bg-rose-600 text-white' : 'bg-slate-200 text-slate-500'} ${busy ? 'opacity-60' : ''}`}
          >
            {busy ? 'กำลังลบ…' : 'ลบบัญชีถาวร'}
          </button>
        </div>
      </div>
    </div>
  )
}

/** The last page, after the account is gone. */
export function AccountDeleted({ email }: { email: string }) {
  const back = async () => {
    // Does nothing when already signed out; tries again when that failed right after deleting.
    await signOut().catch(() => {})
    useUi.setState({ deletedEmail: null })
  }
  return (
    <div className="flex flex-1 flex-col px-6 pb-[max(24px,env(safe-area-inset-bottom))]">
      <div role="status" className="m-auto flex flex-col items-center gap-3 text-center">
        <span className="grid size-16 place-items-center rounded-full bg-emerald-50 text-emerald-700">
          <Check size={30} />
        </span>
        <h1 className="text-xl font-bold">ลบบัญชีเรียบร้อยแล้ว</h1>
        <p className="text-sm leading-relaxed break-words text-slate-600">ข้อมูลทั้งหมดของ {email} ถูกลบออกจากระบบแล้ว ขอบคุณที่ใช้จดจ่าย</p>
      </div>
      <button type="button" onClick={() => void back()} className="h-[52px] rounded-[14px] bg-slate-900 text-[15px] font-semibold text-white">
        กลับหน้าแรก
      </button>
    </div>
  )
}
