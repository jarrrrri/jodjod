import { ArrowLeftRight, ArrowUp, Bell, Check, ChevronRight, CircleCheck, CreditCard, ImagePlus, LoaderCircle, Minus, Plus, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CardSwatch } from '../../components/ui/Sheet'
import { CategoryBadge } from '../../components/ui/CategoryBadge'
import { cashSummary, round2, type CardView } from '../../lib/calculators'
import { baht, shortDate, signed, timeOf } from '../../lib/format'
import { parseMessage } from '../../lib/multiParser'
import { logMessage, setDirection, useCardViews, useData } from '../../store/data'
import { openSheet, showToast, useUi } from '../../store/ui'
import type { Transaction } from '../../types/database'
import { AccountButton } from '../auth/Account'
import { readSlip } from '../qr-slip-scanner/readSlip'

interface Group {
  id: string
  at: Date
  text: string | null
  items: Transaction[]
}

/** Items typed in one message are shown as one chat bubble. */
function groupMessages(transactions: Transaction[]): Group[] {
  const groups = new Map<string, Transaction[]>()
  for (const t of transactions) {
    const id = t.metadata.message_id ?? t.id
    groups.set(id, [...(groups.get(id) ?? []), t])
  }
  return [...groups]
    .map(([id, items]) => {
      items.sort((a, b) => (a.metadata.item_index ?? 0) - (b.metadata.item_index ?? 0))
      const first = items[0]
      const at = new Date(Math.min(...items.map((t) => new Date(t.tx_date).getTime())))
      const text = first.type === 'CARD_BILL_PAYMENT' || first.metadata.subscription_id ? null : (first.metadata.message_text ?? `${first.item_title} ${first.amount}`)
      return { id, at, text, items }
    })
    .sort((a, b) => a.at.getTime() - b.at.getTime())
}

const PAGE = 40

export function ChatTab() {
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  const cards = useCardViews()
  const [unread, setUnread] = useState<Group[]>([]) // messages without an amount; never saved
  const [limit, setLimit] = useState(PAGE)
  const feed = useRef<HTMLDivElement>(null)

  const groups = useMemo(
    () => [...groupMessages(transactions), ...unread].sort((a, b) => a.at.getTime() - b.at.getTime()),
    [transactions, unread],
  )
  const lastId = groups.at(-1)?.id
  useLayoutEffect(() => {
    feed.current?.scrollTo({ top: feed.current.scrollHeight })
  }, [lastId])

  const shown = groups.slice(-limit)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <Summary cards={cards} />
      <div ref={feed} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {groups.length > limit && (
          <button onClick={() => setLimit(limit + PAGE)} className="h-10 shrink-0 self-center rounded-full bg-white px-4 text-[13px] font-semibold text-indigo-700">
            ดูรายการก่อนหน้า
          </button>
        )}
        {groups.length === 0 && (
          <div className="m-auto flex max-w-64 flex-col gap-1 text-center">
            <p className="font-semibold">เริ่มจดรายการแรก</p>
            <p className="text-[13px] leading-relaxed text-muted">พิมพ์หลายรายการในข้อความเดียวได้ เช่น “ข้าว 40, กาแฟ 65” หรือจดรายรับ “เงินเดือน 30000”</p>
          </div>
        )}
        {shown.map((g, i) => {
          const day = g.at.toDateString()
          const newDay = i === 0 || shown[i - 1].at.toDateString() !== day
          return (
            <div key={g.id} className="flex shrink-0 flex-col gap-4">
              {newDay && (
                <div className="self-center rounded-full bg-slate-200/80 px-3 py-0.5 text-[11px] text-slate-600">
                  {day === today.toDateString() && 'วันนี้ · '}
                  {shortDate(g.at)}
                </div>
              )}
              <MessageGroup group={g} cards={cards} isLast={g.id === lastId} />
            </div>
          )
        })}
      </div>
      <Composer cards={cards} onUnread={(text) => setUnread((u) => [...u, { id: crypto.randomUUID(), at: new Date(), text, items: [] }])} />
    </div>
  )
}

