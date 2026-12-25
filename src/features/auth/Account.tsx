import { ChevronRight, LogOut } from 'lucide-react'
import { useState } from 'react'
import { ErrorNote } from '../../components/ui/controls'
import { Sheet } from '../../components/ui/Sheet'
import { cleanName, initialOf, shownName } from '../../lib/displayName'
import { aiAvailable } from '../../lib/aiAvailable'
import { isDemo } from '../../lib/supabase'
import { signOut } from '../../services/authService'
import { useData } from '../../store/data'
import { openSheet, type Sheet as SheetState } from '../../store/ui'
import { DisplayName } from './DisplayName'

export function AccountButton() {
  const name = useData((s) => shownName(s.profile?.display_name, s.user?.email))
  return (
    <button aria-label={`บัญชีผู้ใช้ ${name}`.trim()} onClick={() => openSheet({ kind: 'account' })} className="grid size-10 shrink-0 place-items-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-800">
      {initialOf(name)}
    </button>
  )
}

const LINKS: { label: string; sheet: SheetState }[] = [
  { label: 'หมวดหมู่', sheet: { kind: 'categories' } },
  // The AI runs on the server, so there is none in demo mode.
  ...(!aiAvailable ? [] : [{ label: 'การใช้ AI และความยินยอม', sheet: { kind: 'consent' } as const }]),
  { label: 'นโยบายความเป็นส่วนตัว', sheet: { kind: 'privacy' } },
]

export function AccountSheet() {
  const { user, profile } = useData()
  const [error, setError] = useState(false)
  const name = shownName(profile?.display_name, user?.email)
  return (
    <Sheet
      title={name || 'บัญชี'}
      subtitle={user?.email}
      avatar={
        <span aria-hidden="true" className="mr-1 grid size-[52px] shrink-0 place-items-center rounded-full bg-indigo-100 text-xl font-bold text-indigo-800">
          {initialOf(name)}
        </span>
      }
    >
      <DisplayName name={cleanName(profile?.display_name)} />
      <p className="text-[13px] leading-relaxed text-slate-600">
        {isDemo ? 'ข้อมูลทดลองเก็บในเครื่องนี้ ออกจากระบบแล้วข้อมูลยังอยู่' : 'ข้อมูลซิงก์กับบัญชีนี้ ใช้ได้ทุกเครื่องที่เข้าสู่ระบบ'}
      </p>
      <div className="divide-y divide-slate-100 rounded-[14px] border border-slate-200">
        {LINKS.map((l) => (
          <button key={l.label} onClick={() => openSheet(l.sheet)} className="flex h-12 w-full items-center justify-between px-3.5 text-sm font-semibold text-slate-700">
            {l.label} <ChevronRight size={16} className="text-slate-400" />
          </button>
        ))}
      </div>
      {error && <ErrorNote>ออกจากระบบไม่สำเร็จ ลองใหม่อีกครั้ง</ErrorNote>}
      <button
        onClick={() => signOut().catch(() => setError(true))}
        className="flex h-[50px] items-center justify-center gap-2 rounded-[14px] border border-rose-200 bg-rose-50 text-[15px] font-semibold text-rose-700"
      >
        <LogOut size={17} /> ออกจากระบบ
      </button>
      <button onClick={() => openSheet({ kind: 'deleteAccount' })} className="min-h-10 self-center px-3 text-[13px] text-slate-500 underline underline-offset-2">
        ยกเลิกบัญชีและลบข้อมูลทั้งหมด
      </button>
    </Sheet>
  )
}
