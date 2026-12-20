import { Check, ChevronRight, CircleAlert, CreditCard, Flame, Info, Pencil, Pin, Plus, Repeat, Snowflake, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { ProgressBar } from '../../components/ui/controls'
import { CardSwatch } from '../../components/ui/Sheet'
import { payoffOrder, round2, type CardView } from '../../lib/calculators'
import { nextBilling } from '../../lib/subscriptions'
import { baht, dayMonth, shortDate, timeOf } from '../../lib/format'
import { changeStrategy, deleteCard, PAY_LABEL, useCardViews, useData } from '../../store/data'
import { openSheet, useUi } from '../../store/ui'
import { AccountButton } from '../auth/Account'

const total = (cards: CardView[], pick: (c: CardView) => number) => round2(cards.reduce((sum, c) => sum + pick(c), 0))
const shortName = (c: CardView) => (c.bank_name === 'อื่นๆ' ? 'บัตรเครดิต' : c.bank_name)

export function CardsTab() {
  const cards = useCardViews()
  const selectedId = useUi((s) => s.cardId)
  const selected = cards.find((c) => c.id === selectedId) ?? cards[0]
  const subscriptions = useData((s) => s.subscriptions).filter((s) => s.is_active)

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-6">
      <header className="flex flex-col gap-3 px-5 pt-[18px]">
        <div className="flex items-center gap-2">
          <h1 className="flex-1 text-[22px] leading-tight font-bold">บัตรและหนี้</h1>
          <button onClick={() => openSheet({ kind: 'cardForm' })} className="flex h-10 items-center gap-1.5 rounded-full bg-indigo-600 px-3.5 text-[13px] font-semibold text-white">
            <Plus size={15} /> เพิ่มบัตร
          </button>
          <AccountButton />
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex min-w-0 flex-col gap-0.5 rounded-[14px] border border-slate-200 bg-white px-3 py-2.5">
            <span className="text-xs text-muted">ต้องจ่ายบัตรเดือนนี้</span>
            <span className="text-lg font-bold break-words text-indigo-700">{baht(total(cards, (c) => c.remaining))}</span>
          </div>
          <div className="flex min-w-0 flex-col gap-0.5 rounded-[14px] border border-slate-200 bg-white px-3 py-2.5">
            <span className="text-xs text-muted">หนี้บัตรคงค้างรวม</span>
            <span className="text-lg font-bold break-words">{baht(total(cards, (c) => c.owed))}</span>
          </div>
        </div>
        <button onClick={() => openSheet({ kind: 'subscriptions' })} className="flex items-center gap-3 rounded-[14px] border border-violet-200 bg-violet-50 p-3 text-left text-violet-900">
          <span className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-violet-100 text-violet-800">
            <Repeat size={18} />
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-bold">Subscription {subscriptions.length} รายการ</span>
            <span className="text-xs text-violet-700">{baht(round2(subscriptions.reduce((sum, s) => sum + s.monthly_amount, 0)))} / เดือน</span>
          </span>
          <span className="flex shrink-0 items-center gap-0.5 text-[13px] font-semibold text-violet-800">
            ดูทั้งหมด <ChevronRight size={18} />
          </span>
        </button>
      </header>

      <div className="flex items-center justify-between px-5 pt-3.5">
        <span className="text-[13px] font-semibold text-slate-700">บัตรทั้งหมด {cards.length} ใบ</span>
        {cards.length > 0 && <span className="text-[11px] text-muted">แตะบัตรเพื่อดูรายละเอียด</span>}
      </div>
      <div className="no-scrollbar flex shrink-0 snap-x scroll-px-5 gap-3 overflow-x-auto px-5 py-3">
        {cards.map((c) => (
          <button
            key={c.id}
            aria-pressed={c.id === selected?.id}
            aria-label={`ดูรายละเอียดบัตร ${c.card_name}`}
            onClick={() => useUi.setState({ cardId: c.id })}
            style={{ background: c.card_color }}
            className={`flex h-[150px] w-[244px] shrink-0 snap-start flex-col justify-between rounded-[18px] px-4 py-3.5 text-left text-white ${c.id === selected?.id ? 'ring-3 ring-indigo-300 ring-offset-2 ring-offset-page' : ''}`}
          >
            <span className="flex w-full items-center justify-between">
              <span className="text-sm font-bold">{shortName(c)}</span>
              {c.is_pinned && <PinBadge label="ปักหมุด" />}
            </span>
            <span className="h-[23px] w-8 rounded-[5px] bg-white/30" />
            <span className="flex w-full flex-col gap-0.5">
              <span className="text-xs tracking-wider">•••• {c.last_four_digits}</span>
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[15px] font-semibold">{c.card_name}</span>
                <span className="text-[13px] font-semibold">{baht(c.normal)}</span>
              </span>
            </span>
          </button>
        ))}
        <button onClick={() => openSheet({ kind: 'cardForm' })} className="flex h-[150px] w-[120px] shrink-0 snap-start flex-col items-center justify-center gap-2 rounded-[18px] border-2 border-dashed border-indigo-300 bg-indigo-50/50 text-[13px] font-semibold text-indigo-700">
          <span className="grid size-10 place-items-center rounded-full bg-indigo-100">
            <Plus size={20} />
          </span>
          เพิ่มบัตรใหม่
        </button>
      </div>

      {selected ? (
        <>
          <CardDetail card={selected} canDelete={cards.length > 1} />
          <PayoffPlan cards={cards} />
        </>
      ) : (
        <p className="mx-4 rounded-[20px] border border-slate-200 bg-white p-5 text-center text-[13px] leading-relaxed text-muted">เพิ่มบัตรใบแรกเพื่อติดตามยอดบิล รายการผ่อน และ subscription ใช้แค่เลข 4 หลักท้าย</p>
      )}
    </div>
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

const Empty = ({ children }: { children: ReactNode }) => <span className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] text-muted">{children}</span>

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex h-11 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-violet-300 text-sm font-semibold text-violet-800">
      <Plus size={15} /> {label}
    </button>
  )
}

