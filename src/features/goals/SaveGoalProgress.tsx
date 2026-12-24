import { ArrowLeftRight, PartyPopper, PiggyBank } from 'lucide-react'
import { useState } from 'react'
import { baht, monthYear } from '../../lib/format'
import { parseDay, saveProgress, saveTransferSource } from '../../lib/goals'
import { completeGoal, endGoal, useData } from '../../store/data'
import { openSheet, useUi } from '../../store/ui'
import type { Goal } from '../../types/database'

interface Props {
  goal: Goal
  /** "แก้เป้า" and "ตั้งเดือนใหม่": S2 in edit mode. */
  onEdit: () => void
  /** "เลือกกระเป๋าใหม่": S2 with only the wallet. */
  onRebind: () => void
  /** "ตั้งเป้าใหม่", once this goal is done: S2 for a new goal. */
  onNew: () => void
}

const CARD = 'mx-4 mt-3 flex shrink-0 flex-col gap-3 rounded-[20px] border p-4'
const OUTLINE = 'flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-white text-sm font-semibold text-emerald-700'
const SOLID = 'flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-sm font-semibold text-white disabled:opacity-50'

/** S3: a savings goal's progress, all from its wallet's balance now (the same number as บัญชีของฉัน). */
export function SaveGoalProgress({ goal, onEdit, onRebind, onNew }: Props) {
  const accounts = useData((s) => s.accounts)
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  const [busy, setBusy] = useState(false)
  const wallet = accounts.find((a) => a.id === goal.account_id)
  const p = saveProgress(goal, wallet, transactions, today)
  const target = goal.target_amount ?? 0
  const name = goal.name ?? ''

  const run = async (action: () => Promise<boolean>, then?: () => void) => {
    if (busy) return
    setBusy(true)
    const ok = await action()
    setBusy(false)
    if (ok) then?.()
  }

  if (p.state === 'walletGone') {
    return (
      <section aria-label={`เป้าเก็บเงิน ${name}`} className={`${CARD} border-amber-100 bg-amber-50`}>
        <Title name={name} />
        <p className="text-[13px] leading-relaxed text-amber-800">กระเป๋าของเป้านี้ถูกลบแล้ว เลือกกระเป๋าใหม่เพื่อเก็บต่อ หรือเลิกเป้านี้ก็ได้</p>
        <div className="flex gap-2">
          <button onClick={() => void run(() => endGoal(goal.id))} disabled={busy} className={OUTLINE}>
            เลิกเป้านี้
          </button>
          <button onClick={onRebind} className={SOLID}>
            เลือกกระเป๋าใหม่
          </button>
        </div>
      </section>
    )
  }

  if (p.state === 'reached') {
    return (
      <section aria-label={`เป้าเก็บเงิน ${name}`} className={`${CARD} border-emerald-100 bg-emerald-50`}>
        <div className="flex items-center gap-3">
          <Ring percent={100} />
          <div className="flex min-w-0 flex-col gap-0.5">
            <h2 className="flex items-center gap-1.5 text-[17px] leading-snug font-bold text-emerald-800">
              <PartyPopper size={18} aria-hidden /> ถึงเป้าแล้ว!
            </h2>
            <span className="text-[13px] leading-relaxed text-slate-700">
              เก็บ “{name}” ได้ {baht(p.saved)} ครบตามเป้า {baht(target)} เงินยังอยู่ในกระเป๋า “{wallet?.name}”
            </span>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => void run(() => completeGoal(goal.id), onNew)} disabled={busy} className={OUTLINE}>
            ตั้งเป้าใหม่
          </button>
          <button onClick={() => void run(() => completeGoal(goal.id))} disabled={busy} className={SOLID}>
            เสร็จ
          </button>
        </div>
      </section>
    )
  }

  const source = goal.account_id ? saveTransferSource(accounts, goal.account_id) : undefined
  const transfer = () => source && goal.account_id && openSheet({ kind: 'walletFlow', walletId: source.id, mode: 'xfer', toId: goal.account_id })
  return (
    <section aria-label={`เป้าเก็บเงิน ${name}`} className={`${CARD} border-slate-200 bg-white`}>
      <Title name={name} />
      <div className="flex items-center gap-4">
        <Ring percent={p.percent} />
        <dl className="flex min-w-0 flex-1 flex-col gap-1 text-[13px] text-slate-600">
          <Row label="เก็บได้แล้ว" value={baht(p.saved)} />
          <Row label="เป้า" value={baht(target)} />
          <Row label="ต้องเก็บเดือนละ" value={baht(p.needMonthly)} />
          <Row label="ถึงเป้าภายใน" value={monthYear(parseDay(goal.target_month))} />
        </dl>
      </div>
      {p.state === 'onTrack' && <p className="rounded-xl bg-emerald-50 px-3.5 py-2.5 text-[13px] font-semibold text-emerald-800">ตามแผนแล้ว</p>}
      {p.state === 'behind' && <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[13px] font-semibold text-amber-800">ยังขาดอีก {baht(p.gap)} เดือนนี้</p>}
      {p.state === 'overdue' && (
        <div className="flex items-center gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5">
          <p className="flex-1 text-[13px] font-semibold text-amber-800">เลยเดือนเป้ามาแล้ว · ยังขาด {baht(Math.max(0, target - p.saved))}</p>
          <button onClick={onEdit} className="h-9 shrink-0 rounded-lg border border-amber-200 bg-white px-3 text-[13px] font-semibold text-amber-800">
            ตั้งเดือนใหม่
          </button>
        </div>
      )}
      <ol aria-label="หลักไมล์" className="grid grid-cols-4 gap-1.5">
        {p.milestones.map((m) =>
          m.kind === 'percent' ? (
            <li
              key={m.percent}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-1 py-2 text-center ${m.passed ? 'bg-emerald-50 text-emerald-800' : m.near ? 'bg-indigo-50 text-indigo-800' : 'bg-slate-50 text-slate-500'}`}
            >
              <span className="text-sm font-bold">{m.percent}%</span>
              <span className="text-[11px]">{m.passed ? 'ผ่านแล้ว' : m.near ? 'ใกล้แล้ว' : baht(Math.ceil((target * m.percent) / 100))}</span>
            </li>
          ) : null,
        )}
      </ol>
      <div className="flex gap-2">
        <button onClick={onEdit} className={OUTLINE}>
          แก้เป้า
        </button>
        <button onClick={transfer} disabled={!source} className={SOLID}>
          <ArrowLeftRight size={16} aria-hidden /> โอนเข้าเป้านี้
        </button>
      </div>
    </section>
  )
}

function Title({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-2">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-emerald-100 text-emerald-700">
        <PiggyBank size={18} />
      </span>
      <h2 className="min-w-0 text-[17px] leading-snug font-bold break-words text-slate-900">{name}</h2>
    </div>
  )
}

const Row = ({ label, value }: { label: string; value: string }) => (
  <div className="flex items-baseline justify-between gap-2">
    <dt>{label}</dt>
    <dd className="font-semibold text-slate-900">{value}</dd>
  </div>
)

/** "เก็บได้ X%" in a ring. */
function Ring({ percent }: { percent: number }) {
  const r = 34
  const c = 2 * Math.PI * r
  return (
    <div className="relative grid size-[88px] shrink-0 place-items-center" role="img" aria-label={`เก็บได้ ${percent}%`}>
      <svg viewBox="0 0 80 80" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" className="stroke-slate-100" />
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" strokeLinecap="round" className="stroke-emerald-500" strokeDasharray={c} strokeDashoffset={c * (1 - percent / 100)} />
      </svg>
      <span className="flex flex-col items-center leading-tight">
        <span className="text-[10px] text-muted">เก็บได้</span>
        <span className="text-[17px] font-bold text-slate-900">{percent}%</span>
      </span>
    </div>
  )
}