function Summary({ cards }: { cards: CardView[] }) {
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  const { income, cashLeft, afterCards } = useMemo(() => cashSummary(transactions, cards, today), [transactions, cards, today])
  const due = cards.filter((c) => c.remaining > 0 && c.dueIn <= 7).sort((a, b) => a.dueIn - b.dueIn)
  const color = afterCards < 0 ? 'text-rose-700' : afterCards < income * 0.15 ? 'text-amber-700' : 'text-emerald-700'
  return (
    <header className="flex shrink-0 flex-col gap-2.5 border-b border-slate-200 bg-white px-5 py-3.5">
      <div className="flex min-h-10 items-center gap-2">
        <h1 className="flex-1 text-[15px] font-semibold whitespace-nowrap text-slate-600">แชทจดบันทึก</h1>
        {due[0] && (
          <button
            onClick={() => useUi.setState({ tab: 'cards', cardId: due[0].id })}
            className="flex h-10 min-w-0 items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700"
          >
            <Bell size={15} className="shrink-0" />
            <span className="truncate">
              บิล {due[0].bank_name === 'อื่นๆ' ? due[0].card_name : due[0].bank_name} {due[0].dueIn === 0 ? 'ครบวันนี้' : `ครบในอีก ${due[0].dueIn} วัน`}
              {due.length > 1 && ` · +${due.length - 1}`}
            </span>
          </button>
        )}
        <AccountButton />
      </div>
      <div className="flex items-end justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs text-muted">เงินสดคงเหลือเดือนนี้</span>
          <span className="text-[28px] leading-tight font-bold tracking-tight">{baht(cashLeft)}</span>
        </div>
        <div className="flex flex-col items-end gap-0.5">
          <span className="text-xs text-muted">หลังหักบิลบัตรเดือนนี้</span>
          <span className={`font-bold ${color}`}>{baht(afterCards)}</span>
        </div>
      </div>
    </header>
  )
}

const signedAmount = (t: Transaction) => (t.type === 'INCOME' ? t.amount : -t.amount)