function CardDetail({ card, canDelete }: { card: CardView; canDelete: boolean }) {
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
  const used = card.credit_limit > 0 ? (card.owed / card.credit_limit) * 100 : 0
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
        <SectionTitle title="ยอดรูดใช้จ่ายปกติ" right={`วงเงิน ${baht(card.credit_limit)}`} />
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="text-[26px] leading-tight font-bold tracking-tight">{baht(card.normal)}</span>
          {card.chatAdded > 0 && <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-semibold text-indigo-700">รูดเดือนนี้ {baht(card.chatAdded)}</span>}
        </div>
        <ProgressBar percent={used} className={used > 100 ? 'bg-rose-100 text-rose-600' : 'bg-indigo-50 text-indigo-500'} />
        <span className="text-xs text-muted">
          ใช้วงเงินไป {used.toFixed(0)}% (รวมยอดผ่อนคงเหลือ) · {used > 100 ? `เกินวงเงิน ${baht(round2(card.owed - card.credit_limit))}` : `ว่าง ${baht(round2(card.credit_limit - card.owed))}`}
        </span>
      </div>

      <div className="flex flex-col gap-2.5">
        <SectionTitle title="รายการผ่อนชำระ" right={`${baht(card.installmentMonthly)} / เดือน`} />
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
      </div>

      <div className="flex flex-col gap-2.5">
        <SectionTitle title="Subscription ที่ผูกกับบัตรนี้" right={`${baht(round2(card.subscriptions.reduce((sum, s) => sum + s.monthly_amount, 0)))} / เดือน`} />
        {card.subscriptions.map((s) => (
          <button key={s.id} aria-label={`แก้ไข ${s.service_name}`} onClick={() => openSheet({ kind: 'subscriptionForm', cardId: card.id, id: s.id })} className="flex items-center gap-3 rounded-[14px] border border-slate-100 bg-slate-50 px-3 py-2.5 text-left">
            <span aria-hidden="true" className="grid size-[38px] shrink-0 place-items-center rounded-[10px] bg-violet-100 font-bold text-violet-800 uppercase">
              {[...s.service_name][0]}
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold">{s.service_name}</span>
              <span className="text-xs text-muted">
                ตัดทุกวันที่ {s.billing_day} · ครั้งถัดไป {dayMonth(nextBilling(s, today))}
              </span>
            </span>
            <span className="shrink-0 text-sm font-bold">{baht(s.monthly_amount)}</span>
            <ChevronRight size={16} className="shrink-0 text-slate-400" />
          </button>
        ))}
        {card.subscriptions.length === 0 && <Empty>ยังไม่มี subscription ที่ผูกกับบัตรนี้</Empty>}
        <AddButton label="เพิ่ม Subscription" onClick={() => openSheet({ kind: 'subscriptionForm', cardId: card.id })} />
      </div>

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
                body: 'รายการผ่อนและ subscription ของบัตรนี้จะถูกลบด้วย ส่วนรายการที่เคยบันทึกไว้ยังอยู่ในประวัติ',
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
    ['+ Subscription ที่ตัดแล้วเดือนนี้', subscriptions],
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
      <span className="text-[11px] leading-normal text-muted">ขั้นต่ำ = 8% ของยอดรูดและ Subscription (อย่างน้อย ฿500) + ยอดผ่อนเดือนนี้{card.paidThisMonth > 0 && ' − ที่ชำระแล้ว'}</span>
      <div className="flex items-start gap-1.5 rounded-[10px] bg-amber-50 px-2.5 py-2 text-[11px] leading-normal text-amber-800">
        <CircleAlert size={14} className="mt-px shrink-0" />
        <span>เป็นการประมาณการจากข้อมูลที่บันทึกในแอปเท่านั้น ยอดจริงให้ยึดตามใบแจ้งยอดของธนาคาร ซึ่งอาจมีดอกเบี้ย ค่าธรรมเนียม หรือรายการที่ไม่ได้บันทึกไว้</span>
      </div>
    </div>
  )
}

