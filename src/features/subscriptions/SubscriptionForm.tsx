import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Chip, digitsOnly, ErrorNote, Field, FormButtons, Segmented, Switch } from '../../components/ui/controls'
import { MoneyField } from '../../components/ui/MoneyField'
import { CardSwatch, Sheet } from '../../components/ui/Sheet'
import { categoryStyle, customRef, type CategoryRef } from '../../lib/categories'
import { baht, dateInput, monthShort, toNumber } from '../../lib/format'
import { defaultWallet, findWallet, walletColor } from '../../lib/wallets'
import { cycleLabel, defaultCategory, earliestMonth, monthFromIndex, monthIndex, nextBilling, subscriptionPayment } from '../../lib/subscriptions'
import { walletChoices } from '../chat-logger/payMethod'
import { addSubscription, deleteSubscription, updateSubscription, useData } from '../../store/data'
import { closeSheet, openSheet, useUi, type SubscriptionDraft } from '../../store/ui'
import { EXPENSE_CATEGORIES, INCOME_CATEGORY, type Category, type CustomCategory, type Subscription } from '../../types/database'

const POPULAR = {
  out: ['Netflix', 'Spotify Premium', 'YouTube Premium', 'iCloud+', 'ChatGPT Plus', 'ค่าโทรศัพท์', 'ค่าเน็ตบ้าน', 'ค่าเช่าห้อง'],
  in: ['เงินเดือน', 'ค่าเช่าที่ได้รับ', 'เงินปันผล', 'ค่าจ้างประจำ'],
}
const CYCLES = [[1, 'รายเดือน'], [3, '3 เดือน'], [6, '6 เดือน'], [12, 'รายปี']] as const
const VIOLET = { fg: '#5B21B6', bg: '#EDE9FE' }
const KINDS = [
  { id: 'out' as const, label: 'รายจ่ายประจำ' },
  { id: 'in' as const, label: 'รายรับประจำ' },
]

/** Categories a recurring item of `kind` can go in; bills first, as most are. */
function choices(kind: Subscription['kind'], custom: CustomCategory[]): CategoryRef[] {
  const builtIn: Category[] = kind === 'in' ? [INCOME_CATEGORY] : ['บิล', ...EXPENSE_CATEGORIES.filter((c) => c !== 'บิล')]
  return [...builtIn.map((category) => ({ category, category_id: null })), ...custom.filter((c) => c.kind === kind).map(customRef)]
}

const sameRef = (a: CategoryRef, b: CategoryRef) => a.category === b.category && a.category_id === b.category_id

/**
 * Adds a recurring item of `type` paid with `cardId` (null is cash), or edits the one with `id`.
 * `draft` fills in a new one, e.g. from something typed in the chat.
 */
