import { ArrowDownUp, Check, ChevronDown, ChevronRight, CircleAlert, CreditCard, Flame, Info, Link2, Pencil, Pin, Plus, Repeat, Snowflake, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { ProgressBar } from '../../components/ui/controls'
import { CardSwatch } from '../../components/ui/Sheet'
import type { CycleView } from '../../lib/billingCycle'
import { debtParts, installmentChip, limitPools, payoffOrder, poolKey, round2, type CardView, type InstallmentView, type LimitPool } from '../../lib/calculators'
import { bahtExact, billAmount, billsToPay, dueCountdown, estimate, limitBar, nextDueLabel } from '../../lib/cycleText'
import { monthlyCost } from '../../lib/subscriptions'
import { baht, dayMonth, monthShort, shortDate } from '../../lib/format'
import { accountBalance } from '../../lib/accounts'
import { loanLabel, loanStyle, type LoanView } from '../../lib/loans'
import type { Transaction } from '../../types/database'
import { isArchived, walletsTotal } from '../../lib/wallets'
import { changeStrategy, deleteTransaction, useCardViews, useCycleViews, useData, useLoanViews } from '../../store/data'
import { openDebtPlan, openSheet, useUi, type AccountTab, type DebtTab, type Sheet } from '../../store/ui'
import { AccountList } from '../accounts/AccountList'
import { WalletList } from '../wallets/WalletList'
import { AccountButton } from '../auth/Account'
import { CardCarousel } from './CardCarousel'
import { linkedRows, net } from '../../lib/deletedLabel'
import { PaymentHistory } from './PaymentHistory'
import { payMax } from './payNote'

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
  const invested = round2(accounts.filter((a) => a.kind === 'invest' && !isArchived(a)).reduce((n, a) => n + accountBalance(a, transactions), 0))
  // JJ-94: card debt counted like the debt total (credit is not netted against installments left).
  const owed = debtParts(
    cards,
    loans.map((l) => l.balance),
  ).total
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
  const cycles = useCycleViews()
  const cycleOf = (c: CardView) => cycles.find((v) => v.card.id === c.id)
  const selectedCycle = selected && cycleOf(selected)
  const toPay = billsToPay(cycles, loans)
  const today = useUi((s) => s.today)
  // "หนี้ & แผน" moved to the goals tab (JJ-84): an old or unknown value shows the cards.
  const tab: DebtTab = useUi((s) => (s.debtTab === 'loan' ? 'loan' : 'card'))
  const debt = debtParts(
    cards,
    loans.map((l) => l.balance),
  ).total
  const tabs: { id: DebtTab; label: string; count: number }[] = [
    { id: 'card', label: 'บัตรเครดิต', count: cards.length },
    { id: 'loan', label: 'สินเชื่อ', count: loans.length },
  ]

  return (
    <>
      <div className="flex flex-col gap-3 px-5 pt-3">
        <div role="region" aria-label="บิลที่ยังต้องจ่าย" className="flex items-center justify-between gap-2 rounded-[14px] border border-slate-200 bg-white px-3.5 py-2.5">
          {toPay.total > 0 ? (
            <>
              <span className="flex min-w-0 flex-col">
                <span className="text-xs text-muted">บิลที่ยังต้องจ่าย (บัตร + สินเชื่อ)</span>
                {toPay.nextDue && <span className="text-[11px] text-muted">{nextDueLabel(toPay.nextDue, today)}</span>}
              </span>
              <span className="text-lg font-bold break-words text-indigo-700">{baht(toPay.total)}</span>
            </>
          ) : (
            <span className="text-[13px] text-muted">ไม่มีบิลที่ยังต้องจ่าย</span>
          )}
        </div>
        {debt > 0 && (
          <button onClick={openDebtPlan} className="-mt-1 flex min-h-11 items-center justify-between gap-2 rounded-[14px] px-3.5 text-left text-[13px]">
            <span className="min-w-0 text-slate-700">
              หนี้ทั้งหมด <b className="font-bold text-slate-900">{baht(debt)}</b>
            </span>
            <span className="flex shrink-0 items-center gap-0.5 font-semibold text-indigo-700">
              ดูแผนปลดหนี้ <ChevronRight size={16} />
            </span>
          </button>
        )}
      </div>

      <div role="tablist" aria-label="บัตรเครดิต และสินเชื่อ" className="mx-4 mt-3.5 grid grid-cols-2 gap-1 rounded-[14px] bg-slate-200 p-1">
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
              <button
                onClick={() => openSheet({ kind: 'sortCards' })}
                className="-my-1 -mr-2 flex h-10 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
              >
                <ArrowDownUp size={15} /> จัดลำดับ
              </button>
            )}
          </div>
          <CardCarousel cards={cards} index={selected ? cards.indexOf(selected) : 0} shared={(c) => (pools.get(poolKey(c))?.cards.length ?? 0) > 1} cycleOf={cycleOf} />
          {selected && selectedCycle ? (
            <CardDetail card={selected} cycle={selectedCycle} cycles={cycles} pool={pools.get(poolKey(selected))} />
          ) : (
            <p className="mx-4 rounded-[20px] border border-slate-200 bg-white p-5 text-center text-[13px] leading-relaxed text-muted">
              เพิ่มบัตรใบแรกเพื่อติดตามยอดบิล รายการผ่อน และรายจ่ายประจำ ใช้แค่เลข 4 หลักท้าย
            </p>
          )}
        </>
      )}
      {tab === 'loan' && <LoanList loans={loans} />}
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

