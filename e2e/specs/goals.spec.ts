import { test } from '../support/fixtures'
import { seed, TODAY_24_DEC } from '../support/seed'

// Fake data of the JJ-84 / JJ-85 flows: today 24 Dec 2569, a card owing ฿30,000, a personal loan with ฿70,000 left.
// SG-* (savings goal, JJ-86) is not automated: JJ-138 rewrites it as a target on a savings wallet.
const card = () => seed.card({ id: 'card-goal', card_name: 'บัตรเป้าทดสอบ', initial_balance: 30000, credit_limit: 50000 })
const loan = () => seed.loan({ id: 'loan-goal', name: 'สินเชื่อเป้าทดสอบ', base_balance: 70000, monthly_amount: 5000, total_months: 24 })
const withDebt = () => seed.store({ credit_cards: [card()], loans: [loan()] })

test.describe('goals', () => {
  test('DG-1 the bottom bar has four tabs including เป้าหมาย @goals @smoke', async ({ app, nav }) => {
    await app.open(withDebt(), { today: TODAY_24_DEC })
    await nav.expectAllTabs()
    await nav.toGoals()
  })

  test('DG-2 เป้าหมาย shows the debt total, "ตั้งเป้าปลดหนี้" and the payoff plan @goals @smoke', async ({ app, goals }) => {
    await app.open(withDebt(), { today: TODAY_24_DEC })
    await goals.open()
    await goals.expectStart(2, '฿100,000')
  })

  test('DG-3 the choice screen lists 12 / 24 / 36 months with the monthly amount @goals', async ({ app, goals }) => {
    await app.open(withDebt(), { today: TODAY_24_DEC })
    await goals.open()
    await goals.startGoal()
    await goals.expectChoices([
      { label: 'ภายใน 12 เดือน', end: 'พ.ย. 70', monthly: '฿8,334' },
      { label: 'ภายใน 24 เดือน', end: 'พ.ย. 71', monthly: '฿4,167' },
      { label: 'ภายใน 36 เดือน', end: 'พ.ย. 72', monthly: '฿2,778' },
    ])
  })

  test('DG-5 starting a 12 month goal shows the progress card @goals', async ({ app, goals }) => {
    await app.open(withDebt(), { today: TODAY_24_DEC })
    await goals.open()
    await goals.startGoal()
    await goals.pick('ภายใน 12 เดือน')
    await goals.confirm()
    await goals.expectGoalSet('พ.ย. 70')
  })

  test('GP-1 a fresh debt goal shows 0%, the plan for this month, milestones and the payoff order @goals @smoke', async ({ app, goals }) => {
    const c = card()
    const l = loan()
    await app.open(seed.store({ credit_cards: [c], loans: [l], goals: [seed.debtGoal(c.id, l.id)] }), { today: TODAY_24_DEC })
    await goals.open()
    await goals.expectFreshProgress({ month: 'พ.ค. 70', monthly: '฿16,667', total: '฿100,000', first: c.card_name, second: l.name })
    await goals.expectOrder([
      { name: c.card_name, left: '฿30,000' },
      { name: l.name, left: '฿70,000' },
    ])
  })

  test('GP-9 ending the goal brings back "ตั้งเป้าปลดหนี้" and the plan @goals', async ({ app, goals }) => {
    const c = card()
    const l = loan()
    await app.open(seed.store({ credit_cards: [c], loans: [l], goals: [seed.debtGoal(c.id, l.id)] }), { today: TODAY_24_DEC })
    await goals.open()
    await goals.endGoal()
    await goals.expectNoGoal()
  })
})
