import { useState } from 'react'
import { round2 } from '../../lib/calculators'
import { debtPaymentsByMonth, debtProgress, debtStartItems, debtTotal, newCardSpending } from '../../lib/goals'
import { activeGoal, useCardViews, useData, useLoanViews } from '../../store/data'
import { useUi, type GoalsTab as GoalsTabId } from '../../store/ui'
import { AccountButton } from '../auth/Account'
import { DebtSummary, PayoffPlan } from '../cards-and-debt/CardsTab'
import { DebtGoalOrder, DebtGoalProgress } from './DebtGoalProgress'
import { DebtGoalSetup } from './DebtGoalSetup'
import { DebtGoalStart } from './DebtGoalStart'
import { SaveGoalProgress } from './SaveGoalProgress'
import { SaveGoalSetup, type SaveSetupMode } from './SaveGoalSetup'
import { SaveGoalLink, SaveGoalStart } from './SaveGoalStart'

/** JJ-06 turns this on: the switch shows and "สุขภาพการเงิน" (G0) becomes a tab. */
export const SHOW_HEALTH_TAB = false

const TABS: { id: GoalsTabId; label: string }[] = [
  { id: 'health', label: 'สุขภาพการเงิน' },
  { id: 'debt', label: 'หนี้ & แผน' },
]

/** "เป้าหมาย": financial health (hidden for now) and the debt goal with its plan. */
export function GoalsTab() {
  const picked = useUi((s) => s.goalsTab)
  const tabs = TABS.filter((t) => SHOW_HEALTH_TAB || t.id !== 'health')
  const tab = tabs.find((t) => t.id === picked) ?? tabs[tabs.length - 1]

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-6">
      <header className="flex items-center gap-2 px-5 pt-[18px]">
        <h1 className="flex-1 text-[22px] leading-tight font-bold">เป้าหมาย</h1>
        <AccountButton />
      </header>
      {tabs.length > 1 && (
        <div role="tablist" aria-label="เป้าหมาย" className="mx-4 mt-3 grid grid-cols-2 gap-1 rounded-[14px] bg-slate-200 p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab.id === t.id}
              onClick={() => useUi.setState({ goalsTab: t.id })}
              className={`flex h-10 items-center justify-center rounded-[10px] text-[13px] whitespace-nowrap ${tab.id === t.id ? 'bg-white font-bold text-slate-900 shadow-sm' : 'font-medium text-slate-600'}`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      {tab.id === 'debt' && <DebtPlan />}
    </div>
  )
}

/**
 * "หนี้ & แผน": G1 (or G3 with an active debt goal, JJ-85), then the savings goal (S3, or the way into S2),
 * then the debt summary and payoff order. No debt and no debt goal: only the savings part (S1 or S3).
 */
function DebtPlan() {
  const cards = useCardViews()
  const loans = useLoanViews()
  const goals = useData((s) => s.goals)
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  const [setting, setSetting] = useState(false)
  const [saveSetup, setSaveSetup] = useState<{ mode: SaveSetupMode; name?: string } | null>(null)
  const saveGoal = activeGoal(goals, 'save')
  const goal = activeGoal(goals, 'debt')
  const total = debtTotal(cards, loans)
  const items = debtStartItems(cards, loans)

  if (setting) {
    const { average3 } = debtPaymentsByMonth(transactions, today)
    return <DebtGoalSetup total={total} items={items} average3={average3} today={today} goal={goal} onClose={() => setSetting(false)} />
  }
  // Edit and "เลือกกระเป๋าใหม่" need the goal; it may have ended meanwhile.
  if (saveSetup && (saveSetup.mode === 'new' || saveGoal)) {
    return <SaveGoalSetup mode={saveSetup.mode} name={saveSetup.name} today={today} goal={saveGoal} onClose={() => setSaveSetup(null)} />
  }
  const startSave = (name = '') => setSaveSetup({ mode: 'new', name })
  const save = saveGoal && (
    <SaveGoalProgress goal={saveGoal} onEdit={() => setSaveSetup({ mode: 'edit' })} onRebind={() => setSaveSetup({ mode: 'wallet' })} onNew={() => startSave()} />
  )
  if (!goal && total <= 0) return save || <SaveGoalStart onPick={startSave} />
  const due = round2(cards.reduce((n, c) => n + c.remaining, 0) + loans.reduce((n, l) => n + l.due, 0))
  if (goal) {
    const progress = debtProgress(goal, cards, loans, transactions, today)
    return (
      <>
        <DebtGoalProgress goal={goal} progress={progress} spent={newCardSpending(goal, progress.items, transactions)} onEdit={() => setSetting(true)} onSaveNext={saveGoal ? undefined : () => startSave()} />
        {save || <SaveGoalLink onClick={() => startSave()} />}
        <DebtSummary cards={cards} loans={loans} due={due} />
        <DebtGoalOrder goal={goal} progress={progress} loans={loans} />
      </>
    )
  }
  return (
    <>
      <DebtGoalStart total={total} itemCount={items.length} onSet={() => setSetting(true)} />
      {save || <SaveGoalLink onClick={() => startSave()} />}
      <DebtSummary cards={cards} loans={loans} due={due} />
      <PayoffPlan cards={cards} loans={loans} />
    </>
  )
}
