import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Demo mode, with a fake localStorage. All data is made up.
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
const memory = new Map<string, string>()
vi.stubGlobal('window', globalThis)
vi.stubGlobal('localStorage', {
  getItem: (k: string) => memory.get(k) ?? null,
  setItem: (k: string, v: string) => void memory.set(k, v),
  removeItem: (k: string) => void memory.delete(k),
})

const { AccountDeleted, DeleteAccountView } = await import('./DeleteAccount')
const { deleteAccount } = await import('../../services/authService')
const { db } = await import('../../lib/db')

const noop = () => {}
const render = (over: Partial<Parameters<typeof DeleteAccountView>[0]> = {}) =>
  renderToStaticMarkup(<DeleteAccountView email="demo@example.com" agreed={false} busy={false} problem={null} onAgree={noop} onCancel={noop} onDelete={noop} {...over} />)
const deleteButton = (html: string) => /<button[^>]*>(ลบบัญชีถาวร|กำลังลบ…)<\/button>/.exec(html)![0]

/** Presses the delete button as the page would. */
function press(props: { agreed: boolean; busy: boolean }) {
  const onDelete = vi.fn()
  const find = (node: unknown): { props: Record<string, unknown> } | undefined => {
    if (Array.isArray(node)) return node.map(find).find(Boolean)
    const el = node as { props?: Record<string, unknown> } | null
    if (!el?.props) return undefined
    return 'aria-busy' in el.props ? (el as { props: Record<string, unknown> }) : find(el.props.children)
  }
  const button = find(DeleteAccountView({ email: '', problem: null, onAgree: noop, onCancel: noop, onDelete, ...props }))!
  ;(button.props.onClick as () => void)()
  return onDelete
}

describe('the delete dialog', () => {
  it('is an alert dialog that names the account and the 6 kinds of data', () => {
    const html = render()
    expect(html).toContain('role="alertdialog"')
    expect(html).toContain('ข้อมูลทั้งหมดของ demo@example.com จะถูกลบถาวร')
    expect(html.match(/<li /g)).toHaveLength(6)
  })

  it('keeps the delete button off until the box is ticked, and while deleting', () => {
    expect(deleteButton(render())).toMatch(/aria-disabled="true".*bg-slate-200/)
    expect(deleteButton(render({ agreed: true }))).toMatch(/aria-disabled="false".*bg-rose-600/)
    expect(deleteButton(render({ agreed: true, busy: true }))).toMatch(/aria-disabled="true".*กำลังลบ…/)
    expect(press({ agreed: false, busy: false })).not.toHaveBeenCalled()
    expect(press({ agreed: true, busy: true })).not.toHaveBeenCalled()
    expect(press({ agreed: true, busy: false })).toHaveBeenCalledOnce()
  })

  it('says what went wrong, and only says nothing was deleted when that is known', () => {
    expect(render({ problem: 'failed' })).toContain('ลบบัญชีไม่สำเร็จ ลองใหม่อีกครั้ง ข้อมูลยังไม่ถูกลบ')
    expect(render({ problem: 'login' })).toContain('เข้าสู่ระบบใหม่ก่อน')
    expect(render({ problem: 'unknown' })).not.toContain('ข้อมูลยังไม่ถูกลบ')
  })

  it('ends on a page that names the deleted account', () => {
    expect(renderToStaticMarkup(<AccountDeleted email="demo@example.com" />)).toMatch(/ลบบัญชีเรียบร้อยแล้ว.*demo@example\.com.*กลับหน้าแรก/)
  })
})

describe('deleting in demo mode', () => {
  const TABLES = ['profiles', 'accounts', 'loans', 'categories', 'credit_cards', 'installments', 'subscriptions', 'transactions'] as const
  beforeEach(() => memory.clear())

  it('empties every table and what the chat kept, but not another user\'s choice', async () => {
    memory.set('jodjai:demo', JSON.stringify(Object.fromEntries(TABLES.map((t) => [t, [{ id: `old-${t}` }]]))))
    memory.set('jodjai:chat-wallet:demo', 'w1')
    memory.set('jodjai:chat-wallet:other', 'w2')
    memory.set('jodjai:recurring-declined', '["x"]')
    expect(await deleteAccount('demo')).toBe('deleted')
    expect([...memory.keys()]).toEqual(['jodjai:chat-wallet:other'])
    for (const t of TABLES) expect((await db.list(t)).some((r) => r.id === `old-${t}`)).toBe(false)
  })
})
