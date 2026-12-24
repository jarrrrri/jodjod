// Fake wallets and statements only. Server rendering, like the other screen tests: the steps are
// rendered on their own, and the page on its first step.
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BankLine, BankStatement } from '../../lib/bankStatement/types'
import type { Account, CreditCard, Transaction } from '../../types/database'

vi.mock('../../lib/supabase', () => ({ supabase: null, isDemo: true }))
vi.stubGlobal('window', globalThis)

const { useData } = await import('../../store/data')
const { AccountStep, BankStatementPage, FileStep, ReviewStep, WrongAccountStep } = await import('./BankStatementPage')
const { BankRowEditor } = await import('./BankRowEditor')
const { WalletDetail } = await import('../wallets/WalletDetail')
const { buildBankRows } = await import('../../lib/bankStatement/match')
const { compareBalance } = await import('../../lib/bankStatement/review')
type BankRow = import('../../lib/bankStatement/match').BankRow

const wallet = (over: Partial<Account>): Account => ({
  id: 'w', user_id: 'u', kind: 'bank', type: 'บัญชีธนาคาร', name: 'กระเป๋า', institution: null, base_amount: 0, value_updated_at: null,
  sort_order: 1, color: 0, show_in_chat: true, is_default: false, created_at: '', ...over,
})
const main = wallet({ id: 'main', name: 'บัญชีหลัก', is_default: true, base_amount: 2500 })
const save = wallet({ id: 'save', name: 'เงินเก็บ', kind: 'save' })
const ew = wallet({ id: 'ew', name: 'วอลเล็ต', kind: 'ewallet' })
const accounts = [main, save, ew]
const cardx = { id: 'cx', bank_name: 'SCB', card_name: 'CardX สมมติ', last_four_digits: '9876' } as CreditCard

const line = (time: string, amount: number, balance: number, description: string): BankLine => ({ date: '2026-12-05', time, amount, balance, description, kind: amount > 0 ? 'in' : 'out', key: `2026-12-05|${time}|${amount * 100}|${balance * 100}` })
const lines = [line('09:00', 1000, 3500, 'รับโอนจาก ผู้จ่ายสมมติ'), line('10:00', -300, 3200, 'ร้านสมมติ'), line('11:00', -450.5, 2749.5, 'ร้านตัวอย่าง')]
const statement: BankStatement = { fingerprint: 'fp', bank: 'scb', accountLast4: '1234', holderName: 'นาย ทดสอบ ตัวอย่าง', periodFrom: '2026-12-01', periodTo: '2026-12-15', openingBalance: 2500, closingBalance: 2749.5, lines, balanceChecks: true }

const noop = () => {}
const build = (s = statement, transactions: Transaction[] = []) => {
  const r = buildBankRows(s, main, { transactions, cards: [cardx], custom: [] })
  if (!r.ok) throw new Error(r.reason)
  return r.rows
}
const review = (rows: BankRow[], s = statement) =>
  renderToStaticMarkup(<ReviewStep statement={s} wallet={main} accounts={accounts} cards={[cardx]} rows={rows} balance={compareBalance(s, main, rows, [], false)} onToggle={noop} onEdit={noop} onSave={noop} />)
const saveButton = (html: string) => html.match(/<button[^>]*>(?=(?:นำเข้า \d|ยังไม่ได้เลือก))[^<]*/)![0]

/** Server rendering reads a store's initial state. */
beforeEach(() => {
  const patch = { accounts, cards: [cardx], transactions: [], categories: [] }
  useData.setState(patch)
  Object.assign(useData.getInitialState(), patch)
})

describe('BankStatementPage', () => {
  it('from the chat: 4 steps, starts by picking the account', () => {
    const html = renderToStaticMarkup(<BankStatementPage />)
    expect(html).toContain('>1/4<')
    expect(html).toContain('aria-label="กลับไปหน้าแชท"')
    expect(html).toContain('Statement นี้เป็นของบัญชีไหน?')
  })
  it('from a wallet: 3 steps, starts at the file with that wallet and a way to change it', () => {
    const html = renderToStaticMarkup(<BankStatementPage walletId="save" />)
    expect(html).toContain('>1/3<')
    expect(html).toContain('aria-label="กลับไปหน้ากระเป๋า"')
    expect(html).toContain('เลือกไฟล์ PDF จากเครื่อง')
    expect(html).toContain('ลงใน เงินเก็บ')
    expect(html).toContain('aria-label="เปลี่ยนบัญชี"')
  })
  it('a wallet that is gone: asks for the account', () => {
    expect(renderToStaticMarkup(<BankStatementPage walletId="gone" />)).toContain('Statement นี้เป็นของบัญชีไหน?')
  })
})

it('AccountStep lists bank and savings wallets, says why the others are missing', () => {
  const html = renderToStaticMarkup(<AccountStep accounts={accounts} transactions={[]} walletId={null} missing onPick={noop} onAdd={noop} onNext={noop} />)
  expect(html.match(/role="radio"/g)).toHaveLength(2)
  expect(html).toMatch(/ไม่แสดง (<!-- -->)?วอลเล็ต/)
  expect(html).toContain('เป็นบัญชีใหม่ที่ยังไม่มีในแอป')
  expect(html).toContain('เลือกบัญชีก่อน หรือเพิ่มบัญชีใหม่')
})