export const Empty = ({ children }: { children: ReactNode }) => <span className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] text-muted">{children}</span>

function SectionHead({ title, summary }: { title: string; summary: string }) {
  return (
    <div className="flex min-h-11 flex-col justify-center gap-0.5">
      <h3 className="text-[15px] font-bold">{title}</h3>
      <span className="truncate text-xs text-muted">{summary}</span>
    </div>
  )
}

/** JJ-145: a card page row. With items the whole row opens its page; with none only "เพิ่ม" does. */
export function ItemRow({ title, count, summary, addLabel, onOpen, onAdd }: { title: string; count: number; summary: string; addLabel: string; onOpen: () => void; onAdd: () => void }) {
  const body = (
    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="text-sm font-bold">{title}</span>
      <span className="truncate text-xs text-muted">{count > 0 ? summary : 'ยังไม่มีรายการ'}</span>
    </span>
  )
  if (count === 0)
    return (
      <div className="flex min-h-11 w-full items-center gap-2.5">
        {body}
        <button aria-label={addLabel} onClick={onAdd} className="flex h-10 shrink-0 items-center gap-1 rounded-xl bg-indigo-50 px-3 text-[13px] font-semibold text-indigo-700">
          <Plus size={15} /> เพิ่ม
        </button>
      </div>
    )
  return (
    <button onClick={onOpen} className="flex min-h-11 w-full items-center gap-2.5 text-left">
      {body}
      <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600">
        <ChevronRight size={16} strokeWidth={2.4} />
      </span>
    </button>
  )
}

/** JJ-143, JJ-145: the rows charged to this card. */
export function LinkedRow({ card }: { card: CardView }) {
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  const rows = linkedRows(transactions, card.id)
  return (
    <ItemRow
      title="รายการที่ใช้บัตรนี้"
      count={rows.length}
      summary={`${rows.length} รายการ · รวม ${baht(net(rows))}`}
      addLabel="เพิ่มรายการที่ใช้บัตรนี้"
      onOpen={() => openSheet({ kind: 'cardLinked', cardId: card.id, view: true })}
      onAdd={() => openSheet({ kind: 'tx', cardId: card.id, date: today })}
    />
  )
}

