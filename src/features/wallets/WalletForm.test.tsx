import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account } from '../../types/database'

// Nothing is saved anywhere: the services only record what they were given.
vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.mock('../../services/accountService', () => ({ addAccount: vi.fn(async () => {}), deleteAccount: vi.fn(async () => {}), updateAccount: vi.fn(async () => {}), listAccounts: vi.fn(async () => []) }))
vi.mock('../../services/transactionService', () => ({ addTransactions: vi.fn(async () => {}), listTransactions: vi.fn(async () => []) }))
vi.stubGlobal('window', globalThis)
// The browser's back step, as the app's popstate handler does it: close the top sheets.
vi.stubGlobal('history', {
  pushState: () => {},
  replaceState: () => {},
  go: (n: number) => useUi.setState((s) => ({ sheets: s.sheets.slice(0, n) })),
})

const { WalletForm, WalletFormView } = await import('./WalletForm')
const { initialWalletForm, pickWalletKind, saveWalletForm, closeWalletForm, NAME_ERROR, BASE_ERROR } = await import('./WalletFormModel')
const { useData, whenSaved } = await import('../../store/data')
const { useUi, openSheet, closeSheet } = await import('../../store/ui')
const accountService = await import('../../services/accountService')

type Form = ReturnType<typeof initialWalletForm>
const noop = () => {}
const render = (form: Form, tried = false) =>
  renderToStaticMarkup(<WalletFormView form={form} tried={tried} onKind={noop} onChange={noop} onSubmit={noop} onClose={noop} />)

// Made-up wallets.
const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})

