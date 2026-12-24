// JJ-86: the savings goal screens S1–S3, the start action and the wallet delete warning. All data is made up.
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, Goal } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/accountService', () => ({ addAccount: vi.fn(async () => {}), updateAccount: vi.fn(async () => {}), listAccounts: vi.fn(async () => []) }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
vi.mock('../../services/goalService', () => ({ listGoals: vi.fn(async () => []), addGoal: vi.fn(async () => {}), updateGoal: vi.fn(async () => {}) }))
vi.stubGlobal('window', globalThis)

// On the server zustand reads each store's initial state. Read the state set by the test instead.
const { useSyncExternalStore } = React
const useLiveSnapshot: typeof useSyncExternalStore = (subscribe, getSnapshot) => useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
Object.assign(React, { useSyncExternalStore: useLiveSnapshot })
afterAll(() => Object.assign(React, { useSyncExternalStore }))

const { useData, recordWalletTransfer } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { GoalsTab } = await import('./GoalsTab')
const { SaveGoalSetup } = await import('./SaveGoalSetup')
const { GoalMonthList } = await import('./GoalMonthSelect')
const { startSaveGoal } = await import('./SaveGoalModel')
const { WalletDeleteSheet } = await import('../wallets/WalletDeleteSheet')
const { saveMonthChoices, saveProgress } = await import('../../lib/goals')
const { walletBalance } = await import('../../lib/wallets')
const goalService = await import('../../services/goalService')

const today = new Date(2026, 11, 24, 12)
const acc = (over: Partial<Account>): Account =>
  ({
    id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
    sort_order: 1, color: 0, show_in_chat: true, is_default: false, archived_at: null, created_at: '', ...over,
  }) as Account
const main = acc({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0, base_amount: 50000 })
const sv = acc({ id: 'sv', kind: 'save', type: 'ออมทรัพย์', name: 'เที่ยว', sort_order: 5, base_amount: 15000 })
const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g', user_id: 'u', kind: 'save', name: 'เที่ยว', target_amount: 60000, target_month: '2027-11-01', account_id: 'sv', start_date: '2026-12-24',
  start_amount: 15000, start_items: [], monthly_amount: 3750, status: 'active', completed_at: null, created_at: '', updated_at: '', ...over,
})
const card = { id: 'c1', user_id: 'u', bank_name: 'ธนาคารตัวอย่าง', card_name: 'บัตรทดลอง', last_four_digits: null, card_color: '#4f46e5', credit_limit: 50000, initial_balance: 30000, interest_rate: 16, statement_day: 5, due_day: 25, is_pinned: false, sort_order: 0, limit_group: null, created_at: '' }

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')
const render = () => text(renderToStaticMarkup(<GoalsTab />))

beforeEach(() => {
  vi.mocked(goalService.addGoal).mockReset().mockResolvedValue()
  vi.mocked(goalService.updateGoal).mockReset().mockResolvedValue()
  useUi.setState({ today, tab: 'goals', goalsTab: 'debt', sheets: [] })
  useData.setState({ accounts: [main, sv], transactions: [], cards: [], loans: [], installments: [], subscriptions: [], goals: [], profile: null, user: { id: 'u' } as never, status: 'ready' } as never)
})

describe('S1 and the way in', () => {
  it('no debt and no savings goal: S1 with the 4 ideas and the start button', () => {
    const html = render()
    for (const idea of ['เที่ยว', 'เงินสำรองฉุกเฉิน', 'ของชิ้นใหญ่', 'ตั้งเอง', 'ตั้งเป้าเก็บเงิน']) expect(html).toContain(idea)
    expect(html).not.toContain('หรือตั้งเป้าเก็บเงินควบคู่ไปด้วย')
  })

  it('with debt: the link under the debt goal; with a savings goal too, both goals show', () => {
    useData.setState({ cards: [card] } as never)
    expect(render()).toContain('หรือตั้งเป้าเก็บเงินควบคู่ไปด้วย')
    useData.setState({ goals: [goal()] })
    const html = render()
    expect(html).not.toContain('หรือตั้งเป้าเก็บเงินควบคู่ไปด้วย')
    expect(html).toContain('ตั้งเป้าปลดหนี้')
    expect(html).toContain('เก็บได้ 25%')
    expect(html.indexOf('ตั้งเป้าปลดหนี้')).toBeLessThan(html.indexOf('เก็บได้ 25%'))
  })
})

