import { LogOut } from 'lucide-react'
import { useState } from 'react'
import { ErrorNote } from '../../components/ui/controls'
import { Sheet } from '../../components/ui/Sheet'
import { isDemo } from '../../lib/supabase'
import { signOut } from '../../services/authService'
import { useData } from '../../store/data'
import { openSheet } from '../../store/ui'

export function AccountButton() {
  const name = useData((s) => s.profile?.display_name || s.user?.email || '')
  return (
    <button aria-label="บัญชีและออกจากระบบ" onClick={() => openSheet({ kind: 'account' })} className="grid size-10 shrink-0 place-items-center rounded-full bg-indigo-100 text-sm font-bold text-indigo-800 uppercase">
      {[...name][0] ?? '?'}
    </button>
  )
}

export function AccountSheet() {
  const { user, profile } = useData()
  const [error, setError] = useState(false)
  return (
    <Sheet title={profile?.display_name || 'บัญชี'} subtitle={user?.email}>
      <p className="text-[13px] leading-relaxed text-slate-600">
        {isDemo ? 'ข้อมูลทดลองเก็บในเครื่องนี้ ออกจากระบบแล้วข้อมูลยังอยู่' : 'ข้อมูลซิงก์กับบัญชีนี้ ใช้ได้ทุกเครื่องที่เข้าสู่ระบบ'}
      </p>
      {error && <ErrorNote>ออกจากระบบไม่สำเร็จ ลองใหม่อีกครั้ง</ErrorNote>}
      <button
        onClick={() => signOut().catch(() => setError(true))}
        className="flex h-[50px] items-center justify-center gap-2 rounded-[14px] border border-rose-200 bg-rose-50 text-[15px] font-semibold text-rose-700"
      >
        <LogOut size={17} /> ออกจากระบบ
      </button>
    </Sheet>
  )
}