export function SubscriptionForm({ cardId: initialCard, id, type, draft }: { cardId: string | null; id?: string; type?: Subscription['kind']; draft?: SubscriptionDraft }) {
  const cards = useData((s) => s.cards)
  const ownCategories = useData((s) => s.categories)
  const today = useUi((s) => s.today)
  const item = useData((s) => s.subscriptions.find((x) => x.id === id))
  const [kind, setKind] = useState<Subscription['kind']>(item?.kind ?? draft?.kind ?? type ?? 'out')
  const accounts = useData((st) => st.accounts)
  const [cardId, setCardId] = useState(item ? item.card_id : initialCard)
  // JJ-73: the wallet picked; null or a deleted one shows (and saves) the default wallet.
  const [walletId, setWalletId] = useState<string | null>(item ? (item.card_id ? null : (item.account_id ?? null)) : (draft?.walletId ?? null))
  const [name, setName] = useState(item?.service_name ?? draft?.name ?? '')
  const [amountText, setAmount] = useState(item ? String(item.monthly_amount) : draft ? String(draft.amount) : '')
  const [dayText, setDay] = useState(item ? String(item.billing_day) : draft ? String(draft.day) : '')
  const [category, setCategory] = useState<CategoryRef>(
    item ? { category: item.category ?? defaultCategory(item.kind), category_id: item.category_id } : (draft?.category ?? { category: defaultCategory(kind), category_id: null }),
  )
  const [shift, setShift] = useState(item ? item.weekend_shift : kind === 'in')
  const skipMonth = item ? item.skip_month : (draft?.skipMonth ?? null)
  const preset = CYCLES.some(([months]) => months === (item?.cycle_months ?? 1))
  const [custom, setCustom] = useState(!preset)
  const [cycleText, setCycle] = useState(String(item?.cycle_months ?? 1))
  const [pickedMonth, setMonth] = useState(item && item.cycle_months > 1 ? monthIndex(nextBilling(item, today)) : 0)
  const [auto, setAuto] = useState(item?.auto_record ?? true)
  const [tried, setTried] = useState(false)
  const amount = toNumber(amountText)
  const day = Number(dayText)
  const cycle = Number(cycleText)
  const cycleOk = cycle >= 1 && cycle <= 36
  const isLong = cycleOk && cycle > 1
  const firstMonth = earliestMonth(day, today, item)
  const month = Math.max(pickedMonth, firstMonth)
  const valid = name.trim() !== '' && amount > 0 && day >= 1 && day <= 31 && cycleOk
  const income = kind === 'in'
  const wallets = walletChoices(accounts)
  const wallet = findWallet(accounts, walletId) ?? defaultWallet(accounts)
  const walletName = wallet?.name ?? 'โอน/เงินสด'
  const onWallet = income || cardId === null
  const options = choices(kind, ownCategories)
  // A category deleted meanwhile falls back to the one it was saved with.
  const picked = options.find((c) => sameRef(c, category)) ?? { category: category.category, category_id: null }
  const skipShown = skipMonth && skipMonth.slice(0, 7) >= dateInput(today).slice(0, 7) ? monthShort(new Date(skipMonth)) : null

  function pickKind(next: Subscription['kind']) {
    if (next === kind) return
    setKind(next)
    setCategory({ category: defaultCategory(next), category_id: null })
    if (next === 'in') setShift(true)
  }

  // Exactly one of the wallets and cards is active. Money in after a card starts on the default wallet.
  function pickCard(id: string) {
    setCardId(id)
    setWalletId(null)
  }
  function pickWallet(id: string) {
    setCardId(null)
    setWalletId(id)
  }
  const walletChips = wallets.map((w) => (
    <Chip key={w.id} active={onWallet && wallet?.id === w.id} onClick={() => pickWallet(w.id)}>
      <CardSwatch color={walletColor(w).fg} /> <span className="min-w-0 truncate">{w.name}</span>
    </Chip>
  ))

  function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return setTried(true)
    const row = {
      kind,
      ...subscriptionPayment(kind, cardId, walletId, accounts),
      service_name: name.trim(),
      monthly_amount: amount,
      billing_day: day,
      cycle_months: cycle,
      anchor_month: isLong ? dateInput(monthFromIndex(month)) : null,
      auto_record: auto,
      is_active: true,
      category: picked.category,
      category_id: picked.category_id,
      weekend_shift: income && shift,
      skip_month: skipMonth,
    }
    closeSheet()
    void (item ? updateSubscription(item.id, row) : addSubscription(row))
  }

  const when = income ? 'เงินเข้า' : 'ตัดเงิน'
  const autoHint = !auto
    ? `แอปจะไม่บันทึกให้ ต้องพิมพ์ในแชทเองเมื่อ${income ? 'เงินเข้า' : 'จ่ายแล้ว'}`
    : income
      ? `ถึงวันเงินเข้า แอปจะบันทึกเป็นรายรับให้เอง ยอดไม่ตรงแตะแก้ในแชทได้`
      : `ถึงวันตัดเงิน แอปจะบันทึกเป็นรายจ่ายและ${cardId ? 'บวกเข้ายอดบัตรที่เลือก' : (wallet ? `หักจาก ${walletName}` : 'หักจากเงินสดคงเหลือ')}ให้เอง`

  const remove =
    item &&
    (() =>
      openSheet({
        kind: 'confirm',
        title: `ลบรายการประจำ “${item.service_name}”?`,
        body: item.kind === 'in' ? 'แอปจะหยุดบันทึกรายรับนี้ให้ รายการที่บันทึกไปแล้วยังอยู่ในประวัติ' : 'แค่ลบออกจากแอปนี้ ถ้าต้องการหยุดการตัดเงินจริง ต้องยกเลิกที่ผู้ให้บริการด้วย',
        yes: 'ลบเลย',
        closes: 1,
        onYes: () => void deleteSubscription(item.id),
      }))

  return (
    <Sheet title={item ? 'แก้ไขรายการประจำ' : 'เพิ่มรายการประจำ'} subtitle={income ? 'รับเป็นรอบ เช่น เงินเดือน ค่าเช่าที่ได้รับ' : 'จ่ายเป็นรอบ เช่น ค่าโทร ค่าเช่า Netflix'}>
      <form noValidate onSubmit={save} className="flex flex-col gap-3.5">
        <Segmented label="ประเภทรายการประจำ" options={KINDS} value={kind} onValue={pickKind} />
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-slate-700">เลือกเร็ว</span>
          <div className="flex flex-wrap gap-2">
            {POPULAR[kind].map((p) => (
              <Chip key={p} active={name === p} colors={VIOLET} onClick={() => setName(p)}>
                {p}
              </Chip>
            ))}
          </div>
        </div>
        <Field label="ชื่อรายการ" placeholder={income ? 'เช่น เงินเดือน, ค่าเช่าที่ได้รับ' : 'เช่น Netflix, ค่าโทรศัพท์'} value={name} onValue={setName} />
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-slate-700">รอบการจ่าย</span>
          <div role="group" aria-label="รอบการจ่าย" className="flex flex-wrap gap-2">
            {CYCLES.map(([months, label]) => (
              <Chip
                key={months}
                active={!custom && cycle === months}
                colors={VIOLET}
                onClick={() => {
                  setCustom(false)
                  setCycle(String(months))
                }}
              >
                {label}
              </Chip>
            ))}
            <Chip
              active={custom}
              colors={VIOLET}
              onClick={() => {
                setCustom(true)
                if (!custom) setCycle('')
              }}
            >
              กำหนดเอง
            </Chip>
          </div>
          {custom && (
            <label className="flex items-center gap-2 text-sm text-slate-700">
              ทุก
              <input autoFocus={!item} aria-label="จำนวนเดือนต่อรอบ" inputMode="numeric" autoComplete="off" placeholder="2" value={cycleText} onChange={(e) => setCycle(digitsOnly(e.target.value, 2))} className="h-11 w-[72px] rounded-[10px] border-[1.5px] border-indigo-500 text-center text-base font-semibold placeholder:text-slate-400" />
              เดือน (1–36)
            </label>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <MoneyField label={cycle === 1 ? 'ยอดต่อเดือน (บาท)' : cycle === 12 ? 'ยอดต่อปี (บาท)' : 'ยอดต่อรอบ (บาท)'} placeholder="0" value={amountText} onValue={setAmount} />
          <Field label={cycle === 1 ? `${when}ทุกวันที่` : `${when}วันที่`} inputMode="numeric" placeholder="1–31" value={dayText} onValue={(v) => setDay(digitsOnly(v, 2))} />
          {isLong && amount > 0 && <span className="col-span-2 -mt-1.5 text-xs text-violet-800">≈ {baht(Math.round(amount / cycle))} / เดือน</span>}
        </div>
        {isLong && (
          <div className="flex flex-col gap-1.5">
            <span className="text-[13px] font-semibold text-slate-700">เดือนที่{income ? 'เงินเข้า' : 'ตัด'}ครั้งถัดไป</span>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="เดือนก่อนหน้า" disabled={month <= firstMonth} onClick={() => setMonth(month - 1)} className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-300 text-slate-700 disabled:text-slate-300">
                <ChevronLeft size={18} />
              </button>
              <span aria-live="polite" className="grid h-11 flex-1 place-items-center rounded-xl bg-violet-50 text-[15px] font-bold text-violet-950">
                {monthShort(monthFromIndex(month))}
              </span>
              <button type="button" aria-label="เดือนถัดไป" onClick={() => setMonth(month + 1)} className="grid size-11 shrink-0 place-items-center rounded-xl border border-slate-300 text-slate-700">
                <ChevronRight size={18} />
              </button>
            </div>
            <span className="text-xs text-muted">
              จากนั้น{income ? 'เข้า' : 'ตัด'}{cycleLabel(cycle)} · {[0, 1, 2].map((k) => monthShort(monthFromIndex(month + k * cycle))).join(', ')}…
            </span>
          </div>
        )}
        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-slate-700">หมวด</span>
          <div className="flex flex-wrap gap-2">
            {options.map((c) => {
              const style = categoryStyle(c, ownCategories)
              return (
                <Chip key={c.category_id ?? c.category} active={sameRef(c, picked)} colors={style} onClick={() => setCategory(c)}>
                  {style.label}
                </Chip>
              )
            })}
          </div>
        </div>
        {income ? (
          <>
            <div className="flex items-center gap-3 rounded-[14px] border border-slate-200 bg-white px-3.5 py-3">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-sm font-semibold">เลี่ยงวันเสาร์-อาทิตย์</span>
                <span className="text-xs leading-relaxed text-slate-600">{shift ? 'ตรงเสาร์-อาทิตย์จะบันทึกวันศุกร์ก่อนหน้า เช่น 25 (อาทิตย์) → ศุกร์ 23' : 'บันทึกตรงวันที่ตั้งไว้เสมอ'}</span>
              </div>
              <Switch on={shift} label="ตรงเสาร์-อาทิตย์ ให้บันทึกวันศุกร์ก่อนหน้า" onClick={() => setShift(!shift)} />
            </div>
            {wallets.length > 0 && (
              <div role="group" aria-label="เข้ากระเป๋า" className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-slate-700">เข้ากระเป๋า</span>
                <div className="flex flex-wrap gap-2">{walletChips}</div>
              </div>
            )}
            <span className="flex items-center gap-2 text-xs text-emerald-700">
              <span className="size-2 shrink-0 rounded-full bg-emerald-500" /> <span className="min-w-0 truncate">{wallet ? `บันทึกเป็นรายรับเข้า ${walletName}` : 'บันทึกเป็นรายรับเข้าบัญชี/เงินสด'}</span>
            </span>
          </>
        ) : (
          <div role="group" aria-label="จ่ายด้วย" className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-slate-700">จ่ายด้วย</span>
            <div className="flex flex-wrap gap-2">
              {walletChips}
              {!wallets.length && (
                <Chip active={cardId === null} onClick={() => setCardId(null)}>
                  <CardSwatch color="#10B981" /> <span className="min-w-0 truncate">{walletName}</span>
                </Chip>
              )}
              {cards.map((c) => (
                <Chip key={c.id} active={cardId === c.id} onClick={() => pickCard(c.id)}>
                  <CardSwatch color={c.card_color} /> <span className="min-w-0 truncate">{c.card_name}</span>
                </Chip>
              ))}
            </div>
            <span className="text-xs text-muted">{cardId ? 'ยอดนี้จะถูกรวมในยอดที่ต้องชำระของบัตรที่เลือก' : (wallet ? `จ่ายจาก ${walletName} จะไม่ถูกรวมในยอดบัตรเครดิต` : 'จ่ายด้วยโอน/เงินสด จะไม่ถูกรวมในยอดบัตรเครดิต')}</span>
          </div>
        )}
        <div className={`flex items-center gap-3 rounded-[14px] border px-3.5 py-3 ${auto ? 'border-indigo-200 bg-indigo-50' : 'border-slate-200 bg-slate-50'}`}>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-semibold">บันทึกอัตโนมัติ</span>
            <span className="text-xs leading-relaxed text-slate-600">
              {autoHint}
              {auto && !item && !skipShown && cycle === 1 && ` ถ้าวัน${when}ของเดือนนี้ผ่านไปแล้ว จะเริ่มเดือนหน้า`}
              {auto && skipShown && ` · ข้าม ${skipShown} เพราะบันทึกไปแล้ว`}
            </span>
          </div>
          <Switch on={auto} label="บันทึกอัตโนมัติ" onClick={() => setAuto(!auto)} />
        </div>
        {tried && !valid && <ErrorNote>กรุณากรอกชื่อรายการ ยอดเงิน วันที่ (1–31) และรอบ (1–36 เดือน)</ErrorNote>}
        <FormButtons saveLabel={item ? 'บันทึกการแก้ไข' : 'เพิ่มรายการประจำ'} onDelete={remove} />
      </form>
    </Sheet>
  )
}
