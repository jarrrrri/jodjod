import { ArrowLeftRight, ArrowUp, Check, ChevronRight, CircleAlert, CircleCheck, CreditCard, FileText, Info, LoaderCircle, Mic, Minus, Pencil, PiggyBank, Plus, Repeat, Sparkles, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CardSwatch } from '../../components/ui/Sheet'
import { CategoryBadge } from '../../components/ui/CategoryBadge'
import { accountBalance } from '../../lib/accounts'
import type { CycleView } from '../../lib/billingCycle'
import { round2, type CardView } from '../../lib/calculators'
import { baht, dateInput, shortDate, signed, timeOf } from '../../lib/format'
import { importedWalletId } from '../../lib/bankStatement/review'
import { cardLabel } from '../../lib/deletedLabel'
import { isArchived, walletBalance, walletColor, walletLabel } from '../../lib/wallets'
import { keywordsAreSure, mayHaveAmount, parseMessage, type ParsedItem } from '../../lib/multiParser'
import { aiConsent } from '../../lib/consent'
import { recurringCandidate } from '../../lib/subscriptions'
import { aiAvailable } from '../../lib/aiAvailable'
import { AiLimitError, askAi } from '../../services/aiService'
import { setDirection, useCardViews, useCycleViews, useData, whenSaved } from '../../store/data'
import { openSheet, showToast, useUi } from '../../store/ui'
import type { Account, Transaction, TxMetadata } from '../../types/database'
import { useGoalCards } from '../../store/goalCelebrations'
import { useRecorder } from '../ai/useRecorder'
import { AccountButton } from '../auth/Account'
import { GoalChatCard } from '../goals/GoalChatCard'
import { SuggestPopover, SUGGEST_ID } from './SuggestPopover'
import { frequentItems, normalizeName, reshownNames } from './frequentItems'
import { loadDismissed, saveDismissed, dayKey, type Dismissed } from './suggestDismiss'
import { BillAskRow } from './BillAskRow'
import { billToAsk, leftLabel, paidInFullLine } from './billAsk'
import { useLeftToSpend } from './billActions'
import { sourceLabel } from './sourceLabel'
import { MessageRow, SelectBar, SelectButton } from './MessageRow'
import { stopSelect, useMessageSelect } from './messageSelect'
import { amountLabel, chatWallet, chatWallets, loadPickedWallet, messageWalletBalances, saveChatMessage, savePickedWallet, signedAmount, walletsOfItems, type ChatTarget } from './payFrom'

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
      // An import shows when it was made, not on the statement's dates.
      const at = first.metadata.statement ? new Date(first.metadata.statement.at) : new Date(Math.min(...items.map((t) => new Date(t.tx_date).getTime())))
      const text = first.metadata.statement || first.type === 'CARD_BILL_PAYMENT' || first.type === 'TRANSFER' || first.metadata.subscription_id || first.metadata.loan_id ? null : (first.metadata.message_text ?? `${first.item_title} ${first.amount}`)
      return { id, at, text, items }
    })
    .sort((a, b) => a.at.getTime() - b.at.getTime())
}

/** A message the AI is still working on. `text` is null for a voice clip. */
interface Waiting {
  id: string
  text: string | null
}

const PAGE = 40
/** Voice over the daily AI limit (JJ-120; 50 = DAILY_LIMIT in supabase/functions/ai-parse). */
const AI_LIMIT_TOAST = 'ใช้ AI ครบ 50 ครั้งของวันนี้แล้ว พิมพ์แทนได้เลย'