describe('S2', () => {
  const s2 = (props: Partial<React.ComponentProps<typeof SaveGoalSetup>> = {}) =>
    renderToStaticMarkup(<SaveGoalSetup mode="new" today={today} onClose={() => {}} {...props} />)

  it('"เที่ยว" fills the name, a new wallet named like it is the default, 12 months picked', () => {
    const html = s2({ name: 'เที่ยว' })
    expect(html).toContain('value="เที่ยว"')
    expect(html).toContain('maxLength="40"')
    expect(text(html)).toContain('สร้างกระเป๋าเงินเก็บใหม่ชื่อ “เที่ยว”')
    expect(text(html)).toContain('พฤศจิกายน 2570 · 12 เดือน')
    // Free savings wallets with their balance; the start waits for an amount.
    expect(text(html)).toContain('฿15,000')
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>เริ่มเป้าเก็บเงิน/)
  })

  it('the month field is an in-app dropdown, closed, named by its label and value (JJ-111)', () => {
    const html = s2()
    expect(html).not.toContain('<select')
    expect(html).not.toContain('role="listbox"')
    const [, id] = html.match(/<button[^>]* id="([^"]+)"[^>]*aria-haspopup="listbox"/) ?? []
    expect(html).toContain(`aria-expanded="false" aria-labelledby="${id}-label ${id}"`)
    expect(html).toContain(`<label id="${id}-label" for="${id}"`)
  })

  it('the month list: one option per month, only the picked one selected and in the tab order (JJ-111)', () => {
    const options = saveMonthChoices(today)
    const html = renderToStaticMarkup(<GoalMonthList labelId="m" options={options} value="2027-11-01" onPick={() => {}} />)
    expect(html).toContain('role="listbox" aria-labelledby="m"')
    const rows = [...html.matchAll(/role="option" aria-selected="(true|false)" tabindex="(-?\d)"[^>]*>([^<]*)</g)]
    expect(rows).toHaveLength(options.length)
    expect(rows[0][3]).toBe('มกราคม 2570 · 2 เดือน')
    expect(rows.filter((r) => r[1] === 'true').map((r) => [r[2], r[3]])).toEqual([['0', 'พฤศจิกายน 2570 · 12 เดือน']])
  })

  it('edit: the goal keeps its own month, also when that is this month (JJ-111)', () => {
    expect(text(s2({ mode: 'edit', goal: goal({ target_month: '2027-05-01' }) }))).toContain('พฤษภาคม 2570 · 6 เดือน')
    expect(text(s2({ mode: 'edit', goal: goal({ target_month: '2026-12-01' }) }))).toContain('ธันวาคม 2569 · 1 เดือน')
  })

  it('wallets linked to an active goal are not offered', () => {
    useData.setState({ goals: [goal()] })
    expect(text(s2())).not.toContain('฿15,000')
  })

  it('edit: the stored amount is shown with commas, like every money field (JJ-110)', () => {
    expect(s2({ mode: 'edit', goal: goal() })).toContain('value="60,000.00"')
  })

  it('edit: no wallet field, the live monthly from the wallet now; the start stays', () => {
    const html = text(s2({ mode: 'edit', goal: goal() }))
    expect(html).not.toContain('เก็บไว้ในกระเป๋าไหน')
    expect(html).toContain('ต้องเก็บเดือนละ ฿3,750')
  })

  it('edit: a target at or below the wallet balance blocks saving', () => {
    const html = s2({ mode: 'edit', goal: goal({ target_amount: 15000 }) })
    expect(text(html)).toContain('กระเป๋านี้มียอดถึงเป้าแล้ว')
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>บันทึก/)
  })

  it('choosing a new wallet: only the wallet field', () => {
    const html = text(s2({ mode: 'wallet', goal: goal({ account_id: null }) }))
    expect(html).toContain('เก็บไว้ในกระเป๋าไหน')
    expect(html).not.toContain('ชื่อเป้า')
    expect(html).toContain('ต้องเก็บเดือนละ ฿5,000') // 60,000 over Dec 2026 – Nov 2027 (12 months) from a new wallet
  })
})

