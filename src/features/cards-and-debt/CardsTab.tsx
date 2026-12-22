import { ArrowDownUp, Check, ChevronDown, ChevronRight, CircleAlert, CreditCard, Flame, Info, Link2, Pencil, Pin, Plus, Repeat, Snowflake, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { ProgressBar } from '../../components/ui/controls'
import { CardSwatch } from '../../components/ui/Sheet'
import { debtParts, limitPools, limitUse, payoffOrder, poolKey, round2, type CardView, type LimitPool, type LimitUse } from '../../lib/calculators'
import { cycleLabel, monthlyCost, nextBilling, perCycle } from '../../lib/subscriptions'
import { baht, dayMonth, monthShort, shortDate, timeOf } from '../../lib/format'
import { accountBalance } from '../../lib/accounts'
import { loanStyle, type LoanView } from '../../lib/loans'
import { walletsTotal } from '../../lib/wallets'
import { changeStrategy, deleteCard, deleteTransaction, PAY_LABEL, payLoan, useCardViews, useData, useLoanViews } from '../../store/data'
import { openSheet, useUi, type AccountTab, type DebtTab, type Sheet } from '../../store/ui'
import { AccountList } from '../accounts/AccountList'
import { WalletList } from '../wallets/WalletList'
import { AccountButton } from '../auth/Account'
import { CardCarousel } from './CardCarousel'

const total = (cards: CardView[], pick: (c: CardView) => number) => round2(cards.reduce((sum, c) => sum + pick(c), 0))

const ACCOUNT_TABS: { id: AccountTab; label: string; add: string }[] = [
  { id: 'wallets', label: 'กระเป๋าเงิน', add: 'เพิ่มบัญชี / วอลเล็ต' },
  { id: 'cards', label: 'บัตร & สินเชื่อ', add: 'เพิ่มบัตร & สินเชื่อ' },
  { id: 'invest', label: 'ลงทุน', add: 'เพิ่มพอร์ต' },
]

const ADD_SHEET: Record<AccountTab, Sheet> = {
  wallets: { kind: 'walletForm' },
  cards: { kind: 'addDebt' },
  invest: { kind: 'accountForm', type: 'invest' },
}

/** "บัญชีของฉัน": wallets, credit cards and loans, and investments, one tab at a time. */
export function CardsTab() {
  const cards = useCardViews()
  const loans = useLoanViews()
  const show = useUi((s) => s.accountTab)
  const accounts = useData((s) => s.accounts)
  const transactions = useData((s) => s.transactions)
  const invested = round2(accounts.filter((a) => a.kind === 'invest').reduce((n, a) => n + accountBalance(a, transactions), 0))
  const owed = round2(total(cards, (c) => c.owed) + loans.reduce((n, l) => n + l.balance, 0))
  const net = round2(walletsTotal(accounts, transactions) + invested - owed)
  const tab = ACCOUNT_TABS.find((t) => t.id === show) ?? ACCOUNT_TABS[0]

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-6">
      <header className="flex flex-col px-5 pt-[18px]">
        <div className="flex items-center gap-2">
          <h1 className="flex-1 shrink-0 text-[22px] leading-tight font-bold whitespace-nowrap">บัญชีของฉัน</h1>
          <button
            onClick={() => openSheet(ADD_SHEET[tab.id])}
            className="flex min-h-10 min-w-0 items-center gap-1.5 rounded-full bg-indigo-600 px-3.5 py-1 text-left text-[13px] leading-tight font-semibold text-white"
          >
            <Plus size={15} className="shrink-0" /> {tab.add}
          </button>
          <AccountButton />
        </div>
        <span title="เงินในทุกกระเป๋า + ลงทุน − หนี้บัตรและสินเชื่อ" className="text-xs break-words text-muted">
          ทรัพย์สินสุทธิ <b className={`font-bold ${net < 0 ? 'text-rose-700' : 'text-slate-900'}`}>{net < 0 ? `−${baht(-net)}` : baht(net)}</b>
        </span>
      </header>
      <div role="tablist" aria-label="ประเภทบัญชี" className="mx-4 mt-3 grid grid-cols-3 gap-1 rounded-[14px] bg-slate-200 p-1">
        {ACCOUNT_TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab.id === t.id}
            onClick={() => useUi.setState({ accountTab: t.id })}
            className={`flex h-10 items-center justify-center rounded-[10px] text-[13px] whitespace-nowrap ${tab.id === t.id ? 'bg-white font-bold text-slate-900 shadow-sm' : 'font-medium text-slate-600'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="px-4 pt-3">
        <SubscriptionsButton />
      </div>
      {tab.id === 'wallets' ? <WalletList /> : tab.id === 'cards' ? <CardsList cards={cards} loans={loans} /> : <AccountList kind="invest" />}
    </div>
  )
}

/** "รายการประจำ": how many, and what they pay and bring in a month. Under the tabs, on every tab. */
function SubscriptionsButton() {
  const subscriptions = useData((s) => s.subscriptions).filter((s) => s.is_active)
  const monthlyOut = monthlyCost(subscriptions.filter((s) => s.kind === 'out'))
  const monthlyIn = monthlyCost(subscriptions.filter((s) => s.kind === 'in'))
  return (
    <button onClick={() => openSheet({ kind: 'subscriptions' })} className="flex w-full items-center gap-3 rounded-[14px] border border-violet-200 bg-violet-50 p-3 text-left text-violet-900">
      <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-violet-100 text-violet-800">
        <Repeat size={18} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-bold">รายการประจำ {subscriptions.length} รายการ</span>
        <span className="text-xs text-violet-700">
          จ่าย {baht(monthlyOut)} · รับ {baht(monthlyIn)} / เดือน
        </span>
      </span>
      <span className="flex shrink-0 items-center gap-0.5 text-[13px] font-semibold text-violet-800">
        ดูทั้งหมด <ChevronRight size={18} />
      </span>
    </button>
  )
}

function CardsList({ cards, loans }: { cards: CardView[]; loans: LoanView[] }) {
  const selectedId = useUi((s) => s.cardId)
  const selected = cards.find((c) => c.id === selectedId) ?? cards[0]
  const pools = limitPools(cards)
  const cardDue = total(cards, (c) => c.remaining)
  const loanDue = round2(loans.reduce((n, l) => n + l.due, 0))
  const tab = useUi((s) => s.debtTab)
  const tabs: { id: DebtTab; label: string; count: number }[] = [
    { id: 'card', label: 'บัตรเครดิต', count: cards.length },
    { id: 'loan', label: 'สินเชื่อ', count: loans.length },
    { id: 'debt', label: 'หนี้ & แผน', count: cards.length + loans.length },
  ]

  return (
    <>
      <div className="flex flex-col gap-3 px-5 pt-3">
        <div className="flex items-center justify-between gap-2 rounded-[14px] border border-slate-200 bg-white px-3.5 py-2.5">
          <span className="flex min-w-0 flex-col">
            <span className="text-xs text-muted">{loans.length ? 'ต้องจ่ายบัตรและสินเชื่อเดือนนี้' : 'ต้องจ่ายบัตรเดือนนี้'}</span>
            {loans.length > 0 && (
              <span className="text-[11px] text-muted">
                บัตร {baht(cardDue)} · สินเชื่อ {baht(loanDue)}
              </span>
            )}
          </span>
          <span className="text-lg font-bold break-words text-indigo-700">{baht(round2(cardDue + loanDue))}</span>
        </div>
      </div>

      <div role="tablist" aria-label="บัตรเครดิต สินเชื่อ และหนี้" className="mx-4 mt-3.5 grid grid-cols-3 gap-1 rounded-[14px] bg-slate-200 p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => useUi.setState({ debtTab: t.id })}
            className={`flex h-10 items-center justify-center gap-[5px] rounded-[10px] text-[13px] whitespace-nowrap ${tab === t.id ? 'bg-white font-bold text-slate-900 shadow-sm' : 'font-medium text-slate-600'}`}
          >
            {t.label}
            <span className={`min-w-[18px] rounded-full px-1.5 py-px text-[11px] font-bold ${tab === t.id ? 'bg-indigo-100 text-indigo-800' : 'bg-slate-300/70 text-slate-700'}`}>{t.count}</span>
          </button>
        ))}
      </div>

      {tab === 'card' && (
        <>
          <div className="flex items-center justify-between px-5 pt-3.5">
            <span className="text-[13px] font-semibold text-slate-700">บัตรเครดิต {cards.length} ใบ</span>
            {cards.length > 1 && (
              <button onClick={() => openSheet({ kind: 'sortCards' })} className="-my-1 -mr-2 flex h-10 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700">
                <ArrowDownUp size={15} /> จัดลำดับ
              </button>
            )}
          </div>
          <CardCarousel cards={cards} index={selected ? cards.indexOf(selected) : 0} shared={(c) => (pools.get(poolKey(c))?.cards.length ?? 0) > 1} />
          {selected ? (
            <CardDetail card={selected} pool={pools.get(poolKey(selected))} canDelete={cards.length > 1} />
          ) : (
            <p className="mx-4 rounded-[20px] border border-slate-200 bg-white p-5 text-center text-[13px] leading-relaxed text-muted">เพิ่มบัตรใบแรกเพื่อติดตามยอดบิล รายการผ่อน และรายจ่ายประจำ ใช้แค่เลข 4 หลักท้าย</p>
          )}
        </>
      )}
      {tab === 'loan' && <LoanList loans={loans} />}
      {tab === 'debt' && (
        <>
          <DebtSummary cards={cards} loans={loans} due={round2(cardDue + loanDue)} />
          <PayoffPlan cards={cards} loans={loans} />
        </>
      )}
    </>
  )
}

export function PinBadge({ label }: { label: string }) {
  return (
    <span className="flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[11px] font-semibold">
      <Pin size={12} /> {label}
    </span>
  )
}

function SectionTitle({ title, right }: { title: string; right: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="text-[13px] font-semibold text-slate-700">{title}</span>
      <span className="shrink-0 text-xs text-muted">{right}</span>
    </div>
  )
}

/** A section that opens and closes; it starts closed to keep the page short. */
function Fold({ title, summary, children }: { title: string; summary: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="flex flex-col gap-2.5">
      <button aria-expanded={open} onClick={() => setOpen(!open)} className="flex min-h-11 w-full items-center gap-2.5 text-left">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-sm font-bold">{title}</span>
          <span className="truncate text-xs text-muted">{summary}</span>
        </span>
        <span aria-hidden="true" className={`grid size-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600 ${open ? 'rotate-180' : ''}`}>
          <ChevronDown size={16} strokeWidth={2.4} />
        </span>
      </button>
      {open && children}
    </div>
  )
}

function SectionHead({ title, summary }: { title: string; summary: string }) {
  return (
    <div className="flex min-h-11 flex-col justify-center gap-0.5">
      <h3 className="text-[15px] font-bold">{title}</h3>
      <span className="truncate text-xs text-muted">{summary}</span>
    </div>
  )
}

const Empty = ({ children }: { children: ReactNode }) => <span className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] text-muted">{children}</span>

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-violet-300 text-sm font-semibold text-violet-800">
      <Plus size={15} /> {label}
    </button>
  )
}

function CardDetail({ card, pool, canDelete }: { card: CardView; pool?: LimitPool; canDelete: boolean }) {
  const today = useUi((s) => s.today)
  const [showSource, setShowSource] = useState(false)
  const unpaid = card.remaining > 0
  const urgent = unpaid && card.dueIn <= 3
  const badge = card.fullyPaid
    ? ['ชำระครบแล้ว', 'bg-emerald-50 text-emerald-700']
    : !unpaid
      ? ['ไม่มียอดค้าง', 'bg-slate-100 text-slate-600']
      : [
          `${card.paidThisMonth > 0 ? 'ชำระบางส่วน · ' : ''}${card.dueIn === 0 ? 'ครบกำหนดวันนี้' : `ครบกำหนดอีก ${card.dueIn} วัน`}`,
          urgent ? 'bg-rose-50 text-rose-700' : card.dueIn <= 7 ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600',
        ]
  // Cards that share a limit use it up together.
  const use = limitUse(card, pool)
  const shared = use.shared
  const otherNames = pool ? pool.cards.filter((c) => c.id !== card.id).map((c) => c.card_name).join(', ') : ''
  const [showLimit, setShowLimit] = useState(false)
  const subsMonthly = monthlyCost(card.subscriptions)
  const paidPercent = card.statement > 0 ? (card.paidThisMonth / card.statement) * 100 : 0

  return (
    <section className="mx-4 mt-1 flex shrink-0 flex-col gap-[18px] rounded-[20px] border border-slate-200 bg-white p-[18px]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <CardSwatch color={card.card_color} className="h-5 w-[30px] rounded" />
          <div className="flex min-w-0 flex-col">
            <h2 className="text-[17px] leading-snug font-bold break-words">{card.card_name}</h2>
            <span className="text-xs text-muted">
              •••• {card.last_four_digits} · {card.interest_rate}%/ปี
            </span>
          </div>
        </div>
        <span className={`rounded-2xl px-2.5 py-1 text-right text-xs font-semibold ${badge[1]}`}>{badge[0]}</span>
      </div>

      <div className="flex flex-col gap-2">
        <SectionTitle title="ยอดรูดใช้จ่ายปกติ" right={`${shared ? 'วงเงินร่วม' : 'วงเงิน'} ${baht(use.limit)}`} />
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[26px] leading-tight font-bold tracking-tight">{baht(card.normal)}</span>
          {card.chatAdded > 0 && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">รูดเดือนนี้ {baht(card.chatAdded)}</span>}
        </div>
        <LimitBar use={use} open={showLimit} onToggle={() => setShowLimit(!showLimit)} />
        {showLimit && <LimitParts use={use} otherNames={otherNames} />}
        {shared && (
          <span className="flex items-center gap-1.5 self-start rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
            <Link2 size={13} className="shrink-0" /> ใช้วงเงินร่วมกับ {otherNames}
          </span>
        )}
      </div>

      <Fold
        title="รายการผ่อนชำระ"
        summary={card.installments.length ? `${card.installments.length} รายการ · ${baht(card.installmentMonthly)} / เดือน` : 'ไม่มีรายการผ่อน · แตะเพื่อเพิ่ม'}
      >
        {card.installments.map((i) => (
          <button key={i.id} onClick={() => openSheet({ kind: 'installment', id: i.id })} className="flex flex-col gap-2 rounded-[14px] border border-slate-100 bg-slate-50 p-3 text-left">
            <span className="flex items-center gap-2">
              <span className="min-w-0 flex-1 text-sm font-semibold break-words">{i.item_name}</span>
              <span className="text-[13px] font-semibold text-violet-800">{baht(i.monthly_amount)} / งวด</span>
              <ChevronRight size={16} className="shrink-0 text-slate-400" />
            </span>
            <ProgressBar percent={(i.paid / i.total_months) * 100} className="h-1.5 bg-slate-200 text-violet-600" />
            <span className="flex justify-between gap-2 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                งวดที่ {i.paid}/{i.total_months}
                {(i.closed || i.paidThisMonth) && <span className="rounded-full bg-emerald-50 px-2 text-[11px] font-semibold text-emerald-700">{i.closed ? 'ปิดยอดแล้ว' : 'งวดนี้จ่ายแล้ว'}</span>}
              </span>
              {!i.closed && <span>เหลืออีก {baht(i.remaining)}</span>}
            </span>
          </button>
        ))}
        {card.installments.length === 0 && <Empty>ไม่มีรายการผ่อนชำระในบัตรนี้</Empty>}
        <AddButton label="เพิ่มรายการผ่อน" onClick={() => openSheet({ kind: 'installmentForm', cardId: card.id })} />
      </Fold>

      <Fold
        title="รายจ่ายประจำที่ผูกกับบัตรนี้"
        summary={card.subscriptions.length ? `${card.subscriptions.length} รายการ · เฉลี่ย ${baht(subsMonthly)} / เดือน` : 'ยังไม่มี · แตะเพื่อเพิ่ม'}
      >
        {card.subscriptions.map((s) => (
          <button key={s.id} aria-label={`แก้ไข ${s.service_name}`} onClick={() => openSheet({ kind: 'subscriptionForm', cardId: card.id, id: s.id })} className="flex items-center gap-3 rounded-[14px] border border-slate-100 bg-slate-50 px-3 py-2.5 text-left">
            <span aria-hidden="true" className="grid size-[38px] shrink-0 place-items-center rounded-[10px] bg-violet-100 font-bold text-violet-800 uppercase">
              {[...s.service_name][0]}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold">{s.service_name}</span>
              <span className="text-xs text-muted">
                {s.cycle_months > 1 ? `${cycleLabel(s.cycle_months)} · ครั้งถัดไป ${shortDate(nextBilling(s, today))}` : `ตัดทุกวันที่ ${s.billing_day} · ครั้งถัดไป ${dayMonth(nextBilling(s, today))}`} ·{' '}
                {s.auto_record ? 'บันทึกอัตโนมัติ' : 'บันทึกเอง'}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end text-sm font-bold">
              {baht(s.monthly_amount)}
              {s.cycle_months > 1 && <span className="text-[11px] font-normal text-muted">{perCycle(s.cycle_months)}</span>}
            </span>
            <ChevronRight size={16} className="shrink-0 text-slate-400" />
          </button>
        ))}
        {card.subscriptions.length === 0 && <Empty>ยังไม่มีรายจ่ายประจำที่ผูกกับบัตรนี้</Empty>}
        <AddButton label="เพิ่มรายจ่ายประจำ" onClick={() => openSheet({ kind: 'subscriptionForm', cardId: card.id })} />
      </Fold>

      <div className="grid grid-cols-2 gap-2.5">
        <div className="flex flex-col gap-0.5 rounded-[14px] border border-slate-200 px-3 py-2.5">
          <span className="text-xs text-muted">วันสรุปยอดล่าสุด</span>
          <span className="text-[15px] font-bold">{shortDate(card.statementDate)}</span>
        </div>
        <div className={`flex flex-col gap-0.5 rounded-[14px] border px-3 py-2.5 ${urgent ? 'border-rose-200 bg-rose-50 text-rose-700' : 'border-slate-200'}`}>
          <span className="text-xs text-muted">วันครบกำหนดชำระ</span>
          <span className="text-[15px] font-bold">{shortDate(card.dueDate)}</span>
        </div>
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-100 pt-3.5">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col">
            <span className="flex items-center gap-1 text-xs text-muted">
              ยอดที่ยังต้องชำระ
              {/* The ::before makes the tap area larger than the icon. */}
              <button
                aria-expanded={showSource}
                aria-label="ยอดนี้คำนวณมาจากอะไร"
                onClick={() => setShowSource(!showSource)}
                className={`relative before:absolute before:-inset-3.5 ${showSource ? 'text-indigo-600' : 'text-slate-500'}`}
              >
                <Info size={16} />
              </button>
            </span>
            <span className="text-xl font-bold">{baht(card.remaining)}</span>
          </div>
          <div className="flex flex-col">
            <span className="text-xs text-muted">ขั้นต่ำ (ประมาณ)</span>
            <span className="text-xl font-bold text-slate-600">{baht(card.minimumDue)}</span>
          </div>
        </div>
        {showSource && <BillSource card={card} />}
        {card.payments.length > 0 && (
          <div className="flex flex-col gap-2 rounded-[14px] border border-emerald-100 bg-emerald-50/70 p-3 text-xs text-emerald-800">
            <div className="flex justify-between gap-2">
              <span className="font-semibold">
                ชำระแล้ว {baht(card.paidThisMonth)} จาก {baht(card.statement)}
              </span>
              <span>{Math.min(100, paidPercent).toFixed(0)}%</span>
            </div>
            <ProgressBar percent={paidPercent} className="h-1.5 bg-emerald-100 text-emerald-500" />
            {card.payments.map((t) => (
              <button key={t.id} aria-label={`แก้ไขหรือยกเลิก ${t.item_title}`} onClick={() => openSheet({ kind: 'tx', tx: t, date: new Date(t.tx_date) })} className="flex min-h-9 items-center gap-2 border-t border-dashed border-emerald-200 pt-1.5 text-left">
                <span className="min-w-0 flex-1">
                  {t.metadata.payment ? PAY_LABEL[t.metadata.payment.pay_type] : t.item_title} · {dayMonth(new Date(t.tx_date))} {timeOf(new Date(t.tx_date))} น.
                </span>
                <span className="font-bold">{baht(t.amount)}</span>
                <span className="font-semibold underline">แก้ไข/ยกเลิก</span>
              </button>
            ))}
          </div>
        )}
        {unpaid && (
          <button onClick={() => openSheet({ kind: 'pay', cardId: card.id })} className="flex h-[50px] items-center justify-center gap-2 rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white">
            <CreditCard size={18} /> ชำระบิล
          </button>
        )}
        {card.fullyPaid && (
          <div className="flex h-12 items-center justify-center gap-2 rounded-[14px] bg-emerald-50 text-[15px] font-semibold text-emerald-700">
            <Check size={16} strokeWidth={2.6} /> ชำระครบแล้วรอบนี้
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        <button onClick={() => openSheet({ kind: 'cardForm', cardId: card.id })} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700">
          <Pencil size={15} /> แก้ไขบัตร
        </button>
        {canDelete && (
          <button
            onClick={() =>
              openSheet({
                kind: 'confirm',
                title: `ลบบัตร ${card.card_name}?`,
                body: 'รายการผ่อนและรายจ่ายประจำของบัตรนี้จะถูกลบด้วย ส่วนรายการที่เคยบันทึกไว้ยังอยู่ในประวัติ',
                yes: 'ลบเลย',
                onYes: () => void deleteCard(card.id),
              })
            }
            className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 text-sm font-semibold text-rose-700"
          >
            <Trash2 size={15} /> ลบบัตร
          </button>
        )}
      </div>
    </section>
  )
}

/** Explains what the amount due is made of. */
function BillSource({ card }: { card: CardView }) {
  const { normal, installments, subscriptions } = card.billParts
  const rows = [
    ['ยอดรูดใช้จ่าย (รวมยอดค้างเดิม)', normal],
    ['+ ยอดผ่อนชำระเดือนนี้', installments],
    ['+ รายจ่ายประจำที่ตัดแล้วเดือนนี้', subscriptions],
  ] as const
  return (
    <div role="region" aria-label="ที่มาของยอดที่ยังต้องชำระ" className="flex flex-col gap-2 rounded-[14px] border border-slate-200 bg-slate-50 px-3.5 py-3 text-[13px] text-slate-700">
      <span className="text-xs font-bold">ยอดนี้คำนวณจาก</span>
      {rows.map(([label, amount]) => (
        <div key={label} className="flex justify-between gap-2">
          <span>{label}</span>
          <span className="font-semibold">{baht(amount)}</span>
        </div>
      ))}
      {card.paidThisMonth > 0 && (
        <div className="flex justify-between gap-2 text-emerald-700">
          <span>− ชำระแล้วเดือนนี้</span>
          <span className="font-semibold">{baht(card.paidThisMonth)}</span>
        </div>
      )}
      <div className="flex justify-between gap-2 border-t border-dashed border-slate-300 pt-2 font-bold text-slate-900">
        <span>ยอดที่ยังต้องชำระ (ประมาณ)</span>
        <span>{baht(card.remaining)}</span>
      </div>
      <span className="text-[11px] leading-normal text-muted">ขั้นต่ำ = 8% ของยอดรูดและรายจ่ายประจำ (อย่างน้อย ฿500) + ยอดผ่อนเดือนนี้{card.paidThisMonth > 0 && ' − ที่ชำระแล้ว'}</span>
      <div className="flex items-start gap-1.5 rounded-[10px] bg-amber-50 px-2.5 py-2 text-[11px] leading-normal text-amber-800">
        <CircleAlert size={14} className="mt-px shrink-0" />
        <span>เป็นการประมาณการจากข้อมูลที่บันทึกในแอปเท่านั้น ยอดจริงให้ยึดตามใบแจ้งยอดของธนาคาร ซึ่งอาจมีดอกเบี้ย ค่าธรรมเนียม หรือรายการที่ไม่ได้บันทึกไว้</span>
      </div>
    </div>
  )
}

const LIMIT_COLORS = { normal: 'bg-indigo-500', installments: 'bg-violet-300', others: 'bg-slate-400', loans: 'bg-amber-500' }

/** A bar of the parts, as wide as the whole. */
function PartsBar({ parts }: { parts: { percent: number; color: string }[] }) {
  return (
    <span aria-hidden="true" className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
      {parts.map((p) => (
        <span key={p.color} style={{ width: `${Math.max(0, p.percent)}%` }} className={`h-full shrink-0 ${p.color}`} />
      ))}
    </span>
  )
}

function LimitBar({ use, open, onToggle }: { use: LimitUse; open: boolean; onToggle: () => void }) {
  const over = use.free < 0
  return (
    <button aria-expanded={open} onClick={onToggle} className="flex w-full flex-col gap-2 rounded-[14px] border border-slate-200 bg-slate-50 px-3 py-2.5 text-left">
      <span className="flex w-full items-center gap-2">
        <span className="min-w-0 flex-1 text-xs text-slate-600">
          {use.shared ? 'วงเงินร่วม ' : 'วงเงิน '}
          <b className="font-bold text-slate-900">{baht(use.limit)}</b> ·{' '}
          <span className={`font-semibold ${over ? 'text-rose-700' : 'text-emerald-700'}`}>{over ? `เกินวงเงิน ${baht(-use.free)}` : `ว่าง ${baht(use.free)}`}</span>
        </span>
        <span className="shrink-0 text-xs font-semibold text-indigo-700">{open ? 'ซ่อน' : 'ดูรายละเอียด'}</span>
        <ChevronDown size={14} strokeWidth={2.6} aria-hidden="true" className={`shrink-0 text-indigo-700 ${open ? 'rotate-180' : ''}`} />
      </span>
      <PartsBar
        parts={[
          { percent: use.bar.normal, color: LIMIT_COLORS.normal },
          { percent: use.bar.installments, color: LIMIT_COLORS.installments },
          { percent: use.bar.others, color: LIMIT_COLORS.others },
        ]}
      />
    </button>
  )
}

function PartRow({ color, label, note, amount, className = '' }: { color: string; label: string; note?: string; amount: string; className?: string }) {
  return (
    <div role="listitem" className={`flex items-center gap-2 text-[13px] ${className}`}>
      <span className={`size-2.5 shrink-0 rounded-[3px] ${color}`} />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-slate-700">{label}</span>
        {note && <span className="text-[11px] text-muted">{note}</span>}
      </span>
      <span className="shrink-0 font-bold">{amount}</span>
    </div>
  )
}

function LimitParts({ use, otherNames }: { use: LimitUse; otherNames: string }) {
  const over = use.free < 0
  return (
    <div className="flex flex-col gap-2 px-1 pt-0.5">
      <div role="list" aria-label="วงเงินแบ่งเป็น" className="flex flex-col gap-2">
        <PartRow color={LIMIT_COLORS.normal} label="รูดปกติ" amount={baht(use.normal)} />
        <PartRow color={LIMIT_COLORS.installments} label="ผ่อนคงเหลือ" note="ธนาคารกันวงเงินไว้" amount={baht(use.installments)} />
        {use.shared && <PartRow color={LIMIT_COLORS.others} label={`ใช้โดย ${otherNames}`} amount={baht(use.others)} />}
        <div role="listitem" className={`flex items-center gap-2 text-[13px] ${over ? 'text-rose-700' : 'text-emerald-700'}`}>
          <span className="size-2.5 shrink-0 rounded-[3px] border-[1.5px] border-slate-400 bg-white" />
          <span className="flex-1">{over ? 'เกินวงเงิน' : 'ว่าง'}</span>
          <span className="font-bold">{over ? `−${baht(-use.free)}` : baht(use.free)}</span>
        </div>
      </div>
      <div className="flex items-center gap-2 border-t border-dashed border-slate-300 pt-2 text-xs text-muted">
        <span className="flex-1">รวมทุกบรรทัด = {use.shared ? 'วงเงินร่วม' : 'วงเงิน'}</span>
        <span className="font-bold text-slate-900">{baht(use.limit)}</span>
      </div>
      <span className="text-[11px] leading-normal text-muted">“ยอดรูดใช้จ่ายปกติ” ด้านบนคือยอดรูดอย่างเดียว ยอดผ่อนคงเหลือไม่รวมอยู่ในนั้น แต่ใช้วงเงินของบัตรไปแล้ว</span>
    </div>
  )
}

function DebtSummary({ cards, loans, due }: { cards: CardView[]; loans: LoanView[]; due: number }) {
  const d = debtParts(cards, loans.map((l) => l.balance))
  const pct = (n: number) => (d.total > 0 ? (n / d.total) * 100 : 0)
  return (
    <section aria-label="หนี้ทั้งหมด" className="mx-4 mt-3 flex shrink-0 flex-col gap-3 rounded-[20px] border border-slate-200 bg-white p-4">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[15px] font-bold">หนี้คงเหลือทั้งหมด</span>
        <span className="text-[22px] font-bold tracking-tight">{baht(d.total)}</span>
      </div>
      <PartsBar
        parts={[
          { percent: pct(d.normal), color: LIMIT_COLORS.normal },
          { percent: pct(d.installments), color: LIMIT_COLORS.installments },
          { percent: pct(d.loans), color: LIMIT_COLORS.loans },
        ]}
      />
      <div role="list" className="flex flex-col gap-2">
        <PartRow color={LIMIT_COLORS.normal} label="ยอดรูดบัตรเครดิต" note={`${cards.length} ใบ · ยอดที่ยังไม่ได้ชำระ`} amount={baht(d.normal)} />
        <PartRow color={LIMIT_COLORS.installments} label="ผ่อนในบัตรคงเหลือ" note="งวดที่ยังเหลือทั้งหมด" amount={baht(d.installments)} />
        <PartRow color={LIMIT_COLORS.loans} label="สินเชื่อคงเหลือ" note={`${loans.length} รายการ · บ้าน / รถ / ส่วนบุคคล`} amount={baht(d.loans)} />
      </div>
      <div className="flex justify-between gap-2 border-t border-dashed border-slate-300 pt-2.5 text-[13px]">
        <span className="text-slate-600">ต้องจ่ายเดือนนี้</span>
        <span className="font-bold text-indigo-700">{baht(due)}</span>
      </div>
    </section>
  )
}

/** "สินเชื่อรถ", "สินเชื่อบ้าน"...; a personal loan is already "สินเชื่อส่วนบุคคล". */
const loanLabel = (type: LoanView['type']) => (type === 'personal' ? loanStyle(type).label : `สินเชื่อ${loanStyle(type).short}`)

function PayoffPlan({ cards, loans }: { cards: CardView[]; loans: LoanView[] }) {
  const strategy = useData((s) => s.profile?.payoff_strategy ?? 'AVALANCHE')
  const order = payoffOrder(cards, loans, strategy)
  const options = [
    { id: 'AVALANCHE' as const, label: 'ดอกเบี้ยแพงก่อน', name: 'Avalanche', icon: <Flame size={16} /> },
    { id: 'SNOWBALL' as const, label: 'ยอดน้อยก่อน', name: 'Snowball', icon: <Snowflake size={16} /> },
  ]
  return (
    <section aria-label="ลำดับการปิดหนี้ที่แนะนำ" className="mx-4 mt-3 flex shrink-0 flex-col gap-3 rounded-[20px] border border-slate-200 bg-white px-4 pt-2 pb-2">
      <SectionHead title="ลำดับการปิดหนี้ที่แนะนำ" summary={`${strategy === 'AVALANCHE' ? 'ดอกเบี้ยแพงก่อน' : 'ยอดน้อยก่อน'}${order.length ? ` · ปิด ${order[0].name} ก่อน` : ''}`} />
      <div role="group" aria-label="วิธีจัดลำดับการปิดหนี้" className="grid grid-cols-2 gap-1 rounded-[14px] bg-slate-100 p-1">
        {options.map((o) => (
          <button key={o.id} aria-pressed={strategy === o.id} onClick={() => changeStrategy(o.id)} className={`flex h-[50px] items-center justify-center gap-1.5 rounded-[10px] ${strategy === o.id ? 'bg-white shadow-sm' : 'text-slate-600'}`}>
            {o.icon}
            <span className="flex flex-col items-start leading-tight">
              <span className="text-[13px] font-semibold">{o.label}</span>
              <span className="text-[10px]">{o.name}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="text-xs leading-relaxed text-muted">
        {strategy === 'AVALANCHE'
          ? 'รวมบัตรและสินเชื่อ เรียงจากดอกเบี้ยสูงสุด จ่ายขั้นต่ำหรือค่างวดทุกก้อน แล้วโปะก้อนบนสุดก่อน ประหยัดดอกเบี้ยรวมได้มากที่สุด'
          : 'รวมบัตรและสินเชื่อ เรียงจากยอดคงเหลือน้อยสุด ปิดได้ไวทีละก้อน เห็นความคืบหน้าเร็ว ช่วยให้มีกำลังใจ'}
      </p>
      {order.length === 0 && <Empty>ไม่มีหนี้คงค้าง</Empty>}
      <div className="flex flex-col">
        {order.map((d, i) => (
          <div key={`${d.kind}-${d.id}`} className="flex items-center gap-3 border-b border-slate-100 py-2.5 last:border-0">
            <span className={`grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold ${i === 0 ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{i + 1}</span>
            {d.kind === 'card' ? (
              <CardSwatch color={d.card.card_color} className="h-4 w-6 rounded-[3px]" />
            ) : (
              <span aria-hidden="true" style={{ background: loanStyle(d.loan.type).fg }} className="h-4 w-6 shrink-0 rounded-[3px]" />
            )}
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-semibold break-words">{d.name}</span>
              <span className="text-[11px] font-medium text-slate-500">{d.kind === 'card' ? 'บัตร' : loanLabel(d.loan.type)}</span>
              <span className="text-xs text-muted">
                {d.kind === 'loan' && d.loan.interest_rate == null ? 'ไม่ระบุดอกเบี้ย' : `ดอกเบี้ย ${d.rate}%/ปี`} · คงเหลือ {baht(d.balance)}
              </span>
            </div>
            {i === 0 && <span className="shrink-0 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700">ปิดก่อน</span>}
          </div>
        ))}
      </div>
    </section>
  )
}

