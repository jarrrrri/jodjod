# Phase 2: financial health tab

Uses `profiles.monthly_income`, `credit_cards.credit_limit` and the `CardView`
totals from `src/lib/calculators.ts`; no migration needed.

JJ-84: the tab lives inside "เป้าหมาย" (`src/features/goals/GoalsTab.tsx`). The
`health | debt` switch is built but hidden; set `SHOW_HEALTH_TAB = true` there
and render the G0 screen for `goalsTab === 'health'` to turn it on.
