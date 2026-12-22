// JJ-17: add a wallet (W6), a full-screen page over the tab bar. Opened with
// openSheet({ kind: 'walletForm' }) from the wallets tab or the chat; closing goes back to either.
import { X } from 'lucide-react'
import { useId, useRef, useState, type FormEvent } from 'react'
import { Field, moneyOnly, Switch } from '../../components/ui/controls'
import { WALLET_COLORS, WALLET_KIND_LABEL, WALLET_KINDS } from '../../lib/wallets'
import { WALLET_ICON } from './walletStyle'
import {
  clipInstitution,
  clipName,
  closeWalletForm,
  initialWalletForm,
  INSTITUTION_MAX,
  KIND_COPY,
  NAME_MAX,
  pickWalletKind,
  saveWalletForm,
  walletFormErrors,
  type WalletFormState,
} from './WalletFormModel'

export function WalletForm() {
  const [form, setForm] = useState(initialWalletForm)
  const [tried, setTried] = useState(false)
  const saved = useRef(false)
  const set = (patch: Partial<WalletFormState>) => setForm((old) => ({ ...old, ...patch }))

  function save(e: FormEvent) {
    e.preventDefault()
    if (!saveWalletForm(form, saved)) setTried(true)
  }

  return (
    <WalletFormView
      form={form}
      tried={tried}
      onKind={(kind) => setForm((old) => pickWalletKind(old, kind))}
      onChange={set}
      onSubmit={save}
      onClose={() => closeWalletForm(saved)}
    />
  )
}

interface ViewProps {
  form: WalletFormState
  /** The save button was pressed with something wrong: show what. */
  tried: boolean
  onKind: (kind: WalletFormState['kind']) => void
  onChange: (patch: Partial<WalletFormState>) => void
  onSubmit: (e: FormEvent) => void
  onClose: () => void
}

/** The page itself, without state. Exported for tests. */
export function WalletFormView({ form, tried, onKind, onChange, onSubmit, onClose }: ViewProps) {
  const copy = KIND_COPY[form.kind]
  const errors = tried ? walletFormErrors(form) : {}
  const nameId = useId()
  const nameErrorId = useId()
  const baseId = useId()
  const baseErrorId = useId()
  const baseHintId = useId()
  const kindTitleId = useId()
  const colorTitleId = useId()

  return (
    <form noValidate onSubmit={onSubmit} role="dialog" aria-modal="true" aria-label="เพิ่มบัญชี / วอลเล็ต" className="absolute inset-0 z-30 flex flex-col bg-page">
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-2">
        <button type="button" aria-label="ปิด กลับไปหน้ากระเป๋าเงิน" onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-xl">
          <X size={22} />
        </button>
        <h2 className="text-[17px] font-bold">เพิ่มบัญชี / วอลเล็ต</h2>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        <div className="flex flex-col gap-2">
          <span id={kindTitleId} className="text-[13px] font-semibold text-slate-700">
            ประเภท
          </span>
          <div role="group" aria-labelledby={kindTitleId} className="grid grid-cols-2 gap-2.5">
            {WALLET_KINDS.map((kind) => {
              const Icon = WALLET_ICON[kind]
              const on = form.kind === kind
              return (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={on}
                  onClick={() => onKind(kind)}
                  className={`flex min-h-[84px] flex-col items-start gap-1 rounded-2xl border-[1.5px] px-3.5 py-3 text-left ${
                    on ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200 bg-white'
                  }`}
                >
                  <Icon size={20} aria-hidden className={on ? 'text-indigo-700' : 'text-slate-600'} />
                  <span className={`text-sm font-semibold ${on ? 'text-indigo-800' : 'text-slate-800'}`}>{WALLET_KIND_LABEL[kind]}</span>
                  <span className="text-xs leading-snug text-muted">{KIND_COPY[kind].hint}</span>
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex flex-col gap-3.5 rounded-[18px] border border-slate-200 bg-white p-4">
          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={nameId} className="text-[13px] font-semibold text-slate-700">
              ชื่อกระเป๋า
            </label>
            <input
              id={nameId}
              autoComplete="off"
              required
              maxLength={NAME_MAX}
              placeholder={copy.namePlaceholder}
              value={form.name}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={errors.name ? nameErrorId : undefined}
              onChange={(e) => onChange({ name: clipName(e.target.value) })}
              className={`h-[46px] w-full min-w-0 rounded-xl border bg-white px-3.5 text-base placeholder:text-slate-400 ${
                errors.name ? 'border-2 border-rose-500' : 'border-slate-300'
              }`}
            />
            {errors.name && (
              <span id={nameErrorId} className="text-xs text-rose-700">
                {errors.name}
              </span>
            )}
          </div>

          {copy.second && (
            <Field
              label={copy.second.label}
              maxLength={INSTITUTION_MAX}
              placeholder={copy.second.placeholder}
              value={form.institution}
              onValue={(v) => onChange({ institution: clipInstitution(v) })}
            />
          )}

          <div className="flex min-w-0 flex-col gap-1.5">
            <label htmlFor={baseId} className="text-[13px] font-semibold text-slate-700">
              ยอดเงินตอนนี้ (บาท)
            </label>
            <input
              id={baseId}
              autoComplete="off"
              inputMode="decimal"
              placeholder="0"
              value={form.base}
              aria-invalid={errors.base ? true : undefined}
              aria-describedby={errors.base ? `${baseErrorId} ${baseHintId}` : baseHintId}
              onChange={(e) => onChange({ base: moneyOnly(e.target.value) })}
              className={`h-[46px] w-full min-w-0 rounded-xl border bg-white px-3.5 text-base placeholder:text-slate-400 ${
                errors.base ? 'border-2 border-rose-500' : 'border-slate-300'
              }`}
            />
            {errors.base && (
              <span id={baseErrorId} className="text-xs text-rose-700">
                {errors.base}
              </span>
            )}
            <span id={baseHintId} className="text-xs leading-relaxed text-muted">
              ใส่ยอดที่มีอยู่จริงตอนนี้ เป็นยอดยกมา ไม่นับเป็นรายรับ จากนั้นกด “เงินเข้า / จ่ายออก” ในกระเป๋านี้
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span id={colorTitleId} className="text-[13px] font-semibold text-slate-700">
            สีกระเป๋า
          </span>
          <div role="group" aria-labelledby={colorTitleId} className="flex flex-wrap gap-2.5">
            {WALLET_COLORS.map((c, i) => (
              <button
                key={c.fg}
                type="button"
                aria-pressed={form.color === i}
                aria-label={`สี${c.name}`}
                onClick={() => onChange({ color: i })}
                style={{ background: c.fg }}
                className={`size-9 rounded-full ${form.color === i ? 'ring-2 ring-indigo-600 ring-offset-3 ring-offset-page' : ''}`}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-[18px] border border-slate-200 bg-white px-4 py-3.5">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-semibold">แสดงในปุ่ม “จ่ายจาก” ตอนจดในแชท</span>
            <span className="text-xs text-muted">ปิดไว้สำหรับบัญชีเงินเก็บที่ไม่ได้ใช้จ่าย</span>
          </div>
          <Switch on={form.showInChat} label="แสดงในปุ่ม “จ่ายจาก” ตอนจดในแชท" onClick={() => onChange({ showInChat: !form.showInChat })} />
        </div>
      </div>

      <div className="shrink-0 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">
        <button className="h-[50px] w-full rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white">เพิ่มกระเป๋า</button>
      </div>
    </form>
  )
}