/** Loans: home, car, personal. Each month's payment is ticked off here and recorded as an expense. */
function LoanList({ loans }: { loans: LoanView[] }) {
  const monthly = round2(loans.filter((l) => !l.closed).reduce((n, l) => n + l.monthly_amount, 0))
  return (
    <section aria-label="สินเชื่อ" className="mx-4 mt-3 flex shrink-0 flex-col rounded-[20px] border border-slate-200 bg-white px-4 py-2">
      <SectionHead title={`สินเชื่อ ${loans.length} รายการ`} summary={loans.length ? `ค่างวดรวม ${baht(monthly)} / เดือน` : 'ผ่อนบ้าน ผ่อนรถ หรือสินเชื่อส่วนบุคคล'} />
        <div className="flex flex-col pb-2">
          {loans.map((l, i) => (
            <LoanRow key={l.id} loan={l} first={i === 0} />
          ))}
          <button
            onClick={() => openSheet({ kind: 'loanForm' })}
            className={`flex min-h-12 items-center gap-2.5 text-left text-sm font-semibold text-orange-800 ${loans.length ? 'border-t border-slate-100 pt-2' : ''}`}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-[10px] border-[1.5px] border-dashed border-orange-300">
              <Plus size={16} />
            </span>
            เพิ่มสินเชื่อ บ้าน / รถ / ส่วนบุคคล
          </button>
        </div>
    </section>
  )
}

