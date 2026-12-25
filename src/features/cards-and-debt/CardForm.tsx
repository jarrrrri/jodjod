import { ChevronLeft, Link2, Lock } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Chip, digitsOnly, ErrorNote, Field, moneyOnly, Switch } from '../../components/ui/controls'
import { MoneyField } from '../../components/ui/MoneyField'
import { BANKS } from '../../lib/banks'
import { cycleView } from '../../lib/billingCycle'
import { initialFromUsed, limitPools, round2, usedHoldsFuture, type CardView } from '../../lib/calculators'
import { baht, toNumber } from '../../lib/format'
import type { CardDraft } from '../../lib/statement/newCard'
import { saveCard, useCardViews, useData } from '../../store/data'
import { closeSheet, useUi } from '../../store/ui'
import { CardSwatch } from '../../components/ui/Sheet'
import { PinBadge } from './CardsTab'

const COLORS = [
  ['คราม', '#3730A3'], ['ม่วง', '#6D28D9'], ['กรมท่า', '#1E293B'], ['เขียวหัวเป็ด', '#0F766E'],
  ['น้ำตาล', '#92400E'], ['เทา', '#475569'], ['ฟ้า', '#0369A1'], ['ชมพู', '#BE185D'],
]
const isDay = (n: number) => n >= 1 && n <= 31

/**
 * Adds or edits a card. `draft` starts a new card with values read from a statement; with `onDone`
 * the form is a layer of the page that opened it: it gets the new card's id, or null on back.
 */