function MessageGroup({ group, cards, isLast }: { group: Group; cards: CardView[]; isLast: boolean }) {
  const { items, text, at } = group
  const payment = items[0]?.type === 'CARD_BILL_PAYMENT' ? items[0] : null
  const methods = [...new Map(items.map((t) => [t.payment_method === 'CREDIT_CARD' ? (t.card_id ?? t.card_name_snapshot) : 'cash', t])).values()]
  const charged = methods.filter((t) => t.payment_method === 'CREDIT_CARD')
  const allIncome = items.every((t) => t.type === 'INCOME')
  const edited = items.some((t) => t.is_edited)
  const cardOf = (t: Transaction) => cards.find((c) => c.id === t.card_id)
  const payCard = payment && cardOf(payment)
  return (
    <div className="flex flex-col gap-2">
      {text !== null && (
        <div className="flex max-w-[80%] flex-col items-end gap-1 self-end">
          <div className={`rounded-[18px] rounded-br px-3.5 py-2 text-[15px] leading-normal break-words whitespace-pre-wrap text-white ${charged.length ? 'bg-indigo-600' : 'bg-emerald-700'}`}>{text}</div>
          <span className="text-[11px] text-muted">{timeOf(at)}</span>
        </div>
      )}
      <div className="flex w-[292px] max-w-full flex-col gap-2.5 rounded-[18px] rounded-tl border border-slate-200 bg-white px-3.5 py-3 shadow-xs">
        {items.length === 0 ? (
          <span className="text-[13px] text-amber-700">ไม่พบจำนวนเงินในข้อความ ลองพิมพ์แบบ “ข้าว 40”</span>
        ) : (
          <>
            <div className="flex items-center gap-1.5">
              <CircleCheck size={16} className="shrink-0 text-emerald-700" />
              <span className="shrink-0 text-xs font-semibold text-emerald-700">{allIncome ? 'บันทึกเป็นรายรับแล้ว' : 'บันทึกรายการแล้ว'}</span>
              <span className="min-w-0 flex-1 truncate text-[11px] text-muted">
                · {edited ? 'แก้ไขแล้ว' : payment ? 'จากการชำระบิล' : items[0].metadata.subscription_id ? 'subscription ตัดอัตโนมัติ' : items[0].metadata.message_id ? 'จัดหมวดอัตโนมัติ' : items[0].metadata.slip ? 'จากสลิป' : 'เพิ่มเอง'}
              </span>
              <span className="shrink-0 text-[11px] text-muted">{timeOf(at)}</span>
            </div>
            {isLast && !payment && (
              <div className="flex items-center gap-1.5 rounded-[10px] bg-slate-50 px-2.5 py-1.5 text-[11px] leading-normal text-slate-600">
                <ArrowLeftRight size={13} className="shrink-0" />
                <span>ประเภทผิด? สลับ “− จ่าย / + รับ” ด้านล่าง · แตะรายการเพื่อแก้ไข</span>
              </div>
            )}
            {items.map((t) => (
              <button
                key={t.id}
                aria-label={`แก้ไขหรือลบ ${t.item_title} ${signed(signedAmount(t))}`}
                onClick={() => openSheet({ kind: 'tx', tx: t, date: new Date(t.tx_date) })}
                className="flex w-full items-center gap-2.5 py-0.5 text-left"
              >
                <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                  <span className="max-w-full text-[15px] font-semibold break-words">{t.item_title}</span>
                  <CategoryBadge category={t.category} />
                </span>
                <span className={`shrink-0 font-bold ${t.type === 'INCOME' ? 'text-emerald-700' : ''}`}>{signed(signedAmount(t))}</span>
                <ChevronRight size={16} className="shrink-0 text-slate-400" />
              </button>
            ))}
            {items.length > 1 && (
              <div className="flex justify-between border-t border-dashed border-slate-200 pt-1.5 text-[13px] font-semibold text-slate-700">
                <span>รวม</span>
                <span>{signed(round2(items.reduce((sum, t) => sum + signedAmount(t), 0)))}</span>
              </div>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              {!payment && (
                <div role="group" aria-label="ประเภทรายการ" className="flex shrink-0 rounded-full bg-slate-100 p-[3px]">
                  <DirectionButton active={items.every((t) => t.type === 'EXPENSE')} color="text-rose-700" onClick={() => void setDirection(items, false)}>
                    − จ่าย
                  </DirectionButton>
                  <DirectionButton active={allIncome} color="text-emerald-700" onClick={() => void setDirection(items, true)}>
                    + รับ
                  </DirectionButton>
                </div>
              )}
              {methods.map((t) =>
                t.payment_method === 'CREDIT_CARD' ? (
                  <span key={t.id} className="flex items-center gap-1.5 rounded-full bg-indigo-50 py-1 pr-2.5 pl-1.5 text-xs font-semibold text-indigo-700">
                    <CardSwatch color={cardOf(t)?.card_color ?? '#94A3B8'} className="h-3 w-[18px] rounded-[3px]" />
                    {cardOf(t)?.card_name ?? `${t.card_name_snapshot} (ลบแล้ว)`}
                  </span>
                ) : (
                  <span key={t.id} className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                    <span className="size-2 rounded-full bg-emerald-500" />
                    {allIncome ? 'เข้าบัญชี/เงินสด' : 'โอน/เงินสด'}
                  </span>
                ),
              )}
            </div>
            {payCard && (
              <Note className="bg-indigo-50 text-indigo-800" icon={<Minus size={14} className="shrink-0" />}>
                หักออกจากยอดบัตร {payCard.card_name} แล้ว · {payCard.remaining > 0 ? `ยังต้องชำระอีก ${baht(payCard.remaining)}` : 'ชำระครบแล้ว'}
              </Note>
            )}
            {charged.map((t) => {
              const card = cardOf(t)
              return (
                card && (
                  <Note key={t.id} className="bg-violet-50 text-violet-800" icon={<Plus size={14} className="shrink-0" />}>
                    บวกเข้ายอดหนี้บัตร {card.card_name} แล้ว · ยอดรูดตอนนี้ {baht(card.normal)}
                  </Note>
                )
              )
            })}
          </>
        )}
      </div>
    </div>
  )
}

function DirectionButton({ active, color, onClick, children }: { active: boolean; color: string; onClick: () => void; children: React.ReactNode }) {
  return (
    // The ::before makes the tap area taller than the button.
    <button
      aria-pressed={active}
      onClick={onClick}
      className={`relative h-[30px] rounded-full px-3 text-xs font-bold whitespace-nowrap before:absolute before:inset-x-0 before:-inset-y-[7px] ${active ? `bg-white shadow-sm ${color}` : 'text-slate-600'}`}
    >
      {children}
    </button>
  )
}

function Note({ icon, className, children }: { icon: React.ReactNode; className: string; children: React.ReactNode }) {
  return (
    <div className={`flex items-center gap-2 rounded-[10px] px-2.5 py-2 text-xs leading-snug font-medium ${className}`}>
      {icon}
      <span>{children}</span>
    </div>
  )
}

function Composer({ cards, onUnread }: { cards: CardView[]; onUnread: (text: string) => void }) {
  const payWith = useUi((s) => s.payWith)
  const [text, setText] = useState('')
  const card = cards.find((c) => c.id === payWith)

  function send() {
    const message = text.trim()
    if (!message) return
    setText('')
    const items = parseMessage(message)
    if (!items.length) return onUnread(message)
    void logMessage(message, items, card?.id ?? null).then((saved) => {
      // Give the text back so nothing typed is lost.
      if (!saved) setText((current) => current || message)
    })
  }

  return (
    <div className="flex shrink-0 flex-col gap-2 border-t border-slate-200 bg-white py-2.5">
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-3">
        <span className="shrink-0 text-[11px] font-semibold text-muted">จ่ายด้วย</span>
        <PayChip active={!card} cash onClick={() => useUi.setState({ payWith: null })}>
          <span className="size-[9px] rounded-full bg-emerald-500" />
          โอน/เงินสด
        </PayChip>
        {cards
          .filter((c) => c.is_pinned || c.id === card?.id)
          .map((c) => (
            <PayChip key={c.id} active={c.id === card?.id} onClick={() => useUi.setState({ payWith: c.id })}>
              <CardSwatch color={c.card_color} className="h-3 w-[18px] rounded-[3px]" />
              {c.card_name}
            </PayChip>
          ))}
        <button onClick={() => openSheet({ kind: 'pins' })} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-slate-400 px-3 text-[13px] font-semibold whitespace-nowrap text-slate-700">
          <Plus size={15} />
          บัตรอื่น
        </button>
      </div>
      <div className="flex flex-col gap-1.5 px-3">
        {card && (
          <div className="flex items-center gap-2 rounded-xl bg-indigo-50 py-1 pr-1 pl-3 text-xs font-semibold text-indigo-800">
            <CreditCard size={15} className="shrink-0" />
            <span className="min-w-0 flex-1">กำลังบันทึกยอดเข้า: บัตร {card.card_name}</span>
            <button aria-label="กลับไปใช้ โอน/เงินสด" onClick={() => useUi.setState({ payWith: null })} className="grid size-8 shrink-0 place-items-center rounded-lg">
              <X size={15} />
            </button>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            send()
          }}
          className={`flex items-center gap-1.5 rounded-[22px] bg-white px-1 ${card ? 'border-2 border-indigo-500' : 'border border-slate-300'}`}
        >
          <SlipButton />
          {/* A textarea so a pasted list keeps its line breaks. */}
          <textarea
            aria-label="พิมพ์รายการค่าใช้จ่าย"
            rows={1}
            value={text}
            placeholder="พิมพ์รายการ เช่น ข้าว 40, กาแฟ 65..."
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
              e.preventDefault()
              send()
            }}
            className="field-sizing-content max-h-28 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-base leading-snug outline-none placeholder:text-sm placeholder:text-slate-400"
          />
          <button aria-label="ส่งรายการ" className={`my-1 grid size-9 shrink-0 place-items-center self-end rounded-full text-white ${card ? 'bg-indigo-600' : 'bg-emerald-700'}`}>
            <ArrowUp size={18} strokeWidth={2.6} />
          </button>
        </form>
      </div>
    </div>
  )
}

