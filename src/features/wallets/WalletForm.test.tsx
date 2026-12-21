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
const { initialWalletForm, pickWalletKind, saveWalletForm, NAME_ERROR } = await import('./WalletFormModel')
const { useData, whenSaved } = await import('../../store/data')
const { useUi, openSheet } = await import('../../store/ui')
const accountService = await import('../../services/accountService')

type Form = ReturnType<typeof initialWalletForm>
const noop = () => {}
const render = (form: Form, tried = false) =>
  renderToStaticMarkup(<WalletFormView form={form} tried={tried} onKind={noop} onChange={noop} onSubmit={noop} />)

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
    expect(cash.match(/<input/g)).toHaveLength(2)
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