/** Messages the user said "no" to offering as a recurring item. Kept on this device only. */
const DECLINED_KEY = 'jodjai:recurring-declined'
function loadDeclined(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(DECLINED_KEY) ?? '[]')
    return Array.isArray(list) ? list.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function ChatTab() {
  const transactions = useData((s) => s.transactions)
  const accounts = useData((s) => s.accounts)
  const userId = useData((s) => s.user?.id ?? null)
  const today = useUi((s) => s.today)
  const cards = useCardViews()
  const cycles = useCycleViews()
  const ask = billToAsk(cycles)
  const [unread, setUnread] = useState<Group[]>([]) // messages without an amount; never saved
  const [waiting, setWaiting] = useState<Waiting[]>([])
  const [limit, setLimit] = useState(PAGE)
  const feed = useRef<HTMLDivElement>(null)
  const selecting = useMessageSelect((s) => s.selecting) // JJ-05
  const dropLocal = (ids: string[]) => setUnread((u) => u.filter((g) => !ids.includes(g.id)))
  useEffect(() => stopSelect, [])

  // Start with the wallet the user last picked on this device, and again when the user changes.
  const loadedFor = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    const first = loadedFor.current === undefined
    loadedFor.current = userId
    if (!first || useUi.getState().chatWalletId === null) useUi.setState({ chatWalletId: loadPickedWallet() })
  }, [userId])

  // "เหลือ ฿x" under each message, worked out once for the whole feed.
  const balances = useMemo(() => messageWalletBalances(transactions, accounts), [transactions, accounts])

  const groups = useMemo(
    () => [...groupMessages(transactions), ...unread].sort((a, b) => a.at.getTime() - b.at.getTime()),
    [transactions, unread],
  )
  const lastId = groups.at(-1)?.id
  useLayoutEffect(() => {
    feed.current?.scrollTo({ top: feed.current.scrollHeight })
  }, [lastId, waiting.length])

  const shown = groups.slice(-limit)
  const todayKey = today.toDateString()
  // Above today's messages; at the end of the feed when there are none yet.
  const askAtEnd = !shown.some((g) => g.at.toDateString() === todayKey)
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {selecting ? <SelectBar messages={shown} dropLocal={dropLocal} /> : <Summary />}
      <div ref={feed} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {groups.length > limit && (
          <button onClick={() => setLimit(limit + PAGE)} className="h-10 shrink-0 self-center rounded-full bg-white px-4 text-[13px] font-semibold text-indigo-700">
            ดูรายการก่อนหน้า
          </button>
        )}
        {groups.length === 0 && !ask && (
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
                  {day === todayKey && 'วันนี้ · '}
                  {shortDate(g.at)}
                </div>
              )}
              {newDay && day === todayKey && ask && <BillAskRow key={ask.card.id} view={ask} />}
              <MessageRow message={g} dropLocal={dropLocal}>
                <MessageGroup group={g} cards={cards} cycles={cycles} isLast={g.id === lastId} balances={balances.get(g.id)} />
              </MessageRow>
            </div>
          )
        })}
        {askAtEnd && ask && <BillAskRow key={ask.card.id} view={ask} />}
        {waiting.map((w) => (
          <div key={w.id} role="status" className="flex shrink-0 flex-col gap-2">
            {w.text !== null && <div className="max-w-[80%] self-end rounded-[18px] rounded-br bg-slate-500 px-3.5 py-2 text-[15px] leading-normal break-words whitespace-pre-wrap text-white">{w.text}</div>}
            <span className="flex items-center gap-2 self-start rounded-[18px] rounded-tl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600">
              <LoaderCircle size={15} className="animate-spin text-indigo-600" />
              {w.text === null ? 'กำลังแปลงเสียงเป็นรายการ…' : 'AI กำลังแยกรายการ…'}
            </span>
          </div>
        ))}
      </div>
      {/* Hidden, not unmounted, in select mode so a message being typed or read by AI is kept. */}
      <div className={selecting ? 'hidden' : 'contents'}>
      <Composer
        cards={cards}
        onUnread={(text) => setUnread((u) => [...u, { id: crypto.randomUUID(), at: new Date(), text, items: [] }])}
        onWait={async (text, work) => {
          const id = crypto.randomUUID()
          setWaiting((w) => [...w, { id, text }])
          try {
            return await work
          } finally {
            setWaiting((w) => w.filter((x) => x.id !== id))
          }
        }}
      />
      </div>
    </div>
  )
}

function Summary() {
  const transactions = useData((s) => s.transactions)
  const accounts = useData((s) => s.accounts)
  const chatWalletId = useUi((s) => s.chatWalletId)
  const wallet = chatWallet(accounts, chatWalletId)
  const balance = useMemo(() => (wallet ? walletBalance(wallet, transactions) : 0), [wallet, transactions])
  const left = useLeftToSpend()
  return (
    <header className="flex shrink-0 flex-col gap-2.5 border-b border-slate-200 bg-white px-5 py-3.5">
      <div className="flex min-h-10 items-center gap-2">
        <h1 className="flex-1 text-[15px] font-semibold whitespace-nowrap text-slate-600">แชทจดบันทึก</h1>
        <SelectButton />
        <AccountButton />
      </div>
      <div className="flex items-end justify-between gap-3">
        <button onClick={() => openSheet({ kind: 'leftToSpend' })} aria-label={`เหลือใช้ได้ ${leftLabel(left.value)} ดูวิธีคิด`} className="flex min-w-0 flex-col items-start gap-0.5 text-left">
          <span className="flex items-center gap-1 text-xs text-muted">
            เหลือใช้ได้ <Info size={13} className="shrink-0" />
          </span>
          <span className="text-[28px] leading-tight font-bold tracking-tight">{leftLabel(left.value)}</span>
        </button>
        <div className="flex min-w-0 flex-col items-end gap-0.5">
          <span className="max-w-full truncate text-xs text-muted">คงเหลือใน {wallet?.name ?? 'บัญชีหลัก'}</span>
          <span className={`font-bold ${balance < 0 ? 'text-rose-700' : 'text-slate-800'}`}>{baht(balance)}</span>
        </div>
      </div>
    </header>
  )
}

/** `balances`: each wallet the message was paid from or into, and its balance just after the message. */
type GroupProps = { group: Group; cards: CardView[]; cycles: CycleView[]; isLast: boolean; balances?: Map<string, number> }

function MessageGroup({ group, cards, cycles, isLast, balances }: GroupProps) {
  if (group.items[0]?.metadata.statement) return <ImportGroup group={group} cards={cards} />
  return <PlainGroup group={group} cards={cards} cycles={cycles} isLast={isLast} balances={balances} />
}

const IMPORT_SHOWN = 5

