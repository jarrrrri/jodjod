// JJ-17: add a wallet (W6), a full-screen page over the tab bar. Opened with
// openSheet({ kind: 'walletForm' }) from the wallets tab or the chat; closing goes back to either.
// JJ-23: with an `id`, from the wallet's details (W2), it edits that wallet.
import { X } from 'lucide-react'
import { useId, useRef, useState, type FormEvent } from 'react'
import { Field, Switch } from '../../components/ui/controls'
import { MoneyInput } from '../../components/ui/MoneyField'
import { hasStatements } from '../../lib/bankStatement/review'
import { findWallet, WALLET_COLORS, WALLET_KIND_LABEL, WALLET_KINDS } from '../../lib/wallets'
import { useData } from '../../store/data'
import { WALLET_ICON } from './walletStyle'
import {
  changeWalletKind,
  clipInstitution,
  clipName,
  closeWalletForm,
  editWalletForm,
  initialWalletForm,
  INSTITUTION_MAX,
  KIND_COPY,
  NAME_MAX,
  pickWalletKind,
  primaryHint,
  withPrimaryChoice,
  saveWalletEdit,
  saveWalletForm,
  walletEditErrors,
  walletFormErrors,
  type WalletFormState,
} from './WalletFormModel'

/** Adds a wallet, or edits the one with `id`. */
export function WalletForm({ id, onAdded }: { id?: string; onAdded?: (id: string) => void }) {
  const [form, setForm] = useState(() => {
    const { accounts, transactions } = useData.getState()
    const wallet = findWallet(accounts, id)
    return wallet ? editWalletForm(wallet, transactions) : initialWalletForm()
  })
  // Decided once, so the keyboard does not change while typing.
  const [startedNegative] = useState(() => form.base.startsWith('-'))
  const [tried, setTried] = useState(false)
  const saved = useRef(false)
  // Only an explicit tick may switch the default: in edit, the opening value of the box is not a choice.
  const [primaryTouched, setPrimaryTouched] = useState(false)
  const defaultWallet = useData((s) => s.accounts.find((a) => a.is_default))
  // Whoever is the default when the page opens: it may switch while the page is open, the hint follows.
  const editingIsDefault = id !== undefined && defaultWallet?.id === id
  const set = (patch: Partial<WalletFormState>) => {
    if ('primary' in patch) setPrimaryTouched(true)
    setForm((old) => ({ ...old, ...patch }))
  }
  const effective = withPrimaryChoice(form, id !== undefined, primaryTouched)

  function save(e: FormEvent) {
    e.preventDefault()
    if (!(id === undefined ? saveWalletForm(form, saved, onAdded) : saveWalletEdit(id, effective, saved))) setTried(true)
  }

  return (
    <WalletFormView
      form={effective}
      editing={id !== undefined}
      forStatement={onAdded !== undefined}
      editingIsDefault={editingIsDefault}
      defaultName={defaultWallet?.name ?? ''}
      minusKey={startedNegative}
      tried={tried}
      onKind={(kind) => setForm((old) => (id === undefined ? pickWalletKind : changeWalletKind)(old, kind))}
      onChange={set}
      onSubmit={save}
      onClose={() => closeWalletForm(saved)}
    />
  )
}

interface ViewProps {
  form: WalletFormState
  /** The wallet is there already. */
  editing?: boolean
  /** JJ-44: a new wallet for the bank statement import (W10b), so only kinds that have statements. */
  forStatement?: boolean
  /** JJ-39: the wallet being edited is the default (box ticked and disabled). */
  editingIsDefault?: boolean
  /** JJ-39: name of the default wallet now. */
  defaultName?: string
  /** Ask for a keyboard with a minus: the decimal one of iOS has none. */
  minusKey?: boolean
  /** The save button was pressed with something wrong: show what. */
  tried: boolean
  onKind: (kind: WalletFormState['kind']) => void
  onChange: (patch: Partial<WalletFormState>) => void
  onSubmit: (e: FormEvent) => void
  onClose: () => void
}

