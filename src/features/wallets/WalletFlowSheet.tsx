// JJ-16: money in, money out and transfers of a wallet (W3–W5), in one sheet with a tab per mode.
// Opened with openSheet({ kind: 'walletFlow', walletId, mode }); `mode` is the tab it opens on.
import { useId, useRef, useState, type FormEvent } from 'react'
import { Chip, ErrorNote, Field } from '../../components/ui/controls'
import { MoneyField } from '../../components/ui/MoneyField'
import { Sheet } from '../../components/ui/Sheet'
import { categoryStyle, customRef, type CategoryRef } from '../../lib/categories'
import { baht, toNumber } from '../../lib/format'
import { activeWallets, findWallet, walletBalance, walletColor, walletGroups } from '../../lib/wallets'
import { useData } from '../../store/data'
import { EXPENSE_CATEGORIES, type Account, type CustomCategory } from '../../types/database'
import { checkFlow, FLOW_MODES, FLOW_TEXT, flowPreview, flowWarning, INCOME_SOURCES, submitFlow, type FlowMode } from './WalletFlowSheet.rules'

export interface WalletFlowProps {
  walletId: string
  mode: 'in' | 'out' | 'xfer'
  /** Filled in when it opens. */
  amount?: number
  /** The transfer destination picked at first, e.g. a savings goal's wallet (JJ-86). */
  toId?: string
}

const builtIn = (category: CategoryRef['category']): CategoryRef => ({ category, category_id: null })
/** The design's 5 chips are the built-in expense categories, then the user's own. */
const expenseChoices = (custom: CustomCategory[]): CategoryRef[] => [...EXPENSE_CATEGORIES.map(builtIn), ...custom.filter((c) => c.kind === 'out').map(customRef)]
/** The design names the bills chip "บิล", shorter than its label elsewhere. */
const chipLabel = (ref: CategoryRef, custom: CustomCategory[]) => (!ref.category_id && ref.category === 'บิล' ? 'บิล' : categoryStyle(ref, custom).label)
const sameRef = (a: CategoryRef, b: CategoryRef) => a.category === b.category && (a.category_id ?? null) === (b.category_id ?? null)

const Dot = ({ wallet }: { wallet: Pick<Account, 'color'> }) => (
  <span aria-hidden="true" className="inline-block size-2.5 shrink-0 rounded-full" style={{ background: walletColor(wallet).fg }} />
)