/** Rows saved from a card or bank account statement, as one compact card. */
function ImportGroup({ group, cards }: { group: Group; cards: CardView[] }) {
  const [all, setAll] = useState(false)
  const { items, at } = group
  const source = items[0].metadata.statement
  const period = source?.period ?? source?.until
  const accounts = useData((s) => s.accounts)
  const deletedCards = useData((s) => s.deletedCards)
  // JJ-44: a bank statement's rows all belong to one wallet.
  const walletId = importedWalletId(items[0])
  const into = items.filter((t) => t.type === 'INCOME')
  const names = walletId ? [walletLabel(accounts.find((a) => a.id === walletId))] : [...new Set(items.map((t) => cardLabel(t, cards, deletedCards)))]
  const spent = round2(items.filter((t) => t.type === 'EXPENSE').reduce((n, t) => n + t.amount, 0))
  const list = [...items].sort((a, b) => a.tx_date.localeCompare(b.tx_date))
  const shown = all ? list : list.slice(0, IMPORT_SHOWN)
  return (
    <div className="flex w-[292px] max-w-full flex-col gap-2.5 rounded-[18px] rounded-tl border border-slate-200 bg-white px-3.5 py-3 shadow-xs">
      <div className="flex items-center gap-1.5">
        <CircleCheck size={16} className="shrink-0 text-emerald-700" />
        <span className="shrink-0 text-xs font-semibold text-emerald-700">นำเข้า Statement แล้ว</span>
        <span className="min-w-0 flex-1 truncate text-[11px] text-muted">· บันทึกตามวันที่ในใบแจ้งยอด</span>
        <span className="shrink-0 text-[11px] text-muted">{timeOf(at)}</span>
      </div>
      <div className="flex items-center gap-2.5 rounded-xl bg-indigo-50 px-3 py-2.5 text-indigo-950">
        <FileText size={18} className="shrink-0 text-indigo-700" />
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <span className="text-[13px] font-bold">
            {items.length} รายการ · {walletId ? `รับ ${baht(round2(into.reduce((n, t) => n + t.amount, 0)))} · จ่าย ${baht(spent)}` : baht(spent)}
          </span>
          <span className="truncate text-xs text-indigo-700">
            {names.join(', ')}
            {period && ` · ${walletId ? 'ถึง' : 'รอบบิล'} ${shortDate(new Date(`${period}T12:00:00`))}`}
          </span>
        </span>
      </div>
      {shown.map((t) => (
        <button key={t.id} aria-label={`แก้ไขหรือลบ ${t.item_title} ${amountLabel(t)}`} onClick={() => openSheet({ kind: 'tx', tx: t, date: new Date(t.tx_date) })} className="flex w-full items-center gap-2.5 py-0.5 text-left">
          <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
            <span className="max-w-full truncate text-sm font-semibold">{t.item_title}</span>
            <span className="text-[11px] text-muted">{shortDate(new Date(t.tx_date))}</span>
          </span>
          <span className={`shrink-0 text-sm font-bold ${t.type === 'CARD_BILL_PAYMENT' ? 'text-indigo-700' : ''}`}>{amountLabel(t)}</span>
          <ChevronRight size={16} className="shrink-0 text-slate-400" />
        </button>
      ))}
      {list.length > IMPORT_SHOWN && (
        <button onClick={() => setAll(!all)} className="h-10 rounded-xl bg-slate-50 text-[13px] font-semibold text-indigo-700">
          {all ? 'ย่อรายการ' : `ดูอีก ${list.length - IMPORT_SHOWN} รายการ`}
        </button>
      )}
    </div>
  )
}