describe('startSaveGoal', () => {
  it('with a new wallet: adds a save wallet named like the goal at 0 and links the goal to it', async () => {
    const done = await startSaveGoal({ name: 'เที่ยว', target: 60000, targetMonth: '2027-11-01', walletId: null, balance: 0, today })
    expect(done.ok).toBe(true)
    const added = useData.getState().accounts.find((a) => a.id === done.walletId)
    expect(added).toMatchObject({ kind: 'save', name: 'เที่ยว', base_amount: 0 })
    expect(useData.getState().goals).toEqual([expect.objectContaining({ kind: 'save', account_id: done.walletId, start_amount: 0, monthly_amount: 5000, status: 'active' })])
  })

  it('with an existing wallet holding 12,000: ฿4,000 a month, no wallet added', async () => {
    useData.setState({ accounts: [main, { ...sv, base_amount: 12000 }] })
    const done = await startSaveGoal({ name: 'เที่ยว', target: 60000, targetMonth: '2027-11-01', walletId: 'sv', balance: 12000, today })
    expect(done).toEqual({ ok: true, walletId: 'sv' })
    expect(useData.getState().accounts).toHaveLength(2)
    expect(useData.getState().goals[0]).toMatchObject({ account_id: 'sv', start_amount: 12000, monthly_amount: 4000 })
  })

  it('goal fails after the wallet was added: the wallet stays, no goal, the toast asks to try again', async () => {
    vi.mocked(goalService.addGoal).mockRejectedValueOnce(new Error('offline'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const done = await startSaveGoal({ name: 'ฉุกเฉิน', target: 30000, targetMonth: '2027-11-01', walletId: null, balance: 0, today })
    expect(done.ok).toBe(false)
    expect(useData.getState().accounts.some((a) => a.id === done.walletId && a.name === 'ฉุกเฉิน')).toBe(true)
    expect(useData.getState().goals).toEqual([])
    expect(useUi.getState().toast).toContain('ลองกดอีกครั้ง')
  })

  it('choosing a new wallet after the old was deleted: start resets to that wallet today', async () => {
    useData.setState({ goals: [goal({ account_id: null, start_date: '2026-06-01' })] })
    const done = await startSaveGoal({ goal: useData.getState().goals[0], walletId: 'sv', balance: 15000, today })
    expect(done.ok).toBe(true)
    expect(useData.getState().goals[0]).toMatchObject({ account_id: 'sv', start_date: '2026-12-24', start_amount: 15000, monthly_amount: 3750 })
  })
})

describe('S3', () => {
  it('15,000 of 60,000: 25% and the same balance as the wallet row', () => {
    useData.setState({ goals: [goal()] })
    const html = render()
    expect(html).toContain('เก็บได้ 25%')
    expect(html).toContain(`เก็บได้แล้ว ${'฿15,000'}`)
    expect(walletBalance(sv, [])).toBe(15000)
    expect(html).toContain('ถึงเป้าภายใน พฤศจิกายน 2570')
    expect(html).toContain('ตามแผนแล้ว')
    expect(html).toMatch(/25% ผ่านแล้ว 50% ใกล้แล้ว/)
    expect(html).toContain('โอนเข้าเป้านี้')
  })

  it('a 5,000 transfer in moves the ring and the wallet row to 20,000', async () => {
    useData.setState({ goals: [goal()] })
    await recordWalletTransfer('main', 'sv', 5000)
    const { accounts, transactions } = useData.getState()
    const wallet = accounts.find((a) => a.id === 'sv')!
    expect(walletBalance(wallet, transactions)).toBe(20000)
    expect(saveProgress(goal(), wallet, transactions, today).saved).toBe(20000)
    expect(render()).toContain('เก็บได้แล้ว ฿20,000')
  })

  it('behind after a withdrawal: amber gap, the 25% milestone back to not passed, no red or blame', () => {
    useData.setState({ goals: [goal({ start_date: '2026-10-01' })], accounts: [main, { ...sv, base_amount: 10000 }] })
    const markup = renderToStaticMarkup(<GoalsTab />)
    const html = text(markup)
    expect(html).toContain('เก็บได้ 16%')
    expect(html).toMatch(/ยังขาดอีก ฿[\d,]+ เดือนนี้/)
    expect(html).toMatch(/25% ใกล้แล้ว/)
    expect(markup).not.toMatch(/(red|rose)-\d/)
    expect(html).not.toMatch(/ไม่ทำตาม|ล้มเหลว|ผิดแผน/)
  })

  it('overdue: amber line with what is missing and "ตั้งเดือนใหม่"', () => {
    useData.setState({ goals: [goal({ target_month: '2026-11-01', start_date: '2026-01-01' })] })
    const html = render()
    expect(html).toContain('เลยเดือนเป้ามาแล้ว · ยังขาด ฿45,000')
    expect(html).toContain('ตั้งเดือนใหม่')
  })

  it('reached: 100%, the celebration, "ตั้งเป้าใหม่" and "เสร็จ"', () => {
    useData.setState({ goals: [goal()], accounts: [main, { ...sv, base_amount: 60000 }] })
    const html = render()
    expect(html).toContain('เก็บได้ 100%')
    expect(html).toContain('ถึงเป้าแล้ว!')
    expect(html).toContain('ตั้งเป้าใหม่')
    expect(html).toContain('เสร็จ')
  })

  it('wallet gone: the copy and both choices', () => {
    useData.setState({ goals: [goal()], accounts: [main, { ...sv, archived_at: '2026-12-24T00:00:00Z' } as Account] })
    const html = render()
    expect(html).toContain('กระเป๋าของเป้านี้ถูกลบแล้ว')
    expect(html).toContain('เลือกกระเป๋าใหม่')
    expect(html).toContain('เลิกเป้านี้')
  })
})

describe('wallet delete sheet', () => {
  it('warns when the wallet is linked to the savings goal, and only then', () => {
    useData.setState({ goals: [goal()] })
    expect(text(renderToStaticMarkup(<WalletDeleteSheet walletId="sv" />))).toContain('กระเป๋านี้ผูกกับเป้า “เที่ยว” อยู่')
    expect(text(renderToStaticMarkup(<WalletDeleteSheet walletId="main" />))).not.toContain('ผูกกับเป้า')
  })
})