function PayoffPlan({ cards }: { cards: CardView[] }) {
  const strategy = useData((s) => s.profile?.payoff_strategy ?? 'AVALANCHE')
  const order = payoffOrder(cards, strategy)
  const options = [
    { id: 'AVALANCHE' as const, label: 'ดอกเบี้ยแพงก่อน', name: 'Avalanche', icon: <Flame size={16} /> },
    { id: 'SNOWBALL' as const, label: 'ยอดน้อยก่อน', name: 'Snowball', icon: <Snowflake size={16} /> },
  ]
  return (
    <section className="mx-4 mt-4 flex shrink-0 flex-col gap-3 rounded-[20px] border border-slate-200 bg-white p-[18px]">
      <h2 className="text-[17px] font-bold">ลำดับการปิดหนี้ที่แนะนำ</h2>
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
          ? 'เรียงจากดอกเบี้ยสูงสุด จ่ายขั้นต่ำทุกใบ แล้วโปะใบบนสุดก่อน ประหยัดดอกเบี้ยรวมได้มากที่สุด'
          : 'เรียงจากยอดหนี้น้อยสุด ปิดได้ไวทีละใบ เห็นความคืบหน้าเร็ว ช่วยให้มีกำลังใจ'}
      </p>
      {order.length === 0 && <Empty>ไม่มีหนี้บัตรคงค้าง</Empty>}
      <div className="flex flex-col">
        {order.map((c, i) => (
          <div key={c.id} className="flex items-center gap-3 border-b border-slate-100 py-2.5 last:border-0">
            <span className={`grid size-7 shrink-0 place-items-center rounded-full text-[13px] font-bold ${i === 0 ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-700'}`}>{i + 1}</span>
            <CardSwatch color={c.card_color} className="h-4 w-6 rounded-[3px]" />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="text-sm font-semibold break-words">{c.card_name}</span>
              <span className="text-xs text-muted">
                ดอกเบี้ย {c.interest_rate}% · ยอดรวม {baht(c.owed)}
              </span>
            </div>
            {i === 0 && <span className="shrink-0 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700">จ่ายใบนี้ก่อน</span>}
          </div>
        ))}
      </div>
    </section>
  )
}