/** Picks a slip image, reads it, and opens the form to check the result. */
function SlipButton() {
  const input = useRef<HTMLInputElement>(null)
  const open = useRef(true)
  const [progress, setProgress] = useState<number | null>(null)
  useEffect(() => {
    open.current = true
    return () => {
      open.current = false
    }
  }, [])

  async function read(file: File) {
    setProgress(0)
    try {
      const slip = await readSlip(file, setProgress)
      // Don't interrupt someone who has moved to another tab.
      if (open.current) openSheet({ kind: 'tx', slip, date: slip.date ?? new Date() })
    } catch (err) {
      console.error('slip failed', err)
      showToast('เปิดรูปนี้ไม่ได้ ลองเลือกรูปอื่น')
    } finally {
      setProgress(null)
    }
  }

  const busy = progress !== null
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = '' // so the same image can be picked again
          if (file) void read(file)
        }}
      />
      <button type="button" aria-label="เพิ่มจากรูปสลิป" disabled={busy} onClick={() => input.current?.click()} className="my-1 flex h-9 min-w-9 shrink-0 items-center justify-center gap-1 self-end rounded-full text-slate-600">
        {busy ? <LoaderCircle size={20} className="animate-spin" /> : <ImagePlus size={20} />}
      </button>
      {busy && (
        <span role="status" className="shrink-0 text-xs font-semibold text-slate-600">
          กำลังอ่านสลิป{progress > 0 && ` ${progress}%`}
        </span>
      )}
    </>
  )
}

function PayChip({ active, cash, onClick, children }: { active: boolean; cash?: boolean; onClick: () => void; children: React.ReactNode }) {
  const on = cash ? 'border-emerald-500 bg-emerald-50 text-emerald-800' : 'border-indigo-500 bg-indigo-50 text-indigo-800'
  return (
    <button aria-pressed={active} onClick={onClick} className={`flex h-10 shrink-0 items-center gap-2 rounded-full border-[1.5px] px-3 text-[13px] font-semibold whitespace-nowrap ${active ? on : 'border-slate-200 text-slate-700'}`}>
      {children}
      {active && <Check size={14} strokeWidth={3} />}
    </button>
  )
}
