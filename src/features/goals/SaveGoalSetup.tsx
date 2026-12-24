import { Check, ChevronLeft } from 'lucide-react'
import { useId, useState } from 'react'
import { MoneyInput } from '../../components/ui/MoneyField'
import { baht, monthYear, toNumber } from '../../lib/format'
import {
  editSaveGoal,
  monthsBetween,
  parseDay,
  SAVE_MONTHS_DEFAULT,
  SAVE_MONTHS_MIN,
  SAVE_NAME_MAX,
  saveMonthChoices,
  saveMonthly,
} from '../../lib/goals'
import { activeWallets, walletBalance, walletGroups } from '../../lib/wallets'
import { updateGoal, useData } from '../../store/data'
import type { Account, Goal } from '../../types/database'
import { startSaveGoal } from './SaveGoalModel'

/**
 * `new`: every field. `edit` ("แก้เป้า", "ตั้งเดือนใหม่"): name, amount and month; the wallet and the
 * start stay. `wallet` ("เลือกกระเป๋าใหม่" once the wallet was deleted): only the wallet.
 */
export type SaveSetupMode = 'new' | 'edit' | 'wallet'

interface Props {
  mode: SaveSetupMode
  today: Date
  /** The active savings goal; needed for `edit` and `wallet`. */
  goal?: Goal
  /** From S1's idea chip. */
  name?: string
  onClose: () => void
}

const NEW = 'new'
const FIELD = 'h-12 w-full rounded-xl border border-slate-300 bg-white px-3.5 text-[15px] text-slate-900'
const LABEL = 'text-[13px] font-semibold text-slate-700'

/** The user's active savings wallets that no active goal uses. */
const freeSaveWallets = (accounts: Account[], goals: Goal[]) => {
  const linked = new Set(goals.filter((g) => g.status === 'active' && g.account_id).map((g) => g.account_id))
  return (walletGroups(activeWallets(accounts)).find((g) => g.id === 'savings')?.wallets ?? []).filter((w) => !linked.has(w.id))
}

/** The months S2 offers; the goal's own month stays pickable while it is this month. */
function monthOptions(today: Date, goal?: Goal) {
  const list = saveMonthChoices(today)
  if (goal && monthsBetween(today, goal.target_month) === 1 && parseDay(goal.target_month) >= new Date(today.getFullYear(), today.getMonth(), 1)) {
    return [{ months: 1, targetMonth: goal.target_month }, ...list]
  }
  return list
}

