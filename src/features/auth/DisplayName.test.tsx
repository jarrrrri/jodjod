import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Profile } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/profileService', () => ({ loadProfile: vi.fn(), setAiConsent: vi.fn(), setPayoffStrategy: vi.fn(), setDisplayName: vi.fn(async () => {}) }))
vi.stubGlobal('window', globalThis)

const { NameForm, NameRow } = await import('./DisplayName')
const { saveDisplayName, useData } = await import('../../store/data')
const { useUi } = await import('../../store/ui')
const { setDisplayName } = await import('../../services/profileService')

const noop = () => {}
const form = (draft: string, problem: 'empty' | 'failed' | null = null) =>
  renderToStaticMarkup(<NameForm draft={draft} problem={problem} saving={false} onChange={noop} onCancel={noop} onSave={noop} />)

describe('the name box', () => {
  it('shows the name with "แก้ไข", or that none is set with "ตั้งชื่อ"', () => {
    const named = renderToStaticMarkup(<NameRow name="ส้ม" onEdit={noop} />)
    expect(named).toContain('ส้ม')
    expect(named).toContain('แก้ไข')
    const unnamed = renderToStaticMarkup(<NameRow name={null} onEdit={noop} />)
    expect(unnamed).toMatch(/text-slate-400">ยังไม่ได้ตั้งชื่อ/)
    expect(unnamed).toContain('>ตั้งชื่อ<')
  })

  it('counts to 30 and shows no error at first', () => {
    const html = form('ส้ม')
    expect(html).toContain('3/30')
    expect(html).toContain('maxLength="30"')
    expect(html).not.toContain('role="alert"')
  })

  it('marks the field when empty, and shows a note when saving failed', () => {
    expect(form(' ', 'empty')).toMatch(/aria-invalid="true".*border-rose-500.*ใส่ชื่ออย่างน้อย 1 ตัวอักษร/)
    const failed = form('ส้ม', 'failed')
    expect(failed).toContain('บันทึกชื่อไม่สำเร็จ ลองใหม่อีกครั้ง')
    expect(failed).toContain('value="ส้ม"')
  })
})

describe('saveDisplayName', () => {
  const name = () => useData.getState().profile?.display_name
  beforeEach(() => {
    vi.mocked(setDisplayName).mockReset().mockResolvedValue(undefined)
    useData.setState({ profile: { id: 'u', display_name: 'เดิม' } as Profile, user: { id: 'u' } as never, status: 'ready' })
    useUi.setState({ toast: null })
  })

  it('shows the trimmed name at once and saves it', async () => {
    const saving = saveDisplayName('  ส้ม ')
    expect(name()).toBe('ส้ม')
    expect(await saving).toBe(true)
    expect(setDisplayName).toHaveBeenCalledWith('u', 'ส้ม')
  })

  it('puts the old name back when saving fails, without a toast', async () => {
    vi.spyOn(console, 'error').mockImplementationOnce(noop)
    vi.mocked(setDisplayName).mockRejectedValueOnce(new Error('offline'))
    expect(await saveDisplayName('ส้ม')).toBe(false)
    expect(name()).toBe('เดิม')
    expect(useUi.getState().toast).toBeNull()
  })

  it.each(['', '   ', 'NULL'])('does not save %j', async (text) => {
    expect(await saveDisplayName(text)).toBe(false)
    expect(setDisplayName).not.toHaveBeenCalled()
    expect(name()).toBe('เดิม')
  })
})
