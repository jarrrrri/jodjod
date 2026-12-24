// JJ-83: goal actions are optimistic, roll back on a failed save, and a new goal ends the active
// one of the same kind before it is inserted. All data is made up.
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Goal } from '../types/database'

vi.mock('../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../services/goalService', () => ({ listGoals: vi.fn(async () => []), addGoal: vi.fn(), updateGoal: vi.fn() }))
vi.stubGlobal('window', globalThis)

const { createGoal, endGoal, completeGoal, updateGoal, activeGoal, useData } = await import('./data')
const service = await import('../services/goalService')

const goal = (over: Partial<Goal> = {}): Goal => ({
  id: 'g1', user_id: 'u', kind: 'debt', name: null, target_amount: null, target_month: '2027-05-01', account_id: null,
  start_date: '2026-12-24', start_amount: 60000, start_items: [], monthly_amount: 10000, status: 'active', completed_at: null,
  created_at: '', updated_at: '', ...over,
})
const input = { kind: 'debt' as const, name: null, target_amount: null, target_month: '2027-08-01', account_id: null, start_date: '2026-12-24', start_amount: 60000, start_items: [], monthly_amount: 6667 }

beforeEach(() => {
  vi.mocked(service.addGoal).mockReset().mockResolvedValue()
  vi.mocked(service.updateGoal).mockReset().mockResolvedValue()
  useData.setState({ goals: [], user: { id: 'u', name: 'ทดสอบ' } as never })
})

describe('goal actions', () => {
  it('creates an active goal', async () => {
    expect(await createGoal(input)).toBe(true)
    const g = activeGoal(useData.getState().goals, 'debt')
    expect(g).toMatchObject({ status: 'active', target_month: '2027-08-01', completed_at: null })
    expect(service.addGoal).toHaveBeenCalledWith(expect.objectContaining({ id: g!.id, status: 'active' }))
  })

  it('ends the active goal of the same kind first, then inserts', async () => {
    const order: string[] = []
    vi.mocked(service.updateGoal).mockImplementation(async (_id, patch) => void order.push(`update:${patch.status}`))
    vi.mocked(service.addGoal).mockImplementation(async () => void order.push('insert'))
    useData.setState({ goals: [goal(), goal({ id: 's1', kind: 'save', name: 'เที่ยว', target_amount: 50000 })] })
    expect(await createGoal(input)).toBe(true)
    expect(order).toEqual(['update:ended', 'insert'])
    const goals = useData.getState().goals
    expect(goals.find((g) => g.id === 'g1')?.status).toBe('ended')
    expect(goals.find((g) => g.id === 's1')?.status).toBe('active')
    expect(goals.filter((g) => g.kind === 'debt' && g.status === 'active')).toHaveLength(1)
  })

  it('does not insert when ending the old goal fails', async () => {
    vi.mocked(service.updateGoal).mockRejectedValue(new Error('offline'))
    useData.setState({ goals: [goal()] })
    expect(await createGoal(input)).toBe(false)
    expect(service.addGoal).not.toHaveBeenCalled()
    expect(useData.getState().goals).toEqual([goal()])
  })

  it('brings the old goal back when the new one fails to save', async () => {
    vi.mocked(service.addGoal).mockRejectedValue(new Error('offline'))
    useData.setState({ goals: [goal()] })
    expect(await createGoal(input)).toBe(false)
    expect(vi.mocked(service.updateGoal).mock.calls.map((c) => c[1].status)).toEqual(['ended', 'active'])
    expect(useData.getState().goals).toHaveLength(1)
    expect(useData.getState().goals[0]).toMatchObject({ id: 'g1', status: 'active' })
  })

  it('rolls back a failed insert', async () => {
    vi.mocked(service.addGoal).mockRejectedValue(new Error('offline'))
    expect(await createGoal(input)).toBe(false)
    expect(useData.getState().goals).toEqual([])
  })

  it('endGoal, completeGoal and updateGoal patch the goal and roll back on failure', async () => {
    useData.setState({ goals: [goal()] })
    expect(await updateGoal('g1', { target_month: '2027-11-01' })).toBe(true)
    expect(service.updateGoal).toHaveBeenLastCalledWith('g1', { target_month: '2027-11-01' })
    expect(await completeGoal('g1')).toBe(true)
    expect(useData.getState().goals[0]).toMatchObject({ status: 'done', target_month: '2027-11-01' })
    expect(useData.getState().goals[0].completed_at).not.toBeNull()

    useData.setState({ goals: [goal()] })
    vi.mocked(service.updateGoal).mockRejectedValue(new Error('offline'))
    expect(await endGoal('g1')).toBe(false)
    expect(useData.getState().goals[0]).toEqual(goal())
  })

  it('an unknown goal is not saved', async () => {
    expect(await endGoal('nope')).toBe(false)
    expect(service.updateGoal).not.toHaveBeenCalled()
  })
})
