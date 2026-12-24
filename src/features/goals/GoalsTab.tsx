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

/** "หนี้ & แผน": G1 and the payoff order without a goal; G3 with an active debt goal (JJ-85). */
function DebtPlan() {
  const cards = useCardViews()
  const loans = useLoanViews()
  const goals = useData((s) => s.goals)
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  const [setting, setSetting] = useState(false)
  const goal = activeGoal(goals, 'debt')
  const total = debtTotal(cards, loans)
  const items = debtStartItems(cards, loans)

  if (setting) {
    const { average3 } = debtPaymentsByMonth(transactions, today)
    return <DebtGoalSetup total={total} items={items} average3={average3} today={today} goal={goal} onClose={() => setSetting(false)} />
  }
  if (!goal && total <= 0) {
    // S1 replaces this with JJ-86.
    return <p className="mx-4 mt-3 rounded-[20px] border border-slate-200 bg-white p-5 text-center text-[13px] text-muted">ไม่มีหนี้คงค้าง</p>
  }
  const due = round2(cards.reduce((n, c) => n + c.remaining, 0) + loans.reduce((n, l) => n + l.due, 0))
  if (goal) {
    const progress = debtProgress(goal, cards, loans, transactions, today)
    return (
      <>
        <DebtGoalProgress goal={goal} progress={progress} spent={newCardSpending(goal, progress.items, transactions)} onEdit={() => setSetting(true)} />
        <DebtSummary cards={cards} loans={loans} due={due} />
        <DebtGoalOrder goal={goal} progress={progress} loans={loans} />
      </>
    )
  }
  return (
    <>
      <DebtGoalStart total={total} itemCount={items.length} onSet={() => setSetting(true)} />
      <DebtSummary cards={cards} loans={loans} due={due} />
      <PayoffPlan cards={cards} loans={loans} />
    </>
  )
}