export function CardForm({ card, draft, onDone }: { card?: CardView; draft?: CardDraft; onDone?: (cardId: string | null) => void }) {
  const cards = useCardViews()
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  const instLeft = card?.instRemain ?? 0
  // JJ-141: some banks' "used" amount holds only the periods already billed.
  const [holdsFuture, setHoldsFuture] = useState(!card || usedHoldsFuture(card.bank_name))
  const cycle = card && cycleView(card, transactions, today)
  const instBilled = cycle ? Math.min(instLeft, round2(cycle.billedInstallments - cycle.paidToInstallments)) : 0
  const instInUsed = holdsFuture ? instLeft : instBilled
  // Until the amount is typed in, the field shows the app's own figure and saving leaves it alone.
  const [balanceTyped, setBalanceTyped] = useState(!card)
  const [f, setF] = useState({
    bank: card?.bank_name ?? draft?.bank ?? '',
    name: card?.card_name ?? draft?.name ?? '',
    last4: card?.last_four_digits ?? draft?.last4 ?? '',
    limit: card ? String(card.credit_limit) : draft?.limit ? String(draft.limit) : '',
    balance: draft ? String(draft.balance) : '',
    apr: card ? String(card.interest_rate) : '16',
    statement: card ? String(card.statement_day) : draft ? String(draft.statementDay) : '',
    due: card ? String(card.due_day) : draft?.dueDay ? String(draft.dueDay) : '',
    color: card?.card_color ?? draft?.color ?? '#475569',
    pinned: card?.is_pinned ?? false,
    /** A card whose credit limit this one uses too; '' for a limit of its own. */
    shareWith: (card?.limit_group && cards.find((c) => c.id !== card.id && c.limit_group === card.limit_group)?.id) || draft?.shareWith || '',
  })
  const [saving, setSaving] = useState(false)
  const back = () => (onDone ? onDone(null) : closeSheet())
  const [tried, setTried] = useState(false)
  const set = (patch: Partial<typeof f>) => setF((old) => ({ ...old, ...patch }))

  // Only cards of the same bank can share a limit. One choice per group of cards already sharing.
  const pools = f.bank && f.bank !== 'อื่นๆ' ? [...limitPools(cards.filter((c) => c.id !== card?.id && c.bank_name === f.bank)).values()] : []
  const shareOptions = pools.map((p) => ({ id: p.cards[0].id, keys: p.cards.map((c) => c.id), names: p.cards.map((c) => c.card_name).join(', '), limit: p.limit, color: p.cards[0].card_color }))
  const sharing = shareOptions.find((o) => o.keys.includes(f.shareWith))
  const limit = toNumber(f.limit)
  const balanceText = balanceTyped || !card ? f.balance : String(round2(card.normal + instInUsed))
  const balance = balanceText.trim() ? toNumber(balanceText) : 0
  const normal = round2(balance - instInUsed)
  const apr = toNumber(f.apr)
  const due = Number(f.due)
  // Most banks close the bill about 20 days before it is due.
  const statement = f.statement ? Number(f.statement) : ((due - 20 + 30) % 31) + 1
  const missing = [
    !f.bank && 'ธนาคาร',
    !f.name.trim() && 'ชื่อบัตร',
    f.last4.length !== 4 && 'เลข 4 หลักท้าย',
    !(limit > 0) && 'วงเงิน',
    !(balance >= 0) && 'ยอดที่ใช้ไป',
    !(normal >= 0) && 'ยอดที่ใช้ไป (น้อยกว่ายอดผ่อนที่รวมอยู่)',
    !(apr >= 0 && apr < 100) && 'ดอกเบี้ย',
    !isDay(due) && 'วันครบกำหนด (1–31)',
    f.statement !== '' && !isDay(statement) && 'วันสรุปยอด (1–31)',
  ].filter(Boolean)

  async function save(e: FormEvent) {
    e.preventDefault()
    if (saving) return
    if (missing.length) return setTried(true)
    const row = {
      bank_name: f.bank,
      card_name: f.name.trim(),
      last_four_digits: f.last4,
      card_color: f.color,
      credit_limit: limit,
      // The form takes what the bank app shows as used, installments left included.
      initial_balance: card && !balanceTyped ? card.initial_balance : initialFromUsed(balance, card, instInUsed),
      interest_rate: apr,
      statement_day: statement,
      due_day: due,
      is_pinned: f.pinned,
    }
    if (onDone) {
      // Stays open until the card exists, so the page that opened it can use it at once.
      setSaving(true)
      const id = await saveCard(card?.id ?? null, row, sharing?.id ?? null)
      setSaving(false)
      if (id) onDone(id)
      return
    }
    closeSheet()
    void saveCard(card?.id ?? null, row, sharing?.id ?? null)
  }

  return (
    <form noValidate onSubmit={(e) => void save(e)} role="dialog" aria-modal="true" aria-label={card ? 'แก้ไขบัตร' : 'เพิ่มบัตรเครดิต'} className="absolute inset-0 z-30 flex flex-col bg-page">
      <header className="flex h-14 shrink-0 items-center gap-1 border-b border-slate-200 bg-white px-2">
        <button type="button" aria-label="ย้อนกลับ" onClick={back} className="grid size-11 place-items-center rounded-xl">
          <ChevronLeft size={22} />
        </button>
        <h2 className="text-[17px] font-bold">{card ? 'แก้ไขบัตร' : 'เพิ่มบัตรเครดิต'}</h2>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
        {draft && !card && <p className="shrink-0 rounded-xl bg-indigo-50 px-3 py-2.5 text-[13px] font-semibold text-indigo-800">กรอกจาก Statement แล้ว ตรวจก่อนบันทึก</p>}
        <div aria-label="ตัวอย่างบัตร" style={{ background: f.color }} className="flex h-[180px] w-[300px] max-w-full shrink-0 flex-col justify-between self-center rounded-[20px] px-5 py-[18px] text-white shadow-xl">
          <div className="flex items-center justify-between">
            <span className="text-[15px] font-bold">{f.bank === 'อื่นๆ' ? 'บัตรเครดิต' : f.bank || 'เลือกธนาคาร'}</span>
            {f.pinned && <PinBadge label="ปุ่มด่วน" />}
          </div>
          <span className="h-[26px] w-9 rounded-md bg-white/30" />
          <div className="flex flex-col gap-0.5">
            <span className="text-sm tracking-[2px]">•••• {f.last4.padEnd(4, '•')}</span>
            <div className="flex items-baseline justify-between gap-2.5">
              <span className="truncate text-[15px] font-semibold">{f.name.trim() || 'ชื่อบัตร'}</span>
              <span className="shrink-0 text-xs">วงเงิน {limit > 0 ? baht(limit) : '฿—'}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-slate-700">ธนาคาร / ผู้ออกบัตร</span>
          <div className="flex flex-wrap gap-2">
            {BANKS.map(([bank, color]) => (
              <Chip key={bank} active={f.bank === bank} onClick={() => set({ bank, color, shareWith: '' })}>
                {bank}
              </Chip>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-3.5 rounded-[18px] border border-slate-200 bg-white p-4">
          <Field label="ชื่อบัตร / รุ่นบัตร" placeholder="เช่น Visa Signature" value={f.name} onValue={(name) => set({ name })} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="เลข 4 หลักท้าย" placeholder="0000" inputMode="numeric" value={f.last4} onValue={(v) => set({ last4: digitsOnly(v, 4) })} />
            <MoneyField label={sharing ? 'วงเงินร่วม (บาท)' : 'วงเงิน (บาท)'} placeholder="เช่น 50,000" value={f.limit} onValue={(limit) => set({ limit })} />
            <MoneyField label="ยอดที่ใช้ไป" placeholder="0" value={balanceText} onValue={(balance) => { setBalanceTyped(true); set({ balance }) }} />
            <Field label="ดอกเบี้ย (%/ปี)" placeholder="16" inputMode="decimal" value={f.apr} onValue={(v) => set({ apr: moneyOnly(v).slice(0, 5) })} />
            <Field label="วันสรุปยอด" placeholder="เช่น 25" inputMode="numeric" value={f.statement} onValue={(v) => set({ statement: digitsOnly(v, 2) })} />
            <Field label="วันครบกำหนด" placeholder="เช่น 15" inputMode="numeric" value={f.due} onValue={(v) => set({ due: digitsOnly(v, 2) })} />
          </div>
          {shareOptions.length > 0 && (
            <div className="flex flex-col gap-2 rounded-[14px] border border-slate-200 bg-slate-50 p-3">
              <span id="share-title" className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-700">
                <Link2 size={15} /> วงเงินของบัตรนี้
              </span>
              <div role="radiogroup" aria-labelledby="share-title" className="flex flex-col gap-2">
                {[{ id: '', names: '', limit: 0, color: '' }, ...shareOptions].map((o) => {
                  const on = (sharing?.id ?? '') === o.id
                  return (
                    <button
                      key={o.id || 'own'}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => set(o.id ? { shareWith: o.id, limit: String(o.limit) } : { shareWith: '' })}
                      className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2 text-left ${on ? 'border-indigo-500 bg-white' : 'border-slate-200'}`}
                    >
                      <span className={`grid size-[18px] shrink-0 place-items-center rounded-full border-2 ${on ? 'border-indigo-600' : 'border-slate-400'}`}>
                        {on && <span className="size-2 rounded-full bg-indigo-600" />}
                      </span>
                      {o.color && <CardSwatch color={o.color} className="h-3 w-[18px] rounded-[3px]" />}
                      <span className="flex min-w-0 flex-col">
                        <span className="text-sm font-semibold break-words">{o.id ? `ใช้ร่วมกับ ${o.names}` : 'วงเงินแยกของบัตรนี้'}</span>
                        <span className="text-xs text-muted">{o.id ? `วงเงินรวม ${baht(o.limit)}` : 'ใช้วงเงินตามที่กรอกด้านบน'}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
              <span className="text-xs leading-relaxed text-muted">
                {sharing
                  ? 'บัตรที่ใช้วงเงินร่วมกันจะคิดวงเงินว่างรวมกัน ถ้าแก้วงเงินตรงนี้ บัตรทุกใบในกลุ่มจะเปลี่ยนตาม'
                  : 'บางธนาคารให้บัตรหลายใบใช้วงเงินก้อนเดียวกัน ถ้าบัตรนี้เป็นแบบนั้น ให้เลือกบัตรที่ใช้ร่วมกัน'}
              </span>
            </div>
          )}
          {instLeft > 0 && (
            <div className="flex items-center gap-3 rounded-[14px] border border-slate-200 px-3 py-2.5">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-semibold">ยอดนี้รวมงวดผ่อนที่ยังไม่ถึงกำหนด</span>
                <span className="text-xs leading-normal text-muted">{holdsFuture ? 'ปิดถ้าแอปธนาคารนับเฉพาะงวดที่เข้าบิลแล้ว (เช่น ttb)' : 'แอปธนาคารนับเฉพาะงวดที่เข้าบิลแล้ว'}</span>
              </span>
              <Switch on={holdsFuture} label="ยอดนี้รวมงวดผ่อนที่ยังไม่ถึงกำหนด" onClick={() => setHoldsFuture(!holdsFuture)} />
            </div>
          )}
          <p className="text-xs leading-relaxed text-muted">
            {instLeft > 0
              ? `กรอกยอดที่ใช้ไปตามแอปธนาคารได้เลย แอปหักยอดผ่อนที่รวมอยู่ ${baht(instInUsed)} ออกให้ · ยอดรูดปกติ ${normal >= 0 ? baht(normal) : '฿—'}`
              : 'กรอกยอดที่ใช้ไปตามแอปธนาคารได้เลย ถ้ามีรายการผ่อน เพิ่มแยกได้หลังบันทึกบัตร แอปจะหักยอดผ่อนออกจากยอดนี้ให้'}
          </p>
          <div className="flex items-start gap-2 rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
            <Lock size={16} className="mt-px shrink-0" />
            ไม่ต้องกรอกเลขบัตรเต็มหรือ CVV แอปใช้แค่ 4 หลักท้ายเพื่อแยกบัตรแต่ละใบ
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <span className="text-[13px] font-semibold text-slate-700">สีบัตร</span>
          <div className="flex flex-wrap gap-2.5">
            {COLORS.map(([name, color]) => (
              <button
                key={color}
                type="button"
                aria-pressed={f.color === color}
                aria-label={`สีบัตร ${name}`}
                onClick={() => set({ color })}
                style={{ background: color }}
                className={`size-9 rounded-full ${f.color === color ? 'ring-2 ring-indigo-600 ring-offset-3 ring-offset-page' : ''}`}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-[18px] border border-slate-200 bg-white px-4 py-3.5">
          <div className="flex min-w-0 flex-1 flex-col">
            <span className="text-sm font-semibold">ปักหมุดเป็นปุ่มด่วนหน้าแชท</span>
            <span className="text-xs text-muted">แสดงบัตรนี้เป็นปุ่มลัดเหนือช่องพิมพ์</span>
          </div>
          <Switch on={f.pinned} label="ปักหมุดเป็นปุ่มด่วนหน้าแชท" onClick={() => set({ pinned: !f.pinned })} />
        </div>
        {tried && missing.length > 0 && <ErrorNote>กรุณากรอกให้ครบ: {missing.join(', ')}</ErrorNote>}
      </div>

      <div className="shrink-0 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">
        <button aria-disabled={saving} className={`h-[50px] w-full rounded-[14px] text-[15px] font-semibold ${missing.length || saving ? 'bg-slate-200 text-slate-600' : 'bg-indigo-600 text-white'}`}>{saving ? 'กำลังบันทึก…' : card ? 'บันทึกการแก้ไข' : 'บันทึกบัตร'}</button>
      </div>
    </form>
  )
}
