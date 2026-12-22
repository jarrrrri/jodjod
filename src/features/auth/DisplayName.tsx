import { useId, useState } from 'react'
import { ErrorNote } from '../../components/ui/controls'
import { cleanName, NAME_ERROR, NAME_MAX } from '../../lib/displayName'
import { saveDisplayName } from '../../store/data'

/** The "ชื่อที่แสดง" box of the account sheet. `name` is null when none is set. */
export function DisplayName({ name }: { name: string | null }) {
  const [draft, setDraft] = useState<string | null>(null)
  const [problem, setProblem] = useState<'empty' | 'failed' | null>(null)
  const [saving, setSaving] = useState(false)

  const close = () => {
    setDraft(null)
    setProblem(null)
  }
  const save = async () => {
    if (saving || draft === null) return
    if (!cleanName(draft)) return setProblem('empty')
    setProblem(null)
    setSaving(true)
    const saved = await saveDisplayName(draft)
    setSaving(false)
    if (saved) close()
    else setProblem('failed')
  }

  if (draft === null) return <NameRow name={name} onEdit={() => setDraft([...(name ?? '')].slice(0, NAME_MAX).join(''))} />
  return (
    <NameForm
      draft={draft}
      problem={problem}
      saving={saving}
      onChange={(text) => {
        setDraft(text)
        setProblem(null)
      }}
      onCancel={close}
      onSave={() => void save()}
    />
  )
}

export function NameRow({ name, onEdit }: { name: string | null; onEdit: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-[14px] border border-slate-200 px-3.5 py-3">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-xs text-muted">ชื่อที่แสดง</span>
        <span className={`text-[15px] font-semibold break-words ${name ? '' : 'text-slate-400'}`}>{name ?? 'ยังไม่ได้ตั้งชื่อ'}</span>
      </div>
      <button type="button" onClick={onEdit} className="h-10 shrink-0 rounded-xl bg-indigo-50 px-3.5 text-[13px] font-semibold text-indigo-800">
        {name ? 'แก้ไข' : 'ตั้งชื่อ'}
      </button>
    </div>
  )
}

interface FormProps {
  draft: string
  problem: 'empty' | 'failed' | null
  saving: boolean
  onChange: (text: string) => void
  onCancel: () => void
  onSave: () => void
}

export function NameForm({ draft, problem, saving, onChange, onCancel, onSave }: FormProps) {
  const id = useId()
  const empty = problem === 'empty'
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        onSave()
      }}
      className="flex flex-col gap-2 rounded-[14px] border border-slate-200 p-3.5"
    >
      <label htmlFor={id} className="text-[13px] font-semibold text-slate-700">
        ชื่อที่แสดง (ชื่อเล่นก็ได้)
      </label>
      <input
        id={id}
        autoFocus
        autoComplete="off"
        value={draft}
        maxLength={NAME_MAX}
        readOnly={saving}
        placeholder="เช่น ส้ม, พี่โอ๊ต"
        aria-invalid={empty}
        aria-describedby={empty ? `${id}-error ${id}-hint` : `${id}-hint`}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== 'Escape') return
          // The app closes the whole sheet on Esc.
          e.stopPropagation()
          // While an input method is composing, Esc only ends the composing.
          if (!e.nativeEvent.isComposing && !saving) onCancel()
        }}
        className={`h-[46px] w-full min-w-0 rounded-xl border bg-white px-3.5 text-base placeholder:text-slate-400 ${empty ? 'border-rose-500' : 'border-slate-300'}`}
      />
      {empty && (
        <p id={`${id}-error`} role="alert" className="text-xs text-rose-700">
          {NAME_ERROR}
        </p>
      )}
      <div className="flex items-start justify-between gap-3 text-xs text-muted">
        <span id={`${id}-hint`}>แสดงในแอปเท่านั้น ไม่เปลี่ยนชื่อในบัญชี Google</span>
        <span className="shrink-0">
          {draft.length}/{NAME_MAX}
        </span>
      </div>
      {problem === 'failed' && <ErrorNote>บันทึกชื่อไม่สำเร็จ ลองใหม่อีกครั้ง</ErrorNote>}
      <div className="flex gap-2.5">
        <button type="button" disabled={saving} onClick={onCancel} className="h-11 flex-1 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 disabled:opacity-50">
          ยกเลิก
        </button>
        <button type="submit" disabled={saving} className="h-11 flex-1 rounded-xl bg-indigo-600 text-sm font-semibold text-white disabled:opacity-50">
          บันทึกชื่อ
        </button>
      </div>
    </form>
  )
}
