import { useState, type FormEvent } from 'react'
import { Chip, ErrorNote, Field, FormButtons, Segmented } from '../../components/ui/controls'
import { MoneyField } from '../../components/ui/MoneyField'
import { Sheet } from '../../components/ui/Sheet'
import { ACCOUNT_TYPES, accountBalance, accountStyle } from '../../lib/accounts'
import { linkedCount, linkedLine } from '../../lib/deletedLabel'
import { toNumber } from '../../lib/format'
import { addAccount, deleteAccount, updateAccount, useData } from '../../store/data'
import { closeSheet, openSheet, useUi } from '../../store/ui'
import type { Account } from '../../types/database'

const KINDS = [
  { id: 'save' as const, label: 'เงินออม' },
  { id: 'invest' as const, label: 'ลงทุน' },
]

/** Adds a savings or investment account of `type`, or edits the one with `id`, its value included. */
export function AccountForm({ id, type }: { id?: string; type?: Account['kind'] }) {
  const item = useData((s) => s.accounts.find((a) => a.id === id))
  const transactions = useData((s) => s.transactions)
  const [kind, setKind] = useState<Account['kind']>(item?.kind ?? type ?? 'save')
  const [accountType, setType] = useState(item?.type ?? ACCOUNT_TYPES[kind][0])
  const [name, setName] = useState(item?.name ?? '')
  const [institution, setInstitution] = useState(item?.institution ?? '')
  const [valueText, setValue] = useState(item ? String(accountBalance(item, transactions)) : '')
  const [tried, setTried] = useState(false)
  const invest = kind === 'invest'
  const value = toNumber(valueText)
  const valid = name.trim() !== '' && valueText.trim() !== '' && value >= 0
  // A type typed elsewhere stays pickable.
  const types = ACCOUNT_TYPES[kind].includes(accountType) ? ACCOUNT_TYPES[kind] : [...ACCOUNT_TYPES[kind], accountType]

  function pickKind(next: Account['kind']) {
    if (next === kind) return
    setKind(next)
    setType(ACCOUNT_TYPES[next][0])
  }

  function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return setTried(true)
    const input = { kind, type: accountType, name, institution, value }
    closeSheet()
    useUi.setState({ accountTab: kind === 'invest' ? 'invest' : 'wallets' })
    void (item ? updateAccount(item.id, input) : addAccount(input))
  }

  const remove =
    item &&
    (() =>
      openSheet({
        kind: 'confirm',
        title: `ลบ “${item.name}”?`,
        body: [linkedLine(linkedCount(transactions, 'account', item.id), 'account'), 'ลบออกจากหน้าบัญชีของฉัน ประวัติการฝาก/ถอนในแชทยังอยู่ ไม่กระทบเงินสดคงเหลือ']
          .filter(Boolean)
          .join(' '),
        yes: 'ลบเลย',
        closes: 1,
        onYes: () => void deleteAccount(item.id),
      }))

  return (
    <Sheet
      title={item ? (invest ? 'แก้ไขพอร์ต / มูลค่า' : 'แก้ไขบัญชีเงินออม') : invest ? 'เพิ่มพอร์ตลงทุน' : 'เพิ่มบัญชีเงินออม'}
      subtitle={invest ? 'หุ้น กองทุน หรือการลงทุนอื่น' : 'บัญชีเงินฝาก หรือกองทุนที่แยกเก็บ'}
    >
      <form noValidate onSubmit={save} className="flex flex-col gap-3.5">
        <Segmented label="ประเภทบัญชี" options={KINDS} value={kind} onValue={pickKind} />
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-slate-700">ชนิด</span>
          <div role="group" aria-label="ชนิด" className="flex flex-wrap gap-2">
            {types.map((t) => (
              <Chip key={t} active={accountType === t} colors={accountStyle(t)} onClick={() => setType(t)}>
                {t}
              </Chip>
            ))}
          </div>
        </div>
        <Field label="ชื่อ" maxLength={30} placeholder={invest ? 'เช่น พอร์ตหุ้นไทย, กองทุน S&P 500' : 'เช่น บัญชีเงินเก็บ, เงินสำรองฉุกเฉิน'} value={name} onValue={setName} />
        <Field
          label={`${invest ? 'โบรกเกอร์ / แอป' : 'ธนาคาร / บลจ.'} (ไม่บังคับ)`}
          maxLength={30}
          placeholder={invest ? 'เช่น Streaming, Dime!' : 'เช่น KBank, SCB'}
          value={institution}
          onValue={setInstitution}
        />
        <div className="flex flex-col gap-1.5">
          <MoneyField label={invest ? 'มูลค่าพอร์ต (บาท)' : 'ยอดเงินตอนนี้ (บาท)'} placeholder="0" value={valueText} onValue={setValue} />
          <span className="text-xs leading-relaxed text-muted">
            {invest ? 'ใส่เงินต้นหรือมูลค่าล่าสุดก็ได้ แอปไม่บวกกำไรให้ อยากอัปเดตเมื่อไหร่ก็แก้ตรงนี้' : 'ยอดเริ่มต้นของบัญชีนี้ จากนั้นกด “ฝาก / ถอน” เพื่อบันทึกเพิ่ม'}
          </span>
        </div>
        {tried && !valid && <ErrorNote>ใส่ชื่อ และยอดเงินเป็นตัวเลข (0 ขึ้นไป)</ErrorNote>}
        <FormButtons saveLabel={item ? 'บันทึก' : invest ? 'เพิ่มพอร์ต' : 'เพิ่มบัญชี'} onDelete={remove} />
      </form>
    </Sheet>
  )
}