/** The page itself, without state. Exported for tests. */
export function WalletFormView({ form, editing = false, forStatement = false, editingIsDefault = false, defaultName = '', minusKey = false, tried, onKind, onChange, onSubmit, onClose }: ViewProps) {
  const copy = KIND_COPY[form.kind]
  const title = editing ? 'แก้ไขบัญชี' : forStatement ? 'เพิ่มบัญชีใหม่' : 'เพิ่มบัญชี / วอลเล็ต'
  const errors = tried ? (editing ? walletEditErrors : walletFormErrors)(form) : {}
  const nameId = useId()
  const nameErrorId = useId()
  const baseId = useId()
  const baseErrorId = useId()
  const baseHintId = useId()
  const kindTitleId = useId()
  const colorTitleId = useId()
  const primaryId = useId()
  const primaryHintId = useId()
  const primaryOn = editingIsDefault || form.primary

  return (
    <form noValidate onSubmit={onSubmit} role="dialog" aria-modal="true" aria-label={title} className="absolute inset-0 z-30 flex flex-col bg-page">
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-2">
        <button type="button" aria-label={editing ? 'ยกเลิกการแก้ไข' : forStatement ? 'ปิด กลับไปหน้านำเข้า Statement' : 'ปิด กลับไปหน้ากระเป๋าเงิน'} onClick={onClose} className="grid size-11 shrink-0 place-items-center rounded-xl">
          <X size={22} />
        </button>
        <h2 className="text-[17px] font-bold">{title}</h2>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {forStatement && (
          <p className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2.5 text-xs leading-normal text-indigo-800">
            เพิ่มเสร็จแล้วจะกลับไปหน้านำเข้า Statement และเลือกบัญชีนี้ไว้ให้ ใช้ได้เฉพาะบัญชีธนาคารและบัญชีเงินเก็บ เพราะ e-Wallet และเงินสดไม่มี Statement
          </p>
        )}
        <div className="flex flex-col gap-2">
          <span id={kindTitleId} className="text-[13px] font-semibold text-slate-700">
            ประเภท
          </span>
          <div role="group" aria-labelledby={kindTitleId} className="grid grid-cols-2 gap-2.5">
            {WALLET_KINDS.filter((kind) => !forStatement || hasStatements({ kind })).map((kind) => {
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
            <MoneyInput
              id={baseId}
              inputMode={minusKey ? 'text' : 'decimal'}
              allowMinus={editing}
              placeholder={editing ? 'ไม่เปลี่ยนยอด' : '0'}
              value={form.base}
              aria-invalid={errors.base ? true : undefined}
              aria-describedby={errors.base ? `${baseErrorId} ${baseHintId}` : baseHintId}
              // Only typing counts as a new balance: the field formatting itself on focus or blur does not call this.
              onValue={(base) => onChange({ base, baseTouched: true })}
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
              {editing
                ? 'แก้ให้ตรงกับยอดจริงได้ ส่วนต่างจะปรับที่ยอดยกมา ไม่นับเป็นรายรับหรือรายจ่าย'
                : 'ใส่ยอดที่มีอยู่จริงตอนนี้ เป็นยอดยกมา ไม่นับเป็นรายรับ จากนั้นกด “เงินเข้า / จ่ายออก” ในกระเป๋านี้'}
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

        <div className={`flex items-start gap-3 rounded-[18px] border px-4 py-3.5 ${primaryOn ? 'border-indigo-300 bg-indigo-50' : 'border-slate-200 bg-white'}`}>
          <input
            id={primaryId}
            type="checkbox"
            checked={primaryOn}
            disabled={editingIsDefault}
            aria-describedby={primaryHintId}
            onChange={(e) => onChange(e.target.checked ? { primary: true, showInChat: true } : { primary: false })}
            className="mt-0.5 size-5 shrink-0 accent-indigo-600"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <label htmlFor={primaryId} className="flex items-center gap-1.5 text-sm font-semibold">
              ตั้งเป็นบัญชีหลัก
              {primaryOn && <span className="rounded-full bg-[#EEF2FF] px-1.5 text-[11px] font-bold text-[#3730A3]">บัญชีหลัก</span>}
            </label>
            <span id={primaryHintId} className="text-xs text-muted">
              {primaryHint({ editingIsDefault, checked: form.primary, defaultName })}
            </span>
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
        <button className="h-[50px] w-full rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white">{editing ? 'บันทึกการแก้ไข' : forStatement ? 'เพิ่มบัญชีแล้วกลับไปนำเข้า Statement' : 'เพิ่มกระเป๋า'}</button>
      </div>
    </form>
  )
}