function LoanRow({ loan: l, first }: { loan: LoanView; first: boolean }) {
  const style = loanStyle(l.type)
  const overdue = l.due > 0 && l.dueIn < 0
  const dueText = l.dueIn === 0 ? 'ตัดวันนี้' : overdue ? `ถึงกำหนดแล้ว (วันที่ ${l.dueDate.getDate()})` : `อีก ${l.dueIn} วัน`
  return (
    <div className={`flex flex-col gap-2 py-3 ${first ? '' : 'border-t border-slate-100'}`}>
      <button aria-label={`แก้ไข ${l.name}`} onClick={() => openSheet({ kind: 'loanForm', id: l.id })} className="flex items-center gap-3 text-left">
        <span aria-hidden="true" style={{ background: style.bg, color: style.fg }} className="grid size-[38px] shrink-0 place-items-center rounded-[10px] text-[13px] font-bold">
          {style.short.slice(0, 2)}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold">{l.name}</span>
          <span className="truncate text-xs text-muted">
            {l.lender ? `${l.lender} · ` : ''}ตัดทุกวันที่ {l.due_day}
            {l.interest_rate ? ` · ${l.interest_rate}%` : ''}
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end">
          <span className="text-sm font-bold">{baht(l.balance)}</span>
          <span className="text-[11px] text-muted">{l.type === 'car' ? 'ยอดคงเหลือ' : 'เงินต้นคงเหลือ'}</span>
        </span>
      </button>
      {l.total_months && (
        <div className="flex flex-col gap-1">
          <ProgressBar percent={(l.paid / l.total_months) * 100} className="h-1.5 bg-slate-100 text-orange-500" />
          <span className="text-xs text-muted">
            งวด {l.paid}/{l.total_months}
            {l.endMonth ? ` · ผ่อนครบประมาณ ${monthShort(l.endMonth)}` : ''}
          </span>
        </div>
      )}
      {l.closed ? (
        <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <Check size={14} strokeWidth={2.6} /> ผ่อนครบแล้ว
        </span>
      ) : l.paidTx ? (
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <Check size={14} strokeWidth={2.6} /> งวดนี้จ่ายแล้ว {baht(l.paidTx.amount)}
          </span>
          <button onClick={() => l.paidTx && void deleteTransaction(l.paidTx.id)} className="-my-2 h-10 px-2 text-xs font-semibold text-slate-600 underline">
            ยกเลิก
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <button onClick={() => void payLoan(l)} className="flex h-10 items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3.5 text-[13px] font-semibold text-orange-800">
            <Check size={15} /> จ่ายงวดนี้แล้ว {baht(l.monthly_amount)}
          </button>
          <span className={`text-xs ${overdue ? 'font-semibold text-amber-700' : 'text-muted'}`}>{dueText}</span>
        </div>
      )}
    </div>
  )
}