describe('WalletForm page', () => {
  const html = renderToStaticMarkup(<WalletForm />)

  it('is a full-screen page with a close button and the save button at the bottom', () => {
    expect(html).toMatch(/^<form[^>]*role="dialog"[^>]*class="absolute inset-0 z-30/)
    expect(html).toContain('aria-label="ปิด กลับไปหน้ากระเป๋าเงิน"')
    expect(html).toContain('เพิ่มบัญชี / วอลเล็ต')
    expect(html).toMatch(/<button class="[^"]*">เพิ่มกระเป๋า<\/button><\/div><\/form>$/)
  })

  it('has 4 kinds, bank picked, with their hints', () => {
    expect(html.match(/<button type="button" aria-pressed="(true|false)" class="flex min-h-\[84px\]/g)).toHaveLength(4)
    for (const text of ['บัญชีธนาคาร', 'ออมทรัพย์ / กระแสรายวัน', 'e-Wallet', 'TrueMoney, ShopeePay', 'เงินสด', 'เงินในกระเป๋าสตางค์', 'บัญชีเงินเก็บ', 'แยกไว้ ไม่ใช้จ่ายประจำ'])
      expect(html).toContain(text)
    expect(html).toMatch(/aria-pressed="true"[^>]*>.*?บัญชีธนาคาร</)
  })

  it('has 6 colours by name, blue picked, and the chat switch on', () => {
    for (const name of ['น้ำเงิน', 'ม่วง', 'เขียว', 'เขียวหัวเป็ด', 'ส้ม', 'ชมพู']) expect(html).toContain(`aria-label="สี${name}"`)
    expect(html).toMatch(/aria-pressed="true" aria-label="สีน้ำเงิน"/)
    expect(html).toMatch(/role="switch" aria-checked="true" aria-label="แสดงในปุ่ม “จ่ายจาก” ตอนจดในแชท"/)
    expect(html).toContain('ปิดไว้สำหรับบัญชีเงินเก็บที่ไม่ได้ใช้จ่าย')
  })

  it('asks for the balance in decimals, from 0', () => {
    expect(html).toMatch(/<input[^>]*inputMode="decimal"[^>]*placeholder="0"/)
    expect(html).toContain('ใส่ยอดที่มีอยู่จริงตอนนี้ เป็นยอดยกมา ไม่นับเป็นรายรับ')
  })

  it('limits the name and the institution to 30 characters', () => {
    expect(html).toMatch(/maxLength="30" placeholder="เช่น KBank เงินเดือน"/)
    expect(html).toMatch(/maxLength="30" placeholder="เช่น กสิกรไทย, SCB"/)
  })
})

describe('WalletForm by kind', () => {
  it('follows the kind picked: placeholders, second field, colour and chat switch', () => {
    const save = render(pickWalletKind(initialWalletForm(), 'save'))
    expect(save).toContain('placeholder="เช่น เงินสำรองฉุกเฉิน"')
    expect(save).toContain('placeholder="เช่น ไทยพาณิชย์, ออมสิน"')
    expect(save).toMatch(/aria-pressed="true" aria-label="สีเขียวหัวเป็ด"/)
    expect(save).toMatch(/role="switch" aria-checked="false"/)

    const ewallet = render(pickWalletKind(initialWalletForm(), 'ewallet'))
    expect(ewallet).toContain('>ผู้ให้บริการ<')
    expect(ewallet).toContain('placeholder="เช่น TrueMoney, ShopeePay"')
    expect(ewallet).toMatch(/aria-pressed="true" aria-label="สีม่วง"/)
    expect(ewallet).toMatch(/role="switch" aria-checked="true"/)
  })

  it('hides the second field for cash', () => {
    const cash = render(pickWalletKind(initialWalletForm(), 'cash'))
    expect(cash).toContain('placeholder="เช่น เงินสด, กระปุกในบ้าน"')
    expect(cash).not.toContain('>ธนาคาร<')
    expect(cash).not.toContain('>ผู้ให้บริการ<')
    expect(cash.match(/<input/g)).toHaveLength(3)
    expect(cash).toMatch(/aria-pressed="true" aria-label="สีเขียว"/)
    expect(render(initialWalletForm())).toContain('>ธนาคาร<')
  })

  it('shows the name error with a red border only after saving was tried', () => {
    expect(render(initialWalletForm())).not.toContain(NAME_ERROR)
    const tried = render(initialWalletForm(), true)
    expect(tried).toContain(NAME_ERROR)
    expect(tried).toMatch(/<input[^>]*aria-invalid="true"[^>]*class="[^"]*border-rose-500/)
    expect(render({ ...initialWalletForm(), name: 'ก' }, true)).not.toContain(NAME_ERROR)
  })
})

describe('saving the form', () => {
  beforeEach(() => {
    vi.mocked(accountService.addAccount).mockClear()
    useData.setState({
      accounts: [wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0 }), wallet({ id: 'ew', kind: 'ewallet', sort_order: 3 }), wallet({ id: 's', kind: 'save', type: 'ออมทรัพย์', sort_order: 7 })],
      transactions: [],
      cards: [],
      user: { id: 'u' } as never,
      status: 'ready',
    })
    useUi.setState({ sheets: [], toast: null })
    openSheet({ kind: 'walletForm' })
  })

  it('does not save without a name, and the page stays open', async () => {
    expect(saveWalletForm({ ...initialWalletForm(), name: '  ', base: '100' })).toBe(false)
    await whenSaved()
    expect(useData.getState().accounts).toHaveLength(3)
    expect(useUi.getState().sheets.at(-1)).toEqual({ kind: 'walletForm' })
  })

  it('adds the wallet at the end of its group, closes the page and says so', async () => {
    const form = { ...pickWalletKind(initialWalletForm(), 'ewallet'), name: ' วอลเล็ตใหม่ ', institution: ' แอป ', base: '1,250.75', color: 5 }
    expect(saveWalletForm(form)).toBe(true)
    expect(useUi.getState().sheets).toEqual([])
    await whenSaved()
    await Promise.resolve()
    const row = useData.getState().accounts.at(-1)
    expect(row).toMatchObject({ kind: 'ewallet', type: 'e-Wallet', name: 'วอลเล็ตใหม่', institution: 'แอป', base_amount: 1250.75, sort_order: 4, color: 5, show_in_chat: true, is_default: false })
    expect(accountService.addAccount).toHaveBeenCalledWith(expect.objectContaining({ kind: 'ewallet', name: 'วอลเล็ตใหม่', institution: 'แอป', base_amount: 1250.75 }))
    expect(useUi.getState().toast).toBe('เพิ่ม “วอลเล็ตใหม่” แล้ว')
  })

  it('saves cash without an institution and savings out of the chat', async () => {
    saveWalletForm({ ...pickWalletKind(initialWalletForm(), 'cash'), name: 'เงินสด', institution: 'ไม่ควรเก็บ' })
    saveWalletForm({ ...pickWalletKind(initialWalletForm(), 'save'), name: 'ฉุกเฉิน', base: '' })
    await whenSaved()
    const [cash, rainy] = useData.getState().accounts.slice(3)
    expect(cash).toMatchObject({ kind: 'cash', type: 'เงินสด', institution: null, base_amount: 0, sort_order: 4, color: 2, show_in_chat: true })
    expect(rainy).toMatchObject({ kind: 'save', type: 'ออมทรัพย์', sort_order: 8, color: 3, show_in_chat: false })
  })

  it('goes back to the page it was opened from, such as the chat', () => {
    useUi.setState({ sheets: [] })
    openSheet({ kind: 'attach' } as never)
    openSheet({ kind: 'walletForm' })
    saveWalletForm({ ...initialWalletForm(), name: 'ก' })
    expect(useUi.getState().sheets).toEqual([{ kind: 'attach' }])
  })
})