function CardDetail({ card, cycle, cycles, pool }: { card: CardView; cycle: CycleView; cycles: CycleView[]; pool?: LimitPool }) {
  const subsMonthly = monthlyCost(card.subscriptions)

  return (
    <section className="mx-4 mt-1 flex shrink-0 flex-col gap-[18px] rounded-[20px] border border-slate-200 bg-white p-[18px]">
      <div className="flex min-w-0 items-center gap-2.5">
        <CardSwatch color={card.card_color} className="h-5 w-[30px] rounded" />
        <div className="flex min-w-0 flex-col">
          <h2 className="text-[17px] leading-snug font-bold break-words">{card.card_name}</h2>
          <span className="text-xs text-muted">
            •••• {card.last_four_digits} · {card.interest_rate}%/ปี
          </span>
        </div>
      </div>

      <CardLimit card={card} cycles={cycles} pool={pool} />
      <LatestBill card={card} cycle={cycle} />
      <ThisCycle cycle={cycle} />
      <LinkedRow card={card} />

      <ItemRow
        title="รายการผ่อนชำระ"
        count={card.installments.length}
        summary={`${card.installments.length} รายการ · ${baht(card.installmentMonthly)} / เดือน`}
        addLabel="เพิ่มรายการผ่อนชำระ"
        onOpen={() => openSheet({ kind: 'installments', cardId: card.id })}
        onAdd={() => openSheet({ kind: 'installmentForm', cardId: card.id })}
      />
      <ItemRow
        title="รายจ่ายประจำที่ผูกกับบัตรนี้"
        count={card.subscriptions.length}
        summary={`${card.subscriptions.length} รายการ · เฉลี่ย ${baht(subsMonthly)} / เดือน`}
        addLabel="เพิ่มรายจ่ายประจำที่ผูกกับบัตรนี้"
        onOpen={() => openSheet({ kind: 'cardSubs', cardId: card.id })}
        onAdd={() => openSheet({ kind: 'subscriptionForm', cardId: card.id })}
      />

      <div className="grid grid-cols-2 gap-2.5">
        <button
          onClick={() => openSheet({ kind: 'cardForm', cardId: card.id })}
          className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700"
        >
          <Pencil size={15} /> แก้ไขบัตร
        </button>
        <button
          onClick={() => openSheet({ kind: 'cardDelete', cardId: card.id })}
          className="flex h-11 items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 text-sm font-semibold text-rose-700"
        >
          <Trash2 size={15} /> ลบบัตร
        </button>
      </div>
    </section>
  )
}

/**
 * The limit box like a bank app (JJ-152): วงเงิน / ใช้ไป / วงเงินคงเหลือ (money rule 6) with a bar, and
 * a breakdown of this card's used from `limitParts`. A shared limit shows the pool's totals and what
 * each other card uses (JJ-150).
 */
