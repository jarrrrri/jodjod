import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Slip } from './readSlip'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('./readSlip', () => ({ readSlip: vi.fn() }))
vi.stubGlobal('window', globalThis)

const { readSlip } = await import('./readSlip')
const { readSlipFile } = await import('./readSlipFile')
const { useUi } = await import('../../store/ui')
const { useData } = await import('../../store/data')

// Made-up slips and file.
const day = new Date(2026, 11, 22, 14, 5)
const clean = { amount: 350, date: day, ref: 'demo:0001' } as Slip
const file = new File(['x'], 'slip.png')
const read = vi.mocked(readSlip)
const attach = { kind: 'attach' } as const

beforeEach(() => {
  read.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  useUi.setState({ sheets: [attach], slipProgress: null })
  useData.setState({ cards: [], transactions: [] })
})

describe('readSlipFile', () => {
  it('returns clean and leaves the sheets alone for a slip that can be saved from the sheet', async () => {
    read.mockResolvedValue(clean)
    const result = await readSlipFile(file)
    expect(result).toEqual({ kind: 'clean', slip: clean })
    expect(useUi.getState().sheets).toEqual([attach])
    expect(useUi.getState().slipProgress).toBeNull()
  })

  it('opens the full form in place of the attach sheet when the amount is missing', async () => {
    const slip = { date: day, ref: 'demo:0002' } as Slip
    read.mockResolvedValue(slip)
    expect(await readSlipFile(file)).toEqual({ kind: 'form' })
    expect(useUi.getState().sheets).toEqual([{ kind: 'tx', slip, date: day }])
    expect(useUi.getState().slipProgress).toBeNull()
  })

  it('opens the form for a slip already saved, and keeps the sheets below the attach sheet', async () => {
    useData.setState({ transactions: [{ metadata: { slip: { ref: 'demo:0001' } } } as never] })
    useUi.setState({ sheets: [{ kind: 'sortCards' }, attach] })
    read.mockResolvedValue(clean)
    expect(await readSlipFile(file)).toEqual({ kind: 'form' })
    expect(useUi.getState().sheets).toEqual([{ kind: 'sortCards' }, { kind: 'tx', slip: clean, date: day }])
  })

  it('uses today for the form date when the slip has no date', async () => {
    const slip = { amount: 50 } as Slip
    read.mockResolvedValue(slip)
    expect((await readSlipFile(file)).kind).toBe('form')
    const top = useUi.getState().sheets.at(-1)
    expect(top).toMatchObject({ kind: 'tx', slip })
    expect(top && 'date' in top && top.date instanceof Date).toBe(true)
  })

  it('returns error when the picture cannot be read, and changes no sheet', async () => {
    read.mockRejectedValue(new Error('bad picture'))
    expect(await readSlipFile(file)).toEqual({ kind: 'error' })
    expect(useUi.getState().sheets).toEqual([attach])
    expect(useUi.getState().slipProgress).toBeNull()
  })

  it('returns cancelled when the sheet was closed while reading', async () => {
    read.mockImplementation(async () => {
      useUi.setState({ sheets: [] })
      return clean
    })
    expect(await readSlipFile(file)).toEqual({ kind: 'cancelled' })
    expect(useUi.getState().sheets).toEqual([])
    expect(useUi.getState().slipProgress).toBeNull()
  })

  it('returns cancelled, and does not open the form, when another sheet replaced the top one', async () => {
    read.mockImplementation(async () => {
      useUi.setState({ sheets: [{ kind: 'account' }] })
      return { date: day } as Slip
    })
    expect(await readSlipFile(file)).toEqual({ kind: 'cancelled' })
    expect(useUi.getState().sheets).toEqual([{ kind: 'account' }])
  })

  it('returns cancelled when another sheet opened over the attach sheet', async () => {
    read.mockImplementation(async () => {
      useUi.setState((s) => ({ sheets: [...s.sheets, { kind: 'account' }] }))
      return clean
    })
    expect(await readSlipFile(file)).toEqual({ kind: 'cancelled' })
    expect(useUi.getState().sheets).toEqual([attach, { kind: 'account' }])
  })

  it('returns cancelled, not error, when reading fails after the sheet was closed', async () => {
    read.mockImplementation(async () => {
      useUi.setState({ sheets: [] })
      throw new Error('bad picture')
    })
    expect(await readSlipFile(file)).toEqual({ kind: 'cancelled' })
    expect(useUi.getState().slipProgress).toBeNull()
  })

  it('returns cancelled when no sheet was open to begin with', async () => {
    useUi.setState({ sheets: [] })
    read.mockResolvedValue(clean)
    expect(await readSlipFile(file)).toEqual({ kind: 'cancelled' })
    expect(useUi.getState().sheets).toEqual([])
  })

  it('shows progress from 0 while reading, follows the callback, and clears it after', async () => {
    const seen: (number | null)[] = []
    read.mockImplementation(async (_file, onProgress) => {
      seen.push(useUi.getState().slipProgress)
      onProgress(40)
      seen.push(useUi.getState().slipProgress)
      onProgress(100)
      seen.push(useUi.getState().slipProgress)
      return clean
    })
    await readSlipFile(file)
    expect(seen).toEqual([0, 40, 100])
    expect(useUi.getState().slipProgress).toBeNull()
  })

  it('clears progress after an error too', async () => {
    read.mockImplementation(async (_file, onProgress) => {
      onProgress(55)
      throw new Error('bad picture')
    })
    await readSlipFile(file)
    expect(useUi.getState().slipProgress).toBeNull()
  })
})