it('FileStep shows what went wrong, and refuses a file over 10 MB', () => {
  const step = (size: number, error: string | null) => renderToStaticMarkup(<FileStep wallet={main} onChange={noop} file={{ name: 'a.pdf', size }} onChangeFile={noop} password="" onPassword={noop} error={error} onStart={noop} />)
  expect(step(1000, 'รหัสเปิดไฟล์ไม่ถูกต้อง')).toContain('รหัสเปิดไฟล์ไม่ถูกต้อง')
  expect(step(1000, null)).not.toContain('disabled')
  expect(step(11 * 1024 * 1024, null)).toContain('disabled')
})

it('WrongAccountStep offers the wallet the file belongs to, if there is one', () => {
  const step = (owner: Account | null) => renderToStaticMarkup(<WrongAccountStep statement={statement} wallet={main} owner={owner} onOwner={noop} onAccount={noop} onFile={noop} />)
  expect(step(save)).toContain('•••• 1234')
  expect(step(save)).toMatch(/นำเข้าลง “(<!-- -->)?เงินเก็บ/)
  expect(step(null)).not.toContain('นำเข้าลง')
})

describe('ReviewStep', () => {
  it('agrees with the bank: green, all rows counted', () => {
    const html = review(build())
    expect(html).toContain('ยอดตรงกับธนาคาร')
    expect(html).toContain('รายการใหม่ 3 รายการ')
    expect(saveButton(html)).toContain('นำเข้า 3 รายการ')
  })
  it('a row unticked: amber with the gap, saving still allowed', () => {
    const html = review(build().map((r, i) => ({ ...r, on: i !== 2 })))
    expect(html).toContain('ต่างจากธนาคาร ฿450.50 เช็กรายการที่ติ๊กออกหรือติ๊กเพิ่ม')
    expect(saveButton(html)).toContain('นำเข้า 2 รายการ')
    expect(saveButton(html)).not.toContain('disabled')
  })
  it('nothing ticked: can not save', () => {
    expect(saveButton(review(build().map((r) => ({ ...r, on: false }))))).toMatch(/disabled.*ยังไม่ได้เลือกรายการ/)
  })
  it('the same file again: every row is in the saved group and locked', () => {
    const saved = lines.map((l, i) => ({ id: `t${i}`, type: l.amount > 0 ? 'INCOME' : 'EXPENSE', amount: Math.abs(l.amount), payment_method: 'CASH_TRANSFER', account_id: 'main', tx_date: '2026-12-05T12:00:00', metadata: { statement: { fp: 'other-language', line: l.key, at: '', until: '2026-12-15' } } }) as Transaction)
    const html = review(build(statement, saved))
    expect(html).toContain('บันทึกไว้แล้ว 3 รายการ')
    expect(html).toContain('ยอดและวันที่ตรงกับในแอป จึงไม่นำเข้าซ้ำ')
    expect(html).not.toMatch(/รายการใหม่ \d/)
    expect(html).toContain('นำเข้าไฟล์นี้แล้ว')
    expect(html.match(/role="checkbox" aria-checked="false" disabled/g)).toHaveLength(3)
  })
  it('names the card paid, and asks about an own transfer until a wallet is picked', () => {
    const s = { ...statement, lines: [line('12:00', -200, 0, 'ชำระบัตรเครดิต CARDX'), line('13:00', -100, 0, 'โอนไป SCB x4444 นาย ทดสอบ ตัวอย่าง')] }
    const rows = build(s)
    expect(rows.map((r) => [r.flag, r.on])).toEqual([['pay', true], ['self', false]])
    const html = review(rows, s)
    expect(html).toContain('จ่ายบิล CardX สมมติ · ไม่นับซ้ำ')
    expect(html).toContain('อาจเป็นการโอนระหว่างบัญชีตัวเอง')
    const picked = review([rows[0], { ...rows[1], on: true, toWalletId: 'save' }], s)
    expect(picked).toContain('โอนไป เงินเก็บ · ไม่นับรายจ่าย')
    expect(picked).not.toContain('อาจเป็นการโอน')
  })
})

it('BankRowEditor opens an own transfer on the wallets, without a field for the amount', () => {
  const row: BankRow = { ...build()[1], flag: 'self' }
  const html = renderToStaticMarkup(<BankRowEditor row={row} wallets={[save, ew]} cards={[cardx]} onClose={noop} onSave={noop} />)
  expect(html).toContain('aria-label="โอนไป"')
  expect(html).toContain('วอลเล็ต')
  expect(html).not.toContain('ยอดเงิน')
  // The only wallet: nothing to transfer to, so it opens on spending.
  const alone = renderToStaticMarkup(<BankRowEditor row={row} wallets={[]} cards={[]} onClose={noop} onSave={noop} />)
  expect(alone).toContain('aria-label="หมวด"')
  expect(alone).not.toContain('aria-label="โอนไป"')
})

it('WalletDetail has the import button on bank and savings wallets only', () => {
  const has = (id: string) => renderToStaticMarkup(<WalletDetail walletId={id} />).includes('นำเข้า Statement บัญชี (PDF)')
  expect(['main', 'save', 'ew'].map(has)).toEqual([true, true, false])
})