export function WalletFlowSheet({ walletId, mode: opened, amount: filledIn, toId: toFirst }: WalletFlowProps) {
  const accounts = useData((s) => s.accounts)
  const transactions = useData((s) => s.transactions)
  const custom = useData((s) => s.categories)
  const wallet = findWallet(accounts, walletId)
  const [mode, setMode] = useState<FlowMode>(opened)
  const [amountText, setAmount] = useState(filledIn === undefined ? '' : String(filledIn))
  const [source, setSource] = useState<string>(INCOME_SOURCES[0])
  const [title, setTitle] = useState('')
  const [picked, setPicked] = useState<CategoryRef>(builtIn('อาหาร'))
  const [toId, setToId] = useState<string | null>(toFirst ?? null)
  const [tried, setTried] = useState(false)
  // One per opening of the sheet: it stays on screen after save until the browser goes back.
  const saved = useRef(false)
  const ids = useId()

  if (!wallet) {
    return (
      <Sheet title="กระเป๋าเงิน">
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] leading-relaxed text-slate-600">ไม่พบกระเป๋านี้ อาจถูกลบไปแล้ว</p>
      </Sheet>
    )
  }

  const text = FLOW_TEXT[mode]
  // A category of the user's deleted while the sheet is open falls back to its built-in one.
  const category: CategoryRef = picked.category_id && !custom.some((c) => c.id === picked.category_id) ? builtIn(picked.category) : picked
  const others = walletGroups(activeWallets(accounts).filter((a) => a.id !== wallet.id)).flatMap((g) => g.wallets)
  const to = others.find((w) => w.id === toId) ?? null
  const draft = { mode, amount: toNumber(amountText), source, title, category, toId: to?.id ?? null }
  const { before, after } = flowPreview(wallet, draft, transactions)
  const toPreview = to && flowPreview(to, { mode: 'in', amount: draft.amount }, transactions)
  const check = checkFlow(wallet, draft, transactions)
  // Shown once save is pressed, and kept up to date as the user fixes it.
  const error = tried && !check.ok ? check.error : null
  const warning = flowWarning(wallet, mode, transactions)

  function switchMode(next: FlowMode) {
    setMode(next)
    setTried(false)
  }

  function save(e: FormEvent) {
    e.preventDefault()
    if (!wallet) return
    if (!submitFlow(wallet, draft, transactions, saved)) setTried(true)
  }

  return (
    <Sheet
      title={text.title}
      subtitle={
        <span className="flex items-center gap-1.5">
          <Dot wallet={wallet} />
          <span>
            {mode === 'in' ? 'เข้า' : 'จาก'} <b className="font-semibold text-slate-700">{wallet.name}</b> · คงเหลือ {baht(before)}
          </span>
        </span>
      }
    >
      <div role="tablist" aria-label="ประเภทรายการ" className="grid shrink-0 grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1">
        {FLOW_MODES.map((m) => (
          <button
            key={m}
            id={`${ids}-tab-${m}`}
            type="button"
            role="tab"
            aria-controls={`${ids}-panel`}
            aria-selected={m === mode}
            onClick={() => switchMode(m)}
            style={m === mode ? { color: FLOW_TEXT[m].color } : undefined}
            className={`h-[38px] rounded-[9px] text-[13px] font-bold ${m === mode ? 'bg-white shadow-sm' : 'text-muted'}`}
          >
            {FLOW_TEXT[m].tab}
          </button>
        ))}
      </div>
      <form id={`${ids}-panel`} role="tabpanel" aria-labelledby={`${ids}-tab-${mode}`} noValidate onSubmit={save} className="flex flex-col gap-3.5">
        <MoneyField
          label="จำนวนเงิน (บาท)"
          autoFocus
          placeholder="0"
          value={amountText}
          onValue={setAmount}
          style={{ borderColor: text.color, color: text.color, fontWeight: 700 }}
        />
        <div className="flex gap-2">
          {text.quick.map((q) => (
            <button key={q} type="button" onClick={() => setAmount(String(q))} className="h-10 flex-1 rounded-xl border border-slate-200 bg-white text-[13px] font-semibold text-slate-700">
              {baht(q)}
            </button>
          ))}
        </div>

        {mode === 'in' && (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-slate-700">เงินมาจาก</span>
            <div className="flex flex-wrap gap-2">
              {INCOME_SOURCES.map((s) => (
                <Chip key={s} active={source === s} onClick={() => setSource(s)}>
                  {s}
                </Chip>
              ))}
            </div>
          </div>
        )}

        {mode === 'out' && (
          <>
            <Field label="จ่ายค่าอะไร" placeholder="เช่น ข้าวมันไก่, ค่าไฟ" value={title} onValue={setTitle} />
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-slate-700">หมวด</span>
              <div className="flex flex-wrap gap-2">
                {expenseChoices(custom).map((c) => (
                  <Chip key={c.category_id ?? c.category} active={sameRef(c, category)} colors={categoryStyle(c, custom)} onClick={() => setPicked(c)}>
                    {chipLabel(c, custom)}
                  </Chip>
                ))}
              </div>
            </div>
          </>
        )}

        {mode === 'xfer' && (
          <div role="radiogroup" aria-label="โอนไปที่" className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-slate-700">โอนไปที่</span>
            {others.length === 0 && <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[13px] text-slate-600">ยังไม่มีกระเป๋าอื่น เพิ่มกระเป๋าก่อนจึงจะโอนได้</p>}
            {others.map((w) => (
              <button
                key={w.id}
                type="button"
                role="radio"
                aria-checked={w.id === to?.id}
                onClick={() => setToId(w.id)}
                style={w.id === to?.id ? { borderColor: text.color, background: '#EEF2FF' } : undefined}
                className="flex h-12 items-center gap-2.5 rounded-xl border-[1.5px] border-slate-200 bg-white px-3.5 text-left text-[14px]"
              >
                <Dot wallet={w} />
                <span className="min-w-0 flex-1 truncate font-semibold text-slate-800">{w.name}</span>
                <span className="shrink-0 text-[13px] text-muted">{baht(walletBalance(w, transactions))}</span>
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2 rounded-[14px] border border-slate-200 px-3.5 py-3 text-[13px]">
          <div className="flex justify-between gap-3">
            <span className="text-muted">ยอดใน {wallet.name}</span>
            <span>
              <span className={before < 0 ? 'text-rose-700' : ''}>{baht(before)}</span> → <b className={after < 0 ? 'text-rose-700' : ''}>{baht(after)}</b>
            </span>
          </div>
          {mode === 'xfer' && to && toPreview && (
            <div className="flex justify-between gap-3">
              <span className="text-muted">ยอดใน {to.name}</span>
              <span>
                <span className={toPreview.before < 0 ? 'text-rose-700' : ''}>{baht(toPreview.before)}</span> →{' '}
                <b className={toPreview.after < 0 ? 'text-rose-700' : ''}>{baht(toPreview.after)}</b>
              </span>
            </div>
          )}
        </div>
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">{text.note}</p>
        {warning && (
          <p role="status" className="rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] leading-relaxed text-amber-800">
            {warning}
          </p>
        )}
        {error && <ErrorNote>{error}</ErrorNote>}
        <button type="submit" className="h-[50px] rounded-[14px] text-[15px] font-semibold text-white" style={{ background: text.color }}>
          {text.save}
          {draft.amount > 0 && ` ${baht(draft.amount)}`}
        </button>
      </form>
    </Sheet>
  )
}