function CardLimit({ card, cycles, pool }: { card: CardView; cycles: CycleView[]; pool?: LimitPool }) {
  const [open, setOpen] = useState(false)
  const use = limitBar(card, pool, cycles)
  const { limit, free, shared, others, parts } = use
  const over = free < 0
  const mine = (label: string) => (shared ? `ใบนี้: ${label}` : label)
  const anchoredAt = card.usedAnchored && card.used_anchor_at ? new Date(card.used_anchor_at) : null
  return (
    <section aria-label="วงเงิน" className="flex flex-col gap-2.5 rounded-[14px] border border-slate-200 bg-slate-50 px-3 py-3">
      <div className="flex items-center gap-2">
        <h3 className="min-w-0 flex-1 text-[13px] text-slate-600">
          {shared ? `วงเงินร่วม (${use.count} ใบ)` : 'วงเงิน'} <b className="font-bold text-slate-900">{baht(limit)}</b>
        </h3>
        <button onClick={() => openSheet({ kind: 'bankUpdate', cardId: card.id })} className="-my-2.5 flex min-h-10 shrink-0 items-center gap-1 text-xs font-semibold text-indigo-700">
          <Pencil size={13} /> แก้ไขยอด
        </button>
      </div>
      {shared && (
        <span className="flex items-center gap-1.5 self-start rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
          <Link2 size={13} className="shrink-0" /> ใช้วงเงินร่วมกับ {others.map((o) => o.name).join(', ')}
        </span>
      )}
      <div className="grid grid-cols-2 gap-2">
        <div className="flex flex-col">
          <span className="text-xs text-muted">ใช้ไป</span>
          <b className="text-[17px] font-bold text-slate-900">{baht(use.used)}</b>
        </div>
        <div className="flex flex-col items-end text-right">
          <span className={`text-xs ${over ? 'text-rose-700' : 'text-muted'}`}>{over ? 'เกินวงเงิน' : 'วงเงินคงเหลือ'}</span>
          <b className={`text-[17px] font-bold ${over ? 'text-rose-700' : 'text-emerald-700'}`}>{baht(Math.abs(free))}</b>
        </div>
      </div>
      <PartsBar
        parts={[
          { percent: use.bar.bill, color: LIMIT_COLORS.normal },
          { percent: use.bar.spending, color: LIMIT_COLORS.spending },
          { percent: use.bar.installments, color: LIMIT_COLORS.installments },
          { percent: use.bar.others, color: LIMIT_COLORS.others },
        ]}
      />
      <span className="text-[11px] leading-relaxed text-muted">
        {anchoredAt ? `อัปเดตจากแอปธนาคาร ${shortDate(anchoredAt)} · รวมรายการที่บันทึกหลังจากนั้นแล้ว` : 'ยอดนี้แอปคำนวณจากรายการที่บันทึก ยังไม่เคยอัปเดตจากแอปธนาคาร'}
      </span>
      <button aria-expanded={open} onClick={() => setOpen(!open)} className="-my-1 flex min-h-10 items-center gap-1 self-start text-xs font-semibold text-indigo-700">
        {open ? 'ซ่อนรายละเอียด' : 'ดูว่าใช้ไปกับอะไร'}
        <ChevronDown size={14} strokeWidth={2.6} aria-hidden="true" className={`shrink-0 ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div role="list" aria-label="ใช้ไปแบ่งเป็น" className="flex flex-col gap-2 px-1">
          <PartRow color={LIMIT_COLORS.normal} label={mine('บิลที่ยังไม่จ่าย')} amount={baht(parts.bill)} />
          <PartRow color={LIMIT_COLORS.spending} label={mine('ยอดรูดหลังตัดรอบ')} amount={baht(parts.spending)} />
          <PartRow color={LIMIT_COLORS.installments} label={mine('ผ่อน (ธนาคารกันวงเงิน)')} amount={baht(parts.installments)} />
          {others.map((o) => (
            <PartRow key={o.id} color={LIMIT_COLORS.others} label={`${o.name} ใช้ไป`} amount={baht(o.used)} />
          ))}
          <div role="listitem" className="flex items-center gap-2 border-t border-dashed border-slate-300 pt-2 text-[13px] font-semibold text-slate-900">
            <span className="flex-1">รวมใช้ไป</span>
            <span className="font-bold">{baht(use.used)}</span>
          </div>
        </div>
      )}
    </section>
  )
}

/** An amount on the latest bill: with satang when the bill is from a statement, whole baht otherwise (no `~`). */
const billText = (cycle: CycleView, n: number) => (cycle.exactSource === 'statement' || cycle.exactSource === 'edited' ? bahtExact(n) : baht(n))

/** 🧾 บิลล่าสุด: what the card owed on its latest statement date, and what is left of it. */
function LatestBill({ card, cycle: v }: { card: CardView; cycle: CycleView }) {
  const [showSource, setShowSource] = useState(false)
  const countdown = dueCountdown(v)
  const paidPercent = v.bill > 0 ? (v.paid / v.bill) * 100 : 0

  return (
    <section aria-label="บิลล่าสุด" className="flex flex-col gap-3 border-t border-slate-100 pt-3.5">
      <div className="flex items-center gap-2">
        <h3 className="text-[15px] font-bold">
          <span aria-hidden="true">🧾 </span>บิลล่าสุด
        </h3>
        {v.exactSource === 'statement' && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">จาก Statement</span>}
        {v.exactSource === 'edited' && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">แก้ยอดเอง</span>}
      </div>

      {v.state === 'noBill' ? (
        <div className="flex flex-col gap-2">
          <p className="text-[13px] leading-relaxed text-slate-700">ยังไม่มีบิล บิลแรกจะออกวันที่ {shortDate(v.nextStatementDate)}</p>
          <button onClick={() => openSheet({ kind: 'bankUpdate', cardId: card.id })} className="-my-1 min-h-10 self-start text-left text-[13px] font-semibold text-indigo-700">
            มีบิลที่ยังไม่ได้จ่ายอยู่? แก้ไขยอดตามแอปธนาคาร ›
          </button>
        </div>
      ) : (
        <>
          {v.state === 'paid' ? (
            <div className="flex flex-col gap-1">
              <span className="flex items-center gap-1.5 text-[15px] font-bold text-emerald-700">
                <Check size={16} strokeWidth={2.6} /> จ่ายครบแล้ว {baht(v.paid)}
              </span>
              {v.overpaid > 0 && <span className="text-xs text-muted">จ่ายล่วงหน้า {baht(v.overpaid)} หักจากบิลรอบหน้า</span>}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="flex flex-col">
                <span className="text-xs text-muted">ต้องจ่ายรอบนี้</span>
                <span className="text-[22px] leading-tight font-bold tracking-tight">{billAmount(v, v.due)}</span>
              </div>
              {v.due > 0 && (
                <div className="flex flex-col">
                  <span className="text-xs text-muted">ขั้นต่ำของบิลนี้</span>
                  <span className="text-[22px] leading-tight font-bold text-slate-600">{baht(v.minimum)}</span>
                </div>
              )}
            </div>
          )}

          <span className="text-xs text-muted">
            บิลวันที่ {shortDate(v.statementDate)} · ครบกำหนดจ่าย {shortDate(v.dueDate)}
            {countdown && <span className="font-semibold text-slate-600"> · {countdown}</span>}
          </span>

          {v.paid > 0 && v.state !== 'paid' && (
            <div className="flex flex-col gap-1.5 text-xs text-slate-700">
              <span className="font-semibold">
                จ่ายแล้ว {baht(v.paid)} จาก {billText(v, v.bill)}
              </span>
              <ProgressBar percent={paidPercent} className="h-1.5 bg-slate-100 text-emerald-500" />
            </div>
          )}

          <button aria-expanded={showSource} onClick={() => setShowSource(!showSource)} className="-my-1 flex min-h-10 items-center gap-1 self-start text-xs font-semibold text-indigo-700">
            <Info size={14} /> ยอดนี้คำนวณจาก
            <ChevronDown size={14} strokeWidth={2.6} aria-hidden="true" className={showSource ? 'rotate-180' : ''} />
          </button>
          {showSource && <BillSource cycle={v} />}

          {v.due > 0 && v.interestEstimate > 0 && <span className="text-xs leading-relaxed text-muted">ถ้าจ่ายไม่เต็ม ดอกเบี้ยรอบหน้า ~{baht(v.interestEstimate)} (ประมาณ) ไม่บวกเข้ายอดหนี้ในแอป</span>}
          {v.exactSource === 'statement' && v.importedAt && <span className="text-xs text-muted">ตรงกับใบแจ้งยอดที่นำเข้าเมื่อ {shortDate(new Date(v.importedAt))}</span>}
        </>
      )}

      {card.payments.length > 0 && (
        <div className="flex flex-col gap-2 rounded-[14px] border border-emerald-100 bg-emerald-50/70 p-3 text-xs text-emerald-800">
          <PaymentHistory cardId={card.id} payments={card.payments} />
        </div>
      )}

      {/* JJ-63: also with no bill or a paid one, to pay "ยอดรูดรอบนี้" ahead. */}
      {payMax(v) > 0 && (
        <button
          onClick={() => openSheet({ kind: 'pay', cardId: card.id })}
          className="flex h-[50px] items-center justify-center gap-2 rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white"
        >
          <CreditCard size={18} /> ชำระบิล
        </button>
      )}
    </section>
  )
}

/** "ยอดนี้คำนวณจาก" (R9): the parts of the latest bill, then what was paid on it. */
function BillSource({ cycle: v }: { cycle: CycleView }) {
  const b = v.breakdown
  const from = v.previousStatementDate
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1)
  const rows: [string, number, boolean][] = [
    [v.exactSource === 'statement' || v.exactSource === 'edited' ? 'ยอดตั้งต้น (ปรับให้ตรงบิลแล้ว)' : 'ยอดที่ใส่ไว้ตอนเพิ่มบัตร', b.typed, b.typed !== 0],
    ['ยอดยกมาจากบิลก่อน', b.carried, b.carried !== 0],
    [`ยอดรูด ${dayMonth(start)} – ${dayMonth(v.statementDate)}`, b.spending, true],
    ['รายจ่ายประจำ', b.subscriptions, b.subscriptions !== 0],
    ['งวดผ่อนในบิลนี้', b.installments, b.installments !== 0],
    ['− จ่ายก่อนวันตัดยอด', b.payments, b.payments !== 0],
  ]
  return (
    <div role="region" aria-label="ที่มาของยอดบิล" className="flex flex-col gap-2 rounded-[14px] border border-slate-200 bg-slate-50 px-3.5 py-3 text-[13px] text-slate-700">
      {rows
        .filter(([, , show]) => show)
        .map(([label, amount]) => (
          <div key={label} className="flex justify-between gap-2">
            <span>{label}</span>
            <span className="font-semibold">{baht(amount)}</span>
          </div>
        ))}
      <div className="flex justify-between gap-2 border-t border-dashed border-slate-300 pt-2 font-bold text-slate-900">
        <span>ยอดบิลวันที่ {dayMonth(v.statementDate)}</span>
        <span>{billAmount(v, v.bill)}</span>
      </div>
      {v.paid > 0 && (
        <>
          <div className="flex justify-between gap-2 text-emerald-700">
            <span>− จ่ายแล้ว</span>
            <span className="font-semibold">{baht(v.paid)}</span>
          </div>
          <div className="flex justify-between gap-2 font-bold text-slate-900">
            <span>ต้องจ่ายรอบนี้</span>
            <span>{billAmount(v, v.due)}</span>
          </div>
        </>
      )}
      <span className="text-[11px] leading-normal text-muted">
        {v.minimumStored ? 'ขั้นต่ำตามใบแจ้งยอด' : 'ขั้นต่ำ = 8% ของยอดรูดและรายจ่ายประจำ (อย่างน้อย ฿500) + งวดผ่อนในบิล'}
        {v.paid > 0 && ' − ที่จ่ายแล้ว'}
      </span>
      <div className="flex items-start gap-1.5 rounded-[10px] bg-amber-50 px-2.5 py-2 text-[11px] leading-normal text-amber-800">
        <CircleAlert size={14} className="mt-px shrink-0" />
        <span>เป็นการประมาณการจากข้อมูลที่บันทึกในแอปเท่านั้น ยอดจริงให้ยึดตามใบแจ้งยอดของธนาคาร ซึ่งอาจมีดอกเบี้ย ค่าธรรมเนียม หรือรายการที่ไม่ได้บันทึกไว้</span>
      </div>
    </div>
  )
}

/** 🛒 ยอดรูดรอบนี้: charged after the latest statement date, not due yet. */
function ThisCycle({ cycle: v }: { cycle: CycleView }) {
  return (
    <section aria-label="ยอดรูดรอบนี้" className="flex flex-col gap-1.5 border-t border-slate-100 pt-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-[15px] font-bold">
          <span aria-hidden="true">🛒 </span>ยอดรูดรอบนี้
        </h3>
        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">ยังไม่ต้องจ่าย</span>
      </div>
      <span className="text-[22px] leading-tight font-bold tracking-tight">{estimate(v.cycleSpend)}</span>
      <span className="text-xs text-muted">ยังเพิ่มได้จนถึงวันตัดยอด</span>
      <span className="text-xs text-muted">
        ตัดยอด {shortDate(v.nextStatementDate)} · ครบกำหนด {shortDate(v.nextDueDate)}
      </span>
    </section>
  )
}

const LIMIT_COLORS = {
  normal: 'bg-indigo-500',
  spending: 'bg-sky-400',
  installments: 'bg-violet-300',
  others: 'bg-slate-400',
  loans: 'bg-amber-500',
}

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

/** "หนี้คงเหลือทั้งหมด"; shown on the goals tab's "หนี้ & แผน" (JJ-84). */
export function DebtSummary({ cards, loans, due }: { cards: CardView[]; loans: LoanView[]; due: number }) {
  const d = debtParts(
    cards,
    loans.map((l) => l.balance),
  )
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

/** Avalanche or snowball order; shown on the goals tab's "หนี้ & แผน" (JJ-84). */
export function PayoffPlan({ cards, loans }: { cards: CardView[]; loans: LoanView[] }) {
  const strategy = useData((s) => s.profile?.payoff_strategy ?? 'AVALANCHE')
  const order = payoffOrder(cards, loans, strategy)
  const options = [
    {
      id: 'AVALANCHE' as const,
      label: 'ดอกเบี้ยแพงก่อน',
      name: 'Avalanche',
      icon: <Flame size={16} />,
    },
    {
      id: 'SNOWBALL' as const,
      label: 'ยอดน้อยก่อน',
      name: 'Snowball',
      icon: <Snowflake size={16} />,
    },
  ]
  return (
    <section aria-label="ลำดับการปิดหนี้ที่แนะนำ" className="mx-4 mt-3 flex shrink-0 flex-col gap-3 rounded-[20px] border border-slate-200 bg-white px-4 pt-2 pb-2">
      <SectionHead title="ลำดับการปิดหนี้ที่แนะนำ" summary={`${strategy === 'AVALANCHE' ? 'ดอกเบี้ยแพงก่อน' : 'ยอดน้อยก่อน'}${order.length ? ` · ปิด ${order[0].name} ก่อน` : ''}`} />
      <div role="group" aria-label="วิธีจัดลำดับการปิดหนี้" className="grid grid-cols-2 gap-1 rounded-[14px] bg-slate-100 p-1">
        {options.map((o) => (
          <button
            key={o.id}
            aria-pressed={strategy === o.id}
            onClick={() => changeStrategy(o.id)}
            className={`flex h-[50px] items-center justify-center gap-1.5 rounded-[10px] ${strategy === o.id ? 'bg-white shadow-sm' : 'text-slate-600'}`}
          >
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
export function LoanList({ loans }: { loans: LoanView[] }) {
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
        <span aria-hidden="true" className="grid size-7 shrink-0 place-items-center rounded-full bg-slate-100 text-slate-600">
          <ChevronRight size={16} strokeWidth={2.4} />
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
      {/* This month's payments stay listed once the loan is closed, so a wrong pay-off can be undone. */}
      {l.paidTx && <LoanPaymentLine tx={l.paidTx} label="งวดนี้จ่ายแล้ว" />}
      {l.extraTxs.map((t) => (
        <LoanPaymentLine key={t.id} tx={t} label="โปะเพิ่ม" />
      ))}
      {l.closed ? (
        <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <Check size={14} strokeWidth={2.6} /> ผ่อนครบแล้ว
        </span>
      ) : l.paidTx ? (
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => openSheet({ kind: 'loanPay', id: l.id, extra: true })}
            className="flex h-10 items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3.5 text-[13px] font-semibold text-orange-800"
          >
            <Plus size={15} /> โปะเพิ่ม
          </button>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => openSheet({ kind: 'loanPay', id: l.id })}
            className="flex h-10 items-center gap-1.5 rounded-full border border-orange-200 bg-orange-50 px-3.5 text-[13px] font-semibold text-orange-800"
          >
            <Check size={15} /> จ่ายค่างวด {baht(l.due)}
          </button>
          <span className={`text-xs ${overdue ? 'font-semibold text-amber-700' : 'text-muted'}`}>{dueText}</span>
        </div>
      )}
    </div>
  )
}

/** One of this month's loan payments: "แก้ยอดที่จ่าย" opens it in the transaction form, "ยกเลิกการจ่าย" deletes only it. */
function LoanPaymentLine({ tx, label }: { tx: Transaction; label: string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <span className="flex items-center gap-1.5 whitespace-nowrap text-xs font-semibold text-emerald-700">
        <Check size={14} strokeWidth={2.6} className="shrink-0" />
        <span>
          {label} {baht(tx.amount)}
        </span>
      </span>
      {/* Wraps below the amount when narrow. No side padding: the last button ends at the row's right edge. */}
      <span className="-my-2 ml-auto flex shrink-0 items-center gap-4">
        <button onClick={() => openSheet({ kind: 'tx', tx, date: new Date(tx.tx_date) })} className="h-10 text-xs font-semibold text-slate-600 underline">
          แก้ยอดที่จ่าย
        </button>
        <button onClick={() => void deleteTransaction(tx.id)} className="h-10 text-xs font-semibold text-slate-600 underline">
          ยกเลิกการจ่าย
        </button>
      </span>
    </div>
  )
}

export function InstallmentChip({ item }: { item: InstallmentView }) {
  const chip = installmentChip(item)
  if (!chip) return null
  const tone = chip.kind === 'next' ? 'bg-violet-50 text-violet-700' : 'bg-emerald-50 text-emerald-700'
  return <span className={`rounded-full px-2 text-[11px] font-semibold ${tone}`}>{chip.text}</span>
}