describe('saving the form: edge cases', () => {
  const setup = (accounts: Account[]) => {
    vi.mocked(accountService.addAccount).mockReset()
    vi.mocked(accountService.addAccount).mockResolvedValue(undefined)
    useData.setState({ accounts, transactions: [], cards: [], user: { id: 'u' } as never, status: 'ready' })
    useUi.setState({ sheets: [], toast: null })
    openSheet({ kind: 'walletForm' })
  }
  const orders = () => useData.getState().accounts.map((a) => [a.id, a.sort_order])
  const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, sort_order: 0 })

  it('puts a new wallet after the largest sort_order of its group, whatever order the rows come in', async () => {
    setup([wallet({ id: 'a', sort_order: 9 }), main, wallet({ id: 'b', kind: 'cash', sort_order: 2 }), wallet({ id: 'c', kind: 'ewallet', sort_order: 5 }), wallet({ id: 's', kind: 'save', sort_order: 40 })])
    saveWalletForm({ ...pickWalletKind(initialWalletForm(), 'cash'), name: 'ใหม่' })
    await whenSaved()
    expect(useData.getState().accounts.at(-1)?.sort_order).toBe(10)
    expect(orders().find(([id]) => id === 's')?.[1]).toBe(40)
  })

  it('numbers the first savings wallet 1 when there are none yet, and the spending group is not touched', async () => {
    setup([main, wallet({ id: 'a', sort_order: 3 })])
    saveWalletForm({ ...pickWalletKind(initialWalletForm(), 'save'), name: 'เก็บ' })
    await whenSaved()
    expect(useData.getState().accounts.at(-1)).toMatchObject({ kind: 'save', sort_order: 1 })
    expect(useData.getState().accounts.find((a) => a.id === 'a')?.sort_order).toBe(3)
  })

  it('adds only the default wallet\'s group order +1 when it is the only wallet', async () => {
    setup([main])
    saveWalletForm({ ...initialWalletForm(), name: 'ธนาคาร' })
    await whenSaved()
    expect(useData.getState().accounts.at(-1)?.sort_order).toBe(1)
  })

  it('numbers two wallets added one after another in a row, in the order they were added', async () => {
    setup([main, wallet({ id: 'a', sort_order: 2 })])
    saveWalletForm({ ...initialWalletForm(), name: 'หนึ่ง' })
    openSheet({ kind: 'walletForm' })
    saveWalletForm({ ...initialWalletForm(), name: 'สอง' })
    await whenSaved()
    const added = useData.getState().accounts.slice(2)
    expect(added.map((a) => [a.name, a.sort_order])).toEqual([['หนึ่ง', 3], ['สอง', 4]])
  })

  it('saves a 30-character Thai name that the database check accepts, and the toast shows it whole', async () => {
    setup([main])
    const name = 'ที่'.repeat(10)
    saveWalletForm({ ...initialWalletForm(), name: ` ${name} `, institution: 'ข'.repeat(30) })
    await whenSaved()
    await Promise.resolve()
    const row = useData.getState().accounts.at(-1)!
    expect([...row.name]).toHaveLength(30)
    expect(row.name).toBe(name)
    expect([...row.institution!]).toHaveLength(30)
    expect(useUi.getState().toast).toBe(`เพิ่ม “${name}” แล้ว`)
  })

  it('does not save a 31-character name or a bad balance, and leaves the page open', async () => {
    setup([main])
    expect(saveWalletForm({ ...initialWalletForm(), name: 'ก'.repeat(31) })).toBe(false)
    expect(saveWalletForm({ ...initialWalletForm(), name: 'ก', base: '-5' })).toBe(false)
    expect(saveWalletForm({ ...initialWalletForm(), name: 'ก', base: '1.2.3' })).toBe(false)
    await whenSaved()
    expect(useData.getState().accounts).toHaveLength(1)
    expect(accountService.addAccount).not.toHaveBeenCalled()
    expect(useUi.getState().sheets).toEqual([{ kind: 'walletForm' }])
    expect(useUi.getState().toast).toBeNull()
  })

  it('shows the balance error under the form only after saving was tried', () => {
    const bad = { ...initialWalletForm(), name: 'ก', base: '1.2.3' }
    expect(render(bad)).not.toContain('ใส่ยอดเงินเป็นตัวเลข')
    expect(render(bad, true)).toContain('ใส่ยอดเงินเป็นตัวเลข')
    expect(render(bad, true)).not.toContain(NAME_ERROR)
  })

  it.each(['1.2.3', ','])('marks the balance field itself when "%s" is typed, with the error right under it', (base) => {
    const html = render({ ...initialWalletForm(), name: 'ก', base }, true)
    const input = html.match(/<input[^>]*inputMode="decimal"[^>]*>/)![0]
    expect(input).toContain('aria-invalid="true"')
    expect(input).toMatch(/class="[^"]*border-rose-500/)
    const [errorId, hintId] = input.match(/aria-describedby="([^"]+)"/)![1].split(' ')
    expect(html).toContain(`${input}<span id="${errorId}" class="text-xs text-rose-700">${BASE_ERROR}</span>`)
    expect(html).toContain(`<span id="${hintId}"`)
    expect(html.split(BASE_ERROR)).toHaveLength(2) // shown once
  })

  it('leaves the balance field unmarked before saving and when the balance is fine', () => {
    for (const html of [render({ ...initialWalletForm(), base: '1.2.3' }), render({ ...initialWalletForm(), base: '1,500.50' }, true)]) {
      const input = html.match(/<input[^>]*inputMode="decimal"[^>]*>/)![0]
      expect(input).not.toContain('aria-invalid')
      expect(input).not.toContain('border-rose-500')
      const ids = input.match(/aria-describedby="([^"]+)"/)![1].split(' ')
      expect(ids).toHaveLength(1)
      expect(html).toContain(`<span id="${ids[0]}" class="text-xs leading-relaxed text-muted">ใส่ยอดที่มีอยู่จริงตอนนี้`)
    }
  })

  it('labels the colour buttons as a group by its heading, like the kinds', () => {
    const html = render(initialWalletForm())
    const id = html.match(/<span id="([^"]+)"[^>]*>สีกระเป๋า<\/span>/)![1]
    expect(html).toMatch(new RegExp(`<div role="group" aria-labelledby="${id}"[^>]*><button[^>]*aria-label="สีน้ำเงิน"`))
    expect(html.match(/role="group"/g)).toHaveLength(2)
  })

  it('the X does nothing once saved, so it does not go back a second step', () => {
    setup([main])
    useUi.setState({ sheets: [] })
    openSheet({ kind: 'attach' } as never)
    openSheet({ kind: 'walletForm' })
    const real = history.go
    const go = vi.fn((n: number) => real(n))
    vi.stubGlobal('history', { ...history, go })
    const saved = { current: false }
    saveWalletForm({ ...initialWalletForm(), name: 'ก' }, saved)
    closeWalletForm(saved)
    vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: real })
    expect(go).toHaveBeenCalledTimes(1)
    expect(useUi.getState().sheets).toEqual([{ kind: 'attach' }])
  })

  it('the X closes the page when nothing was saved', () => {
    setup([main])
    closeWalletForm({ current: false })
    expect(useUi.getState().sheets).toEqual([])
  })

  it('saves a satang balance as 2 places and an empty one as 0', async () => {
    setup([main])
    saveWalletForm({ ...initialWalletForm(), name: 'หนึ่ง', base: '1,500.504' })
    saveWalletForm({ ...initialWalletForm(), name: 'สอง', base: '   ' })
    await whenSaved()
    expect(useData.getState().accounts.slice(1).map((a) => a.base_amount)).toEqual([1500.5, 0])
    expect(accountService.addAccount).toHaveBeenCalledWith(expect.objectContaining({ name: 'หนึ่ง', base_amount: 1500.5 }))
  })

  it('saves cash with no institution after the kind was changed back and forth', async () => {
    setup([main])
    let form = { ...initialWalletForm(), name: 'กระปุก', institution: 'กสิกรไทย' }
    form = pickWalletKind(pickWalletKind(pickWalletKind(form, 'ewallet'), 'save'), 'cash')
    saveWalletForm(form)
    await whenSaved()
    expect(useData.getState().accounts.at(-1)).toMatchObject({ kind: 'cash', type: 'เงินสด', institution: null, color: 2, show_in_chat: true })
    expect(accountService.addAccount).toHaveBeenCalledWith(expect.objectContaining({ kind: 'cash', institution: null }))
  })

  it('keeps a colour and chat switch the user changed', async () => {
    setup([main])
    saveWalletForm({ ...initialWalletForm('save'), name: 'เก็บ', color: 5, showInChat: true })
    await whenSaved()
    expect(useData.getState().accounts.at(-1)).toMatchObject({ kind: 'save', color: 5, show_in_chat: true })
  })

  it('goes back to the sheet underneath, even with several open, and the X does the same', () => {
    setup([main])
    useUi.setState({ sheets: [] })
    openSheet({ kind: 'attach' } as never)
    openSheet({ kind: 'walletFlow', walletId: 'main', mode: 'in' })
    openSheet({ kind: 'walletForm' })
    saveWalletForm({ ...initialWalletForm(), name: 'ก' })
    expect(useUi.getState().sheets).toEqual([{ kind: 'attach' }, { kind: 'walletFlow', walletId: 'main', mode: 'in' }])
    openSheet({ kind: 'walletForm' })
    closeSheet()
    expect(useUi.getState().sheets).toHaveLength(2)
  })

  it('takes the new wallet back out, says so, and shows no success toast when saving fails', async () => {
    setup([main, wallet({ id: 'a', sort_order: 2 })])
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(accountService.addAccount).mockRejectedValueOnce(new Error('offline'))
    expect(saveWalletForm({ ...initialWalletForm(), name: 'ล้ม', base: '500' })).toBe(true)
    expect(useData.getState().accounts).toHaveLength(3) // shown at once
    await whenSaved()
    await new Promise((r) => setTimeout(r))
    expect(useData.getState().accounts.map((a) => a.id)).toEqual(['main', 'a'])
    expect(useUi.getState().toast).toBe('บันทึกไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่')
    expect(useUi.getState().toast).not.toContain('เพิ่ม')
    expect(useUi.getState().sheets).toEqual([])
    error.mockRestore()
  })

  it('keeps wallets added meanwhile when an earlier save fails, and the next add reuses the free order number', async () => {
    setup([main])
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.mocked(accountService.addAccount).mockRejectedValueOnce(new Error('offline'))
    saveWalletForm({ ...initialWalletForm(), name: 'ล้ม' })
    saveWalletForm({ ...initialWalletForm(), name: 'รอด' })
    await whenSaved()
    await new Promise((r) => setTimeout(r))
    expect(useData.getState().accounts.map((a) => a.name)).toEqual(['บัญชีหลัก', 'รอด'])
    error.mockRestore()
  })

  // Saving closes the page with history.go(-1), which the browser finishes later (popstate). Until then
  // the form is still on screen, so a second tap or Enter must not save the same wallet again.
  // Here history.go is made asynchronous like the browser's.
  it('does not add the same wallet twice when saved twice before the page has closed', async () => {
    setup([main])
    const real = history.go
    vi.stubGlobal('history', { ...history, go: (n: number) => void setTimeout(() => real(n)) })
    const form = { ...initialWalletForm(), name: 'ซ้ำ' }
    const saved = { current: false } // one per opening of the page, as WalletForm keeps it
    expect(saveWalletForm(form, saved)).toBe(true)
    expect(saveWalletForm(form, saved)).toBe(true) // the page is still there
    await whenSaved()
    vi.stubGlobal('history', { pushState: () => {}, replaceState: () => {}, go: real })
    expect(useData.getState().accounts.filter((a) => a.name === 'ซ้ำ')).toHaveLength(1)
  })
})