/** S2: "ตั้งเป้าเก็บเงิน". Starting a goal with a new wallet adds a `save` wallet named like the goal. */
export function SaveGoalSetup({ mode, today, goal, name: idea = '', onClose }: Props) {
  const accounts = useData((s) => s.accounts)
  const transactions = useData((s) => s.transactions)
  const goals = useData((s) => s.goals)
  const ids = useId()
  const options = monthOptions(today, mode === 'new' ? undefined : goal)
  const [name, setName] = useState(mode === 'new' ? idea : (goal?.name ?? ''))
  const [amountText, setAmount] = useState(mode !== 'new' && goal?.target_amount ? String(goal.target_amount) : '')
  const [targetMonth, setMonth] = useState(() => {
    const own = mode !== 'new' && goal && options.find((o) => o.targetMonth === goal.target_month)
    return own ? own.targetMonth : options[SAVE_MONTHS_DEFAULT - SAVE_MONTHS_MIN].targetMonth
  })
  const [choice, setChoice] = useState<string>(NEW)
  const [saving, setSaving] = useState(false)

  const free = freeSaveWallets(accounts, goals)
  const picked = choice === NEW ? undefined : free.find((w) => w.id === choice)
  // A picked wallet deleted meanwhile falls back to a new one.
  const wallet = mode === 'edit' ? accounts.find((a) => a.id === goal?.account_id) : picked
  const balance = wallet ? walletBalance(wallet, transactions) : 0
  const target = mode === 'wallet' ? (goal?.target_amount ?? 0) : toNumber(amountText)
  const month = mode === 'wallet' ? (goal?.target_month ?? targetMonth) : targetMonth
  const months = monthsBetween(today, month)
  const trimmed = name.trim()
  const nameOk = mode === 'wallet' || (trimmed.length > 0 && trimmed.length <= SAVE_NAME_MAX)
  const amountOk = Number.isFinite(target) && target > 0
  const reached = amountOk && target <= balance
  const monthly = amountOk ? saveMonthly(target, balance, months) : null
  const ready = nameOk && amountOk && !reached && !saving && (mode === 'new' || goal != null)
  const walletName = mode === 'wallet' ? (goal?.name ?? '') : trimmed

  async function save() {
    if (!ready) return
    setSaving(true)
    if (mode === 'edit' && goal) {
      const ok = await updateGoal(goal.id, editSaveGoal(goal, { name: trimmed, target, targetMonth }))
      setSaving(false)
      if (ok) onClose()
      return
    }
    const walletId = picked?.id ?? null
    const done = await startSaveGoal(mode === 'wallet' && goal ? { goal, walletId, balance, today } : { name: trimmed, target, targetMonth, walletId, balance, today })
    setSaving(false)
    if (done.ok) onClose()
    // A wallet added for a goal that did not save is offered next time instead of another new one.
    else if (done.walletId) setChoice(done.walletId)
  }

  const title = mode === 'new' ? 'ตั้งเป้าเก็บเงิน' : mode === 'edit' ? 'แก้เป้าเก็บเงิน' : 'เลือกกระเป๋าใหม่'
  return (
    <section aria-label={title} className="flex flex-col gap-4 px-4 pt-2">
      <button onClick={onClose} className="-ml-2 flex h-11 w-fit items-center gap-1 px-2 text-sm font-semibold text-slate-700">
        <ChevronLeft size={18} /> กลับ
      </button>
      <h2 className="px-1 text-[20px] leading-snug font-bold">{mode === 'wallet' ? `เป้า “${goal?.name ?? ''}” จะเก็บไว้ที่ไหน?` : title}</h2>

      {mode !== 'wallet' && (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${ids}-name`} className={LABEL}>
              ชื่อเป้า
            </label>
            <input id={`${ids}-name`} value={name} maxLength={SAVE_NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="เช่น เที่ยวญี่ปุ่น" className={FIELD} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${ids}-amount`} className={LABEL}>
              ยอดที่อยากได้ (บาท)
            </label>
            <MoneyInput id={`${ids}-amount`} value={amountText} onValue={setAmount} placeholder="0" className={FIELD} />
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${ids}-month`} className={LABEL}>
              อยากได้ภายในเดือนไหน
            </label>
            <select id={`${ids}-month`} value={targetMonth} onChange={(e) => setMonth(e.target.value)} className={FIELD}>
              {options.map((o) => (
                <option key={o.targetMonth} value={o.targetMonth}>
                  {monthYear(parseDay(o.targetMonth))} · {o.months} เดือน
                </option>
              ))}
            </select>
          </div>
        </>
      )}

      {mode !== 'edit' && (
        <div className="flex flex-col gap-1.5">
          <span id={`${ids}-wallet`} className={LABEL}>
            เก็บไว้ในกระเป๋าไหน
          </span>
          <div role="radiogroup" aria-labelledby={`${ids}-wallet`} className="flex flex-col gap-2">
            <WalletChoice on={!picked} onPick={() => setChoice(NEW)} label={`สร้างกระเป๋าเงินเก็บใหม่ชื่อ “${walletName || 'ชื่อเป้า'}”`} note={baht(0)} />
            {free.map((w) => (
              <WalletChoice key={w.id} on={picked?.id === w.id} onPick={() => setChoice(w.id)} label={w.name} note={baht(walletBalance(w, transactions))} />
            ))}
          </div>
        </div>
      )}

      {reached ? (
        <p role="status" className="rounded-xl bg-amber-50 px-3.5 py-3 text-[13px] font-semibold text-amber-800">
          กระเป๋านี้มียอดถึงเป้าแล้ว
        </p>
      ) : (
        monthly != null && (
          <p role="status" className="rounded-xl bg-emerald-50 px-3.5 py-3 text-sm text-slate-700">
            ต้องเก็บเดือนละ <b className="font-bold text-slate-900">{baht(monthly)}</b>
            <span className="block text-xs text-muted">
              (ยอดที่อยากได้ − ยอดในกระเป๋าตอนนี้ {baht(balance)}) ÷ {months} เดือน
            </span>
          </p>
        )
      )}

      <button
        onClick={() => void save()}
        disabled={!ready}
        className="flex h-12 items-center justify-center rounded-xl bg-emerald-600 text-[15px] font-semibold text-white disabled:opacity-50"
      >
        {mode === 'new' ? 'เริ่มเป้าเก็บเงิน' : 'บันทึก'}
      </button>
    </section>
  )
}

function WalletChoice({ on, onPick, label, note }: { on: boolean; onPick: () => void; label: string; note: string }) {
  return (
    <button
      role="radio"
      aria-checked={on}
      onClick={onPick}
      className={`flex items-center gap-3 rounded-[16px] border p-3.5 text-left ${on ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500' : 'border-slate-200 bg-white'}`}
    >
      <span className="min-w-0 flex-1 text-[15px] font-semibold break-words">{label}</span>
      <span className="shrink-0 text-sm text-muted">{note}</span>
      <span aria-hidden="true" className={`grid size-6 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-emerald-600 bg-emerald-600 text-white' : 'border-slate-300'}`}>
        {on && <Check size={14} strokeWidth={3} />}
      </span>
    </button>
  )
}