function PlainGroup({ group, cards, cycles, isLast, balances }: GroupProps) {
  const { items, text, at } = group
  const payment = items[0]?.type === 'CARD_BILL_PAYMENT' ? items[0] : null
  const transfer = items[0]?.type === 'TRANSFER' ? items[0] : null
  // A loan payment stays an expense of its loan.
  const loanPaid = items.some((t) => t.metadata.loan_id)
  const accounts = useData((s) => s.accounts)
  const account = accounts.find((a) => a.id === transfer?.account_id)
  const toWallet = accounts.find((a) => a.id === transfer?.to_account_id)
  const transactions = useData((s) => s.transactions)
  // The wallets the message was paid from or into; transfers say so in their own note.
  const paidFrom = transfer ? [] : walletsOfItems(items, accounts)
  const methods = [...new Map(items.map((t) => [t.payment_method === 'CREDIT_CARD' ? (t.card_id ?? t.card_name_snapshot) : 'cash', t])).values()]
  const charged = methods.filter((t) => t.payment_method === 'CREDIT_CARD')
  const allIncome = items.every((t) => t.type === 'INCOME')
  const edited = items.some((t) => t.is_edited)
  const recurring = items.some((t) => t.metadata.subscription_id)
  const cardOf = (t: Transaction) => cards.find((c) => c.id === t.card_id)
  const deletedCards = useData((s) => s.deletedCards)
  const payCard = payment && cardOf(payment)
  // The latest bill paid off in full (JJ-52), by the chat row or PaySheet alike.
  const paidInFull = payment && paidInFullLine(payment, cycles, transactions)
  // JJ-87: a debt payment saved here that closed an item or passed a % step of the debt goal.
  const goalCard = useGoalCards((s) => items.map((t) => s.cards[t.id]).find(Boolean))
  return (
    <div className="flex flex-col gap-2">
      {text !== null && (
        <div className="flex max-w-[80%] flex-col items-end gap-1 self-end">
          <div className={`rounded-[18px] rounded-br px-3.5 py-2 text-[15px] leading-normal break-words whitespace-pre-wrap text-white ${charged.length ? 'bg-indigo-600' : 'bg-emerald-700'}`}>
            {items[0]?.metadata.voice && <Mic size={14} aria-label="จากเสียงพูด" className="mr-1 inline align-[-2px]" />}
            {text}
          </div>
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
              <span className="shrink-0 text-xs font-semibold text-emerald-700">{transfer ? 'บันทึกการโอนแล้ว' : allIncome ? 'บันทึกเป็นรายรับแล้ว' : 'บันทึกรายการแล้ว'}</span>
              <span className="min-w-0 flex-1 truncate text-[11px] text-muted">
                · {edited ? 'แก้ไขแล้ว' : sourceLabel(items[0])}
              </span>
              <span className="shrink-0 text-[11px] text-muted">{timeOf(at)}</span>
            </div>
            {isLast && !payment && !transfer && !loanPaid && (
              <div className="flex items-center gap-1.5 rounded-[10px] bg-slate-50 px-2.5 py-1.5 text-[11px] leading-normal text-slate-600">
                {recurring ? <Pencil size={13} className="shrink-0" /> : <ArrowLeftRight size={13} className="shrink-0" />}
                <span>
                  {!recurring
                    ? 'ประเภทผิด? สลับ “− จ่าย / + รับ” ด้านล่าง · แตะรายการเพื่อแก้ไข'
                    : allIncome
                      ? 'ยอดไม่ตรง เช่น มี OT หรือหักภาษี? แตะรายการเพื่อแก้ยอดเดือนนี้'
                      : 'ยอดไม่ตรง? แตะรายการเพื่อแก้ยอดเดือนนี้'}
                </span>
              </div>
            )}
            {items.map((t) => (
              <button
                key={t.id}
                aria-label={`แก้ไขหรือลบ ${t.item_title} ${amountLabel(t)}`}
                onClick={() => openSheet({ kind: 'tx', tx: t, date: new Date(t.tx_date) })}
                className="flex w-full items-center gap-2.5 py-0.5 text-left"
              >
                <span className="flex min-w-0 flex-1 flex-col items-start gap-1">
                  <span className="max-w-full text-[15px] font-semibold break-words">{t.item_title}</span>
                  <CategoryBadge of={t} />
                </span>
                <span className={`shrink-0 font-bold ${t.type === 'INCOME' ? 'text-emerald-700' : t.type === 'TRANSFER' ? 'text-teal-700' : ''}`}>{amountLabel(t)}</span>
                <ChevronRight size={16} className="shrink-0 text-slate-400" />
              </button>
            ))}
            {items.length > 1 && (
              <div className="flex justify-between border-t border-dashed border-slate-200 pt-1.5 text-[13px] font-semibold text-slate-700">
                <span>รวม</span>
                <span>{signed(round2(items.reduce((sum, t) => sum + signedAmount(t), 0)))}</span>
              </div>
            )}
            {transfer ? (
              <Note className="bg-teal-50 text-teal-800" icon={<PiggyBank size={14} className="shrink-0" />}>
                {transfer.metadata.transfer === 'wallet'
                  ? walletTransferNote(account, toWallet, transactions)
                  : account
                    ? `${transfer.metadata.transfer === 'withdraw' ? 'บวกกลับเข้าเงินสด' : 'หักจากเงินสดคงเหลือ'} · ${account.name} ${isArchived(account) ? '(ลบแล้ว)' : `ตอนนี้ ${baht(accountBalance(account, transactions))}`}`
                    : 'บัญชีนี้ถูกลบแล้ว ยอดนี้ยังนับในเงินสดคงเหลือ'}
              </Note>
            ) : payment && paidFrom.length ? (
              // Nothing to switch or name here: only the line above the wallet.
              <div className="border-t border-slate-100" />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                {!payment && !recurring && !loanPaid && (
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
                      {cardLabel(t, cards, deletedCards)}
                    </span>
                  ) : (
                    // The wallet line below names where the money went.
                    !paidFrom.length && (
                      <span key={t.id} className="flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                        <span className="size-2 rounded-full bg-emerald-500" />
                        {allIncome ? 'เข้าบัญชี/เงินสด' : 'โอน/เงินสด'}
                      </span>
                    )
                  ),
                )}
              </div>
            )}
            {paidFrom.map((w) => (
              <div key={w.id} className="flex items-center gap-2 text-xs">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: walletColor(w).fg }} />
                <span className="min-w-0 flex-1 truncate font-semibold text-slate-700">
                  {allIncome ? 'เข้า' : 'จ่ายจาก'} {w.name}
                </span>
                <span className="shrink-0 text-muted">เหลือ {baht(balances?.get(w.id) ?? 0)}</span>
              </div>
            ))}
            {isLast && <SuggestRecurring group={group} />}
            {paidInFull ? (
              <Note className="bg-emerald-50 text-emerald-800" icon={<CircleCheck size={14} className="shrink-0" />}>
                {paidInFull}
              </Note>
            ) : payCard && (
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
      {goalCard && <GoalChatCard card={goalCard} />}
    </div>
  )
}

/** A move between wallets: what each of them holds now. */
function walletTransferNote(from: Account | undefined, to: Account | undefined, transactions: Transaction[]) {
  const now = (w: Account | undefined) => (!w ? 'กระเป๋าที่ลบแล้ว' : isArchived(w) ? `${w.name} (ลบแล้ว)` : `${w.name} ตอนนี้ ${baht(walletBalance(w, transactions))}`)
  return `ย้ายเงินระหว่างกระเป๋า · ${now(from)} · ${now(to)}`
}

/** Offers to set up an item of the latest message as a recurring item, until the user says no. */
function SuggestRecurring({ group }: { group: Group }) {
  const subscriptions = useData((s) => s.subscriptions)
  const [declined, setDeclined] = useState(loadDeclined)
  const item = declined.includes(group.id) ? undefined : recurringCandidate(group.items, subscriptions)
  if (!item) return null
  const income = item.type === 'INCOME'
  const date = new Date(item.tx_date)

  function decline() {
    const list = [...declined, group.id].slice(-50)
    setDeclined(list)
    try {
      localStorage.setItem(DECLINED_KEY, JSON.stringify(list))
    } catch {
      // Private mode: it is only hidden until the page is reloaded.
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3 py-2.5">
      <span className="flex gap-2 text-xs leading-normal text-violet-950">
        <Repeat size={14} className="mt-0.5 shrink-0 text-violet-700" />
        <span>
          ตั้ง “{item.item_title} {baht(item.amount)}” เป็นรายการประจำทุกวันที่ {date.getDate()} ไหม? ระบบจะบันทึก{income ? 'รายรับ' : ''}ให้เองตั้งแต่เดือนหน้า
        </span>
      </span>
      <div className="flex gap-2">
        <button
          onClick={() =>
            openSheet({
              kind: 'subscriptionForm',
              cardId: item.payment_method === 'CREDIT_CARD' ? item.card_id : null,
              draft: {
                kind: income ? 'in' : 'out',
                name: item.item_title,
                amount: item.amount,
                day: date.getDate(),
                category: { category: item.category, category_id: item.category_id },
                skipMonth: dateInput(new Date(date.getFullYear(), date.getMonth(), 1)),
                walletId: item.payment_method === 'CREDIT_CARD' ? null : (item.account_id ?? null),
              },
            })
          }
          className="h-10 flex-1 rounded-[10px] bg-violet-700 text-[13px] font-bold text-white"
        >
          ตั้งเป็นรายการประจำ
        </button>
        <button onClick={decline} className="h-10 shrink-0 rounded-[10px] border border-violet-200 bg-white px-3.5 text-[13px] font-semibold text-violet-800">
          ไม่ต้อง
        </button>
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

interface ComposerProps {
  cards: CardView[]
  onUnread: (text: string) => void
  /** Shows a waiting bubble until `work` is done. */
  onWait: <T>(text: string | null, work: Promise<T>) => Promise<T>
}

const CANCEL_DISTANCE = 70

function Composer({ cards, onUnread, onWait }: ComposerProps) {
  const payWith = useUi((s) => s.payWith)
  const consent = useData((s) => aiConsent(s.profile))
  const aiOn = aiAvailable && consent === 'yes'
  const [text, setText] = useState('')
  const [micHint, setMicHint] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const allTx = useData((s) => s.transactions)
  const [dismissed, setDismissed] = useState<Dismissed>({})
  const [focused, setFocused] = useState(false)
  const [escaped, setEscaped] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const pressedAt = useRef<number | null>(null)
  const card = cards.find((c) => c.id === payWith)
  const accounts = useData((s) => s.accounts)
  const chatWalletId = useUi((s) => s.chatWalletId)
  const wallet = chatWallet(accounts, chatWalletId)
  const wallets = useMemo(() => chatWallets(accounts, wallet), [accounts, wallet])
  /** A warning about the wallet the last message was saved into. */
  const [notice, setNotice] = useState<{ status: 'short' | 'negative'; message: string } | null>(null)
  const payingFrom = card ? `บัตร ${card.card_name}` : (wallet?.name ?? 'โอน/เงินสด')

  function pickWallet(w: Account) {
    const id = w.is_default ? null : w.id
    useUi.setState({ payWith: null, chatWalletId: id })
    savePickedWallet(id)
    setNotice(null)
  }

  function pickCard(id: string | null) {
    useUi.setState({ payWith: id })
    setNotice(null)
  }

  async function save(said: string, items: ParsedItem[], to: ChatTarget, at: Date, source: Pick<TxMetadata, 'ai' | 'voice'>) {
    const { saved, check } = await saveChatMessage(said, items, to, at, source)
    setNotice(saved && check.status !== 'ok' ? check : null)
    return saved
  }

  useEffect(() => {
    if (!micHint) return
    const timer = window.setTimeout(() => setMicHint(false), 3000)
    return () => window.clearTimeout(timer)
  }, [micHint])

  const recorder = useRecorder({
    onAudio: (audio) => void sendVoice(audio),
    onTooShort: () => setMicHint(true),
    onError: (reason) => showToast(reason === 'denied' ? 'ยังไม่ได้อนุญาตให้ใช้ไมค์ เปิดได้ในการตั้งค่าของเบราว์เซอร์' : 'เปิดไมค์ไม่ได้ พิมพ์แทนได้เลย'),
  })
  const { recording } = recorder
  const nowMs = Math.floor(Date.now() / 60_000) // the suggestions need a fresh "now" only about once a minute
  const suggestions = useMemo(
    () => frequentItems(allTx, new Date(), text, dismissed),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allTx, text, dismissed, nowMs],
  )
  const suggestOpen = focused && !escaped && !recording && suggestions.length > 0

  useEffect(() => {
    let live = true
    void loadDismissed().then((m) => live && setDismissed((cur) => ({ ...m, ...cur })))
    return () => {
      live = false
    }
  }, [])

  // A dismissed name that came back by the re-show rule loses its record, so it can be dismissed again.
  useEffect(() => {
    const back = reshownNames(allTx, new Date(), dismissed)
    if (!back.length) return
    const next = { ...dismissed }
    for (const name of back) delete next[name]
    setDismissed(next)
    void saveDismissed(next, new Date())
  }, [allTx, dismissed])

  function dismissSuggestion(name: string) {
    const next = { ...dismissed, [normalizeName(name)]: dayKey(new Date()) }
    setDismissed(next)
    void saveDismissed(next, new Date())
  }

  function pickSuggestion(name: string) {
    const value = `${name} `
    setText(value)
    setEscaped(true) // close even if a longer variant still matches; typing reopens it
    const el = input.current
    if (!el) return
    el.focus()
    requestAnimationFrame(() => el.setSelectionRange(value.length, value.length))
  }
  const showMic = aiOn && !text.trim()

  /** Waits for the AI with a bubble in the chat. Null: it failed, or the account was switched meanwhile. */
  async function ask(shown: string | null, input: () => Promise<{ text: string } | { audio: string }>) {
    const user = useData.getState().user?.id
    const work = async () => {
      // The server checks the saved consent and categories.
      await whenSaved()
      return askAi(await input(), useData.getState().categories)
    }
    let limit = false
    const answer = await onWait(shown, work()).catch((err: unknown) => {
      limit = err instanceof AiLimitError
      if (!limit) console.error('ai failed', err)
      return null
    })
    return { answer, limit, sameUser: useData.getState().user?.id === user }
  }

  async function send() {
    const message = text.trim()
    if (!message) return
    setText('')
    const at = new Date()
    const to: ChatTarget = { cardId: card?.id ?? null, walletId: chatWalletId }
    const { categories } = useData.getState()
    let items = parseMessage(message, categories)
    let ai = false
    // Typed text goes to the AI only when the keywords leave the amount or category in doubt.
    if (aiOn && !keywordsAreSure(message, items) && mayHaveAmount(message)) {
      const { answer, limit, sameUser } = await ask(message, async () => ({ text: message }))
      if (!sameUser) return
      // Over today's AI limit: keep the keyword result quietly, no "AI ไม่ว่าง" toast (JJ-120).
      if (answer?.items.length) {
        items = answer.items
        ai = true
      } else if (!answer && !limit && items.length) showToast('AI ไม่ว่าง จัดหมวดจากคำที่ระบบรู้จักให้แทน')
    }
    if (!items.length) return onUnread(message)
    const saved = await save(message, items, to, at, ai ? { ai } : {})
    // Give the text back so nothing typed is lost.
    if (!saved) setText((current) => current || message)
  }

  async function sendVoice(audio: Promise<string>) {
    const at = new Date()
    const to: ChatTarget = { cardId: card?.id ?? null, walletId: chatWalletId }
    const { answer, limit, sameUser } = await ask(null, async () => ({ audio: await audio }))
    if (!sameUser) return
    if (limit) return showToast(AI_LIMIT_TOAST)
    if (!answer) return showToast('แปลงเสียงไม่สำเร็จ ลองพูดใหม่หรือพิมพ์แทน')
    if (!answer.transcript && !answer.items.length) return showToast('ไม่ได้ยินเสียงพูด ลองกดค้างแล้วพูดใหม่')
    if (!answer.items.length) return onUnread(answer.transcript)
    const said = answer.transcript || answer.items.map((i) => `${i.title} ${i.amount}`).join(', ')
    const saved = await save(said, answer.items, to, at, { ai: true, voice: true })
    if (!saved) setText((current) => current || said)
  }

  function startVoice() {
    setCancelling(false)
    setMicHint(false)
    void recorder.start()
  }

  return (
    <div className="flex shrink-0 flex-col gap-2 border-t border-slate-200 bg-white py-2.5">
      {recording ? (
        <div role="status" className={`mx-3 flex flex-col gap-2 rounded-2xl border px-3.5 py-3 ${cancelling ? 'border-rose-200 bg-rose-50' : 'border-slate-200'}`}>
          <div className="flex items-center justify-between gap-2">
            <span className={`flex items-center gap-1.5 text-xs font-bold ${cancelling ? 'text-rose-700' : 'text-rose-600'}`}>
              <Mic size={14} /> {cancelling ? 'ปล่อยนิ้วเพื่อยกเลิก' : 'กำลังฟัง…'}
            </span>
            <span className="truncate text-[11px] text-muted">บันทึกเข้า: {card?.card_name ?? payingFrom}</span>
          </div>
          <span className="text-lg leading-snug font-semibold text-slate-400">พูดได้เลย เช่น “ข้าว 40 กาแฟ 65”</span>
          <span className="text-[11px] text-muted">{cancelling ? 'เสียงนี้จะไม่ถูกส่งหรือบันทึก' : 'ปล่อยนิ้วเพื่อบันทึก · ระบบแยกยอดและหมวดให้อัตโนมัติ'}</span>
        </div>
      ) : (
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto px-3">
          <span className="shrink-0 text-[11px] font-semibold text-muted">จ่ายจาก</span>
          {wallets.length ? (
            wallets.map((w) => (
              <PayChip key={w.id} active={!card && w.id === wallet?.id} wallet onClick={() => pickWallet(w)}>
                <span className="size-[9px] shrink-0 rounded-full" style={{ backgroundColor: walletColor(w).fg }} />
                {w.name}
                {w.is_default && <span className="text-[10px] font-bold text-[#3730A3]">· หลัก</span>}
              </PayChip>
            ))
          ) : (
            // Wallets not loaded (or none set up yet): cash, as before.
            <PayChip active={!card} wallet onClick={() => pickCard(null)}>
              <span className="size-[9px] rounded-full bg-emerald-500" />
              โอน/เงินสด
            </PayChip>
          )}
          {cards
            .filter((c) => c.is_pinned || c.id === card?.id)
            .map((c) => (
              <PayChip key={c.id} active={c.id === card?.id} onClick={() => pickCard(c.id)}>
                <CardSwatch color={c.card_color} className="h-3 w-[18px] rounded-[3px]" />
                {c.card_name}
              </PayChip>
            ))}
          <AddChip onClick={() => openSheet({ kind: 'pins' })}>บัตรอื่น</AddChip>
          <AddChip onClick={() => openSheet({ kind: 'walletForm' })}>กระเป๋าใหม่</AddChip>
        </div>
      )}
      <div className="flex flex-col gap-1.5 px-3">
        {micHint && (
          <div role="status" className="flex items-center gap-1.5 self-end rounded-[10px] bg-slate-900 px-2.5 py-1.5 text-xs text-white">
            <Mic size={13} /> กดค้างที่ไมค์แล้วพูด ปล่อยนิ้วเพื่อบันทึก
          </div>
        )}
        {aiAvailable && !aiOn && (
          <div className="flex items-center gap-2 rounded-xl bg-slate-100 py-1 pr-1 pl-3 text-xs text-slate-700">
            <span className="min-w-0 flex-1 leading-snug">
              <b>โหมดพิมพ์</b> · ไม่ใช้ AI ไม่มีสั่งด้วยเสียง
            </span>
            <button onClick={() => openSheet({ kind: 'consent' })} className="flex h-8 shrink-0 items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 font-bold text-indigo-700">
              <Sparkles size={13} /> เปิดใช้ AI
            </button>
          </div>
        )}
        {notice && !recording && (
          <div role="status" className="flex items-start gap-2 rounded-xl bg-amber-50 py-2 pr-1 pl-3 text-xs leading-snug font-semibold text-amber-800">
            <CircleAlert size={15} className="mt-px shrink-0" />
            <span className="min-w-0 flex-1">{notice.message}</span>
            <button aria-label="ปิดข้อความ" onClick={() => setNotice(null)} className="-my-1.5 grid size-8 shrink-0 place-items-center rounded-lg">
              <X size={15} />
            </button>
          </div>
        )}
        {card && !recording && (
          <div className="flex items-center gap-2 rounded-xl bg-indigo-50 py-1 pr-1 pl-3 text-xs font-semibold text-indigo-800">
            <CreditCard size={15} className="shrink-0" />
            <span className="min-w-0 flex-1">กำลังบันทึกยอดเข้า: บัตร {card.card_name}</span>
            <button aria-label={`กลับไปใช้ ${wallet?.name ?? 'โอน/เงินสด'}`} onClick={() => pickCard(null)} className="grid size-8 shrink-0 place-items-center rounded-lg">
              <X size={15} />
            </button>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
          className={`relative flex items-center gap-1.5 rounded-[22px] bg-white px-1 ${card ? 'border-2 border-indigo-500' : 'border border-slate-300'}`}
        >
          <div className={recording ? 'hidden' : 'contents'}>
            <AttachButton />
          </div>
          {aiOn && !recording && (
            <button
              type="button"
              aria-label="AI ช่วยจดรายการเปิดอยู่ · ดูหรือถอนความยินยอม"
              onClick={() => openSheet({ kind: 'consent' })}
              className="relative flex h-7 shrink-0 items-center gap-1 rounded-full bg-indigo-50 px-2 text-[11px] font-bold text-indigo-700 before:absolute before:inset-x-0 before:-inset-y-2"
            >
              <Sparkles size={12} /> AI
            </button>
          )}
          {recording && (
            <div className="flex h-[46px] min-w-0 flex-1 items-center gap-2 pl-3">
              <span className={`size-2 shrink-0 rounded-full ${cancelling ? 'bg-slate-400' : 'bg-rose-600 motion-safe:animate-pulse'}`} />
              <span className="shrink-0 text-[13px] font-bold">0:{String(recorder.seconds).padStart(2, '0')}</span>
              <span aria-hidden="true" className="flex h-6 min-w-0 flex-1 items-center gap-0.5 overflow-hidden">
                {recorder.levels.map((level, i) => (
                  <span key={i} className={`w-[3px] shrink-0 rounded-full ${cancelling ? 'bg-slate-300' : 'bg-rose-400'}`} style={{ height: 4 + level * 20 }} />
                ))}
              </span>
              <span className={`shrink-0 text-[11px] font-semibold ${cancelling ? 'text-rose-700' : 'text-slate-500'}`}>{cancelling ? 'ปล่อยเพื่อยกเลิก' : '‹ ลากซ้ายเพื่อยกเลิก'}</span>
            </div>
          )}
          {/* A textarea so a pasted list keeps its line breaks. */}
          {suggestOpen && <SuggestPopover items={suggestions} typed={text} onPick={pickSuggestion} onDismiss={dismissSuggestion} />}
          <textarea
            ref={input}
            aria-label="พิมพ์รายการค่าใช้จ่าย"
            aria-expanded={suggestOpen}
            aria-controls={suggestOpen ? SUGGEST_ID : undefined}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            rows={1}
            value={text}
            hidden={recording}
            placeholder={aiOn ? 'พิมพ์ หรือกดค้างไมค์' : 'พิมพ์รายการ เช่น ข้าว 40, กาแฟ 65...'}
            onChange={(e) => {
              setText(e.target.value)
              setEscaped(false)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setEscaped(true)
              if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing) return
              e.preventDefault()
              void send()
            }}
            className="field-sizing-content max-h-28 min-w-0 flex-1 resize-none bg-transparent py-2.5 text-base leading-snug outline-none placeholder:text-sm placeholder:text-slate-400"
          />
          {/* One button for both, so the press that started a recording also ends it. */}
          <button
            type={showMic ? 'button' : 'submit'}
            aria-label={!showMic ? 'ส่งรายการ' : recording ? 'กำลังฟัง ปล่อยเพื่อบันทึก' : 'กดค้างเพื่อพูดแทนพิมพ์'}
            onPointerDown={(e) => {
              if (!showMic || recording || e.button !== 0) return
              e.currentTarget.setPointerCapture(e.pointerId)
              pressedAt.current = e.clientX
              startVoice()
            }}
            onPointerMove={(e) => {
              if (pressedAt.current !== null) setCancelling(pressedAt.current - e.clientX > CANCEL_DISTANCE)
            }}
            onPointerUp={(e) => {
              if (pressedAt.current === null) return
              recorder.finish(pressedAt.current - e.clientX > CANCEL_DISTANCE)
              pressedAt.current = null
            }}
            onPointerCancel={() => {
              if (pressedAt.current === null) return
              pressedAt.current = null
              recorder.finish(true)
            }}
            onContextMenu={(e) => showMic && e.preventDefault()}
            onKeyDown={(e) => {
              if (!showMic) return
              if (e.key === 'Escape') recorder.finish(true)
              if ((e.key !== ' ' && e.key !== 'Enter') || e.repeat) return
              e.preventDefault()
              if (recording) recorder.finish()
              else startVoice()
            }}
            className={`my-1 grid shrink-0 touch-none place-items-center self-end rounded-full text-white select-none [-webkit-touch-callout:none] ${
              recording ? `-mr-1 size-11 ${cancelling ? 'bg-slate-500' : 'bg-rose-600 ring-6 ring-rose-600/20'}` : `size-9 ${card ? 'bg-indigo-600' : 'bg-emerald-700'}`
            }`}
          >
            {showMic ? <Mic size={18} /> : <ArrowUp size={18} strokeWidth={2.6} />}
          </button>
        </form>
      </div>
    </div>
  )
}

/** "+": attach a slip picture or a card statement. Shows progress while a slip is read. */
function AttachButton() {
  const progress = useUi((s) => s.slipProgress)
  const busy = progress !== null
  return (
    <>
      <button type="button" aria-label="แนบสลิป ใบเสร็จ หรือ statement" disabled={busy} onClick={() => openSheet({ kind: 'attach' })} className="my-1 flex h-9 min-w-9 shrink-0 items-center justify-center gap-1 self-end rounded-full text-slate-600">
        {busy ? <LoaderCircle size={20} className="animate-spin" /> : <Plus size={21} strokeWidth={2.4} />}
      </button>
      {busy && (
        <span role="status" className="shrink-0 text-xs font-semibold text-slate-600">
          กำลังอ่านสลิป{progress > 0 && ` ${progress}%`}
        </span>
      )}
    </>
  )
}

function PayChip({ active, wallet, onClick, children }: { active: boolean; wallet?: boolean; onClick: () => void; children: React.ReactNode }) {
  const on = wallet ? 'border-violet-600 bg-violet-50 text-violet-900' : 'border-indigo-500 bg-indigo-50 text-indigo-800'
  return (
    <button aria-pressed={active} onClick={onClick} className={`flex h-10 shrink-0 items-center gap-2 rounded-full border-[1.5px] px-3 text-[13px] font-semibold whitespace-nowrap ${active ? on : 'border-slate-200 text-slate-700'}`}>
      {children}
      {active && <Check size={14} strokeWidth={3} />}
    </button>
  )
}

function AddChip({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full border-[1.5px] border-dashed border-slate-400 px-3 text-[13px] font-semibold whitespace-nowrap text-slate-700">
      <Plus size={15} />
      {children}
    </button>
  )
}
