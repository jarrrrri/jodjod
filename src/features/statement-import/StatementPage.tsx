import { Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, FileText, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CategoryBadge } from '../../components/ui/CategoryBadge'
import { ErrorNote, Switch } from '../../components/ui/controls'
import { CardSwatch } from '../../components/ui/Sheet'
import { cardView, round2, type CardView } from '../../lib/calculators'
import { STATEMENT_SHIFT_DAYS, statementDayGap } from '../../lib/billingCycle'
import { baht, shortDate } from '../../lib/format'
import { movedCount, paidAfterStatement, pairable, planChanges, planChosen, planRows, plansOf, type PlanRow } from '../../lib/statement/installments'
import { buildRows, FLAG_LABEL, importedBefore, normalFromStatement, type ImportRow } from '../../lib/statement/match'
import { cardDraftFrom, cardRowFrom, newCardIndexes, tickedCards, type CardDraft } from '../../lib/statement/newCard'
import { MAX_STATEMENT_BYTES, readStatement } from '../../lib/statement/read'
import { BANK_LABEL, StatementError, type Statement } from '../../lib/statement/types'
import { importStatement, saveCard, useCardViews, useData } from '../../store/data'
import { closeSheet, openSheet, useUi } from '../../store/ui'
import { CardForm } from '../cards-and-debt/CardForm'
import { LoadStep, Notice } from './importParts'
import { NewCardChoice, NewCardsList, type CardChoice } from './NewCardChoice'
import { PlanEditor } from './PlanEditor'
import { PlansCard } from './PlansCard'
import { RowEditor } from './RowEditor'

type Step = 'pick' | 'load' | 'review' | 'done'
type Filter = 'all' | 'ok' | 'flag'

const STEPS = ['อัปโหลด', 'อ่านไฟล์', 'ตรวจและบันทึก']
const STAGES = ['เปิดไฟล์และอ่านข้อความ', 'หาบัตรและรอบบิล', 'แยกรายการและวันที่', 'จัดหมวดและเช็กรายการซ้ำ']

const ERRORS: Record<string, string> = {
  not_pdf: 'ไฟล์นี้ไม่ใช่ PDF หรือเปิดไม่ได้ ลองดาวน์โหลดใหม่จากอีเมลหรือแอปธนาคาร',
  unknown_bank: 'ยังอ่าน Statement ของธนาคารนี้ไม่ได้ ตอนนี้รองรับ ttb, UOB, CardX และกรุงศรี',
  no_lines: 'ไม่พบรายการในไฟล์นี้ ลองเลือกใบแจ้งยอดบัตรเครดิตอีกครั้ง',
  locked: 'ไฟล์นี้ล็อกด้วยรหัส กรอกรหัสเปิดไฟล์แล้วลองอีกครั้ง',
  wrong: 'รหัสเปิดไฟล์ไม่ถูกต้อง ลองอีกครั้ง',
}

const dayOf = (iso: string) => new Date(`${iso}T12:00:00`)

interface Saved {
  count: number
  total: number
  cards: string[]
  /** Cards added from this statement. */
  added: string[]
  instAdded: number
  instUpdated: number
  /** JJ-57: printed statement date far from the card's statement day, one line per card. */
  hints: string[]
}

/** What saving works on; passed in when saving right after a card was added, before a render. */
interface Snapshot {
  cardIds: (string | null)[]
  rows: ImportRow[]
  plans: PlanRow[]
  added: string[]
}

/** The app's cards for `ids`, from the store as it is now (a card just added is already there). */
function viewsOf(ids: (string | null)[]): (CardView | null)[] {
  const d = useData.getState()
  const today = useUi.getState().today
  return ids.map((id) => {
    const c = id ? d.cards.find((x) => x.id === id) : undefined
    return c ? cardView(c, d.installments, d.subscriptions, d.transactions, today) : null
  })
}

const matchData = () => {
  const d = useData.getState()
  return { transactions: d.transactions, subscriptions: d.subscriptions, custom: d.categories }
}

/** Whether saving adds installments to statement card `i`: then its billed periods leave normal spending. */
const addsPlans = (plans: PlanRow[], i: number) => plans.some((p) => p.card === i && !p.inst && planChosen(p))

/** "นำเข้า Statement": pick a PDF, read it on this device, check the rows, save them. */
export function StatementPage() {
  const cards = useCardViews()
  const transactions = useData((s) => s.transactions)
  const subscriptions = useData((s) => s.subscriptions)
  const custom = useData((s) => s.categories)
  const [step, setStep] = useState<Step>('pick')
  const [file, setFile] = useState<File | null>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [stage, setStage] = useState(0)
  const [statement, setStatement] = useState<Statement | null>(null)
  const [cardIds, setCardIds] = useState<(string | null)[]>([])
  const [rows, setRows] = useState<ImportRow[]>([])
  const [shown, setShown] = useState(0)
  const [filter, setFilter] = useState<Filter>('all')
  const [follow, setFollow] = useState(true)
  const [editing, setEditing] = useState<string | null>(null)
  const [saved, setSaved] = useState<Saved | null>(null)
  const [plans, setPlans] = useState<PlanRow[]>([])
  const [choices, setChoices] = useState<CardChoice[]>([])
  const [added, setAdded] = useState<string[]>([])
  /** `draft` and `resolve`: a card of "เพิ่ม N บัตร" that the statement does not say enough about (JJ-93). */
  const [form, setForm] = useState<{ index: number; thenSave: boolean; draft?: CardDraft; resolve?: (id: string | null) => void } | null>(null)
  /** JJ-93: statement cards the user unticked in the "พบบัตรใหม่" list. */
  const [unticked, setUnticked] = useState<number[]>([])
  const [adding, setAdding] = useState(false)
  const [pickError, setPickError] = useState(false)
  const [editingPlan, setEditingPlan] = useState<string | null>(null)
  const run = useRef(0)
  useEffect(() => () => void run.current++, [])

  async function start() {
    if (!file) return
    const id = ++run.current
    const typed = password
    let reason: string | null = null
    setPassword('')
    setError(null)
    setStage(0)
    setStep('load')
    try {
      const s = await readStatement(
        file,
        async (wrong) => {
          // One try with what was typed; then back to the form to ask.
          if (!wrong && typed) return typed
          reason = wrong ? 'wrong' : 'locked'
          return null
        },
        (n) => id === run.current && setStage(n),
      )
      if (id !== run.current) return
      setStage(3)
      const matched = s.cards.map((sc) => cards.find((c) => c.last_four_digits === sc.last4) ?? null)
      setStatement(s)
      setCardIds(matched.map((c) => c?.id ?? null))
      setRows(buildRows(s, matched, { transactions, subscriptions, custom }))
      setPlans(planRows(s, matched, transactions))
      setChoices(s.cards.map(() => 'new'))
      setAdded([])
      setUnticked([])
      setPickError(false)
      setShown(Math.max(0, s.cards.findIndex((sc) => sc.lines.length > 0)))
      setFilter('all')
      setStep('review')
    } catch (err) {
      if (id !== run.current) return
      console.error('statement failed', err instanceof StatementError ? err.code : err)
      setError(ERRORS[reason ?? (err instanceof StatementError ? err.code : 'not_pdf')] ?? ERRORS.not_pdf)
      setStep('pick')
    }
  }

  function leave() {
    if (step !== 'review') {
      run.current++
      closeSheet()
      return
    }
    openSheet({
      kind: 'confirm',
      title: 'ออกโดยไม่บันทึก?',
      body: 'รายการที่อ่านจาก Statement และที่แก้ไว้จะหายไป ถ้าจะนำเข้าใหม่ต้องอัปโหลดไฟล์อีกครั้ง',
      yes: 'ออก',
      closes: 1,
      onYes: () => {},
    })
  }

  const viewOf = (i: number) => cards.find((c) => c.id === cardIds[i]) ?? null

  /** Chooses the app's cards for the statement's cards, and reads the rows and plans again for them. */
  function chooseCards(ids: (string | null)[]) {
    if (!statement) return
    const views = viewsOf(ids)
    setCardIds(ids)
    setRows(buildRows(statement, views, matchData()))
    setPlans(planRows(statement, views, useData.getState().transactions))
    setPickError(false)
  }

  /** The card form closed: with the new card's id, or null when the user went back. */
  function cardAdded(id: string | null) {
    const f = form
    setForm(null)
    if (f?.resolve) return f.resolve(id)
    if (!id || !f || !statement) return
    const ids = cardIds.map((x, i) => (i === f.index ? id : x))
    const nextAdded = [...added, id]
    setAdded(nextAdded)
    if (!f.thenSave) return chooseCards(ids)
    // "เพิ่มบัตรและบันทึก": the rows as ticked; the new card has no installments, so every plan is new.
    const nextPlans = [...plans.filter((p) => p.card !== f.index), ...planRows(statement, viewsOf(ids), useData.getState().transactions).filter((p) => p.card === f.index)]
    setCardIds(ids)
    setPlans(nextPlans)
    void save({ cardIds: ids, rows, plans: nextPlans, added: nextAdded })
  }

  /**
   * JJ-93 "เพิ่ม N บัตรและบันทึก": adds the ticked new cards one after another, so a later card can
   * share the limit of one just added, then saves the import once for all of them. A card the
   * statement says too little about opens the card form. If one is not added (form closed, saving
   * failed), the cards added so far stay, nothing is imported and the review stays open.
   */
  async function addCards(indexes: number[]) {
    if (!statement || adding || !indexes.length) return
    setAdding(true)
    // Leaving the page while a card is being added stops here: nothing more is added or imported.
    const at = run.current
    const ids = [...cardIds]
    const nextAdded = [...added]
    const done: number[] = []
    let failed = false
    for (const i of indexes) {
      const store = useData.getState().cards
      const draft = cardDraftFrom(statement, i, ids.map((id) => store.find((c) => c.id === id) ?? null))
      const row = cardRowFrom(draft)
      const id = row ? await saveCard(null, row, draft.shareWith) : await new Promise<string | null>((resolve) => setForm({ index: i, thenSave: false, draft, resolve }))
      if (at !== run.current) return
      if (!id) {
        failed = true
        break
      }
      ids[i] = id
      nextAdded.push(id)
      done.push(i)
    }
    // As for one card: the rows as ticked; the new cards have no installments, so every plan is new.
    const fresh = planRows(statement, viewsOf(ids), useData.getState().transactions)
    const nextPlans = [...plans.filter((p) => !done.includes(p.card)), ...fresh.filter((p) => done.includes(p.card))]
    setAdded(nextAdded)
    setCardIds(ids)
    setPlans(nextPlans)
    if (!failed) await save({ cardIds: ids, rows, plans: nextPlans, added: nextAdded })
    setAdding(false)
  }

  async function save(snap: Snapshot = { cardIds, rows, plans, added }) {
    if (!statement) return
    const views = viewsOf(snap.cardIds)
    const chosen = snap.rows.filter((r) => r.on && !r.locked && snap.cardIds[r.card])
    const changes = planChanges(snap.plans, snap.cardIds)
    // Nothing ticked (every line already in chat) still confirms the statement for its cards (JJ-57).
    if (!chosen.length && !changes.add.length && !movedCount(changes) && !snap.cardIds.some(Boolean)) return
    const now = useData.getState().transactions
    const normals = new Map<string, number>()
    const bills = new Map(statement.cards.flatMap((sc, i) => (views[i] ? [[views[i].id, { total: sc.totalBalance, minimum: sc.minimumPayment }] as const] : [])))
    statement.cards.forEach((_, i) => {
      const card = views[i]
      // A card added from the statement always follows it, so nothing is counted twice.
      if (!card || !(follow || snap.added.includes(card.id))) return
      if (!snap.rows.some((r) => r.card === i) && !snap.plans.some((p) => p.card === i)) return
      normals.set(card.id, normalFromStatement(statement, i, card, now, addsPlans(snap.plans, i) || undefined))
    })
    const count = await importStatement({ fingerprint: statement.fingerprint, statementDate: statement.statementDate, rows: snap.rows, cardIds: snap.cardIds, normals, bills, installments: changes })
    if (count === null) return
    const nameOf = (id: string | null | undefined) => views.find((v) => v?.id === id)?.card_name ?? useData.getState().cards.find((c) => c.id === id)?.card_name
    const used = [...chosen.map((r) => snap.cardIds[r.card]), ...changes.add.map((a) => a.card_id), ...snap.plans.filter((p) => p.inst && planChosen(p)).map((p) => snap.cardIds[p.card])]
    const names = (ids: (string | null | undefined)[]) => [...new Set(ids.map(nameOf).filter((n): n is string => !!n))]
    const printedDay = dayOf(statement.statementDate).getDate()
    const hints = [...new Set(snap.cardIds)].flatMap((id) => {
      const card = useData.getState().cards.find((c) => c.id === id)
      if (!card || statementDayGap(card.statement_day, statement.statementDate) <= STATEMENT_SHIFT_DAYS) return []
      const text = `วันตัดรอบในใบแจ้งยอดคือวันที่ ${printedDay} ต่างจากที่ตั้งไว้ในบัตร (วันที่ ${card.statement_day})`
      return [statement.cards.length > 1 ? `${card.card_name}: ${text}` : text]
    })
    setSaved({
      count,
      total: round2(chosen.filter((r) => !r.payment).reduce((n, r) => n + r.amount, 0)),
      cards: names(used.length ? used : snap.cardIds),
      added: names(snap.added),
      instAdded: changes.add.length,
      instUpdated: movedCount(changes),
      hints,
    })
    setStep('done')
  }

  const stepIndex = { pick: 0, load: 1, review: 2, done: 3 }[step]
  const edited = rows.find((r) => r.id === editing)
  const editedPlan = plans.find((p) => p.id === editingPlan)

  return (
    <div role="dialog" aria-modal="true" aria-label="นำเข้า Statement" className="absolute inset-0 z-30 flex flex-col bg-page">
      <header className="flex shrink-0 flex-col gap-2 border-b border-slate-200 bg-white pt-1.5 pr-3 pb-2.5 pl-2">
        <div className="flex h-12 items-center gap-1">
          <button aria-label="กลับไปหน้าแชท" onClick={leave} className="grid size-11 shrink-0 place-items-center rounded-xl">
            <ChevronLeft size={22} />
          </button>
          <h1 className="flex-1 text-[17px] font-bold">นำเข้า Statement</h1>
        </div>
        <ol aria-label="ขั้นตอน" className="grid grid-cols-3 gap-1.5 pr-2 pl-3">
          {STEPS.map((label, i) => (
            <li key={label} aria-current={i === stepIndex ? 'step' : undefined} className="flex flex-col gap-1">
              <span className={`h-1 rounded-full ${i <= stepIndex ? 'bg-indigo-600' : 'bg-slate-200'}`} />
              <span className={`text-[11px] ${i === stepIndex ? 'font-bold text-indigo-800' : i < stepIndex ? 'font-medium text-slate-600' : 'font-medium text-slate-400'}`}>{label}</span>
            </li>
          ))}
        </ol>
      </header>

      {step === 'pick' && <PickStep file={file} onFile={(f) => (setFile(f), setError(null))} password={password} onPassword={setPassword} error={error} onStart={() => void start()} />}
      {step === 'load' && <LoadStep stages={STAGES} stage={stage} name={file?.name ?? ''} onCancel={() => (run.current++, setStep('pick'))} />}
      {step === 'review' && statement && (
        <ReviewStep
          statement={statement}
          cards={cards}
          cardIds={cardIds}
          onCardIds={chooseCards}
          plans={plans}
          onTogglePlan={(id) => setPlans(plans.map((x) => (x.id === id ? { ...x, on: !x.on } : x)))}
          onEditPlan={setEditingPlan}
          choice={choices[shown] ?? 'new'}
          onChoice={(c) => (setChoices(choices.map((x, i) => (i === shown ? c : x))), setPickError(false))}
          onAddCard={(thenSave) => setForm({ index: shown, thenSave })}
          added={added}
          newCards={newCardIndexes(cardIds, choices, cards.length > 0)}
          unticked={unticked}
          onTick={(i) => setUnticked(unticked.includes(i) ? unticked.filter((x) => x !== i) : [...unticked, i])}
          onAddCards={(ids) => void addCards(ids)}
          adding={adding}
          pickError={pickError}
          onPickError={() => setPickError(true)}
          rows={rows}
          onRows={setRows}
          shown={shown}
          onShown={setShown}
          filter={filter}
          onFilter={setFilter}
          follow={follow}
          onFollow={setFollow}
          onEdit={setEditing}
          onSave={() => void save()}
          before={importedBefore(statement, transactions)}
          normalOf={(i) => {
            const card = viewOf(i)
            return card ? { now: card.normal, next: Math.max(0, normalFromStatement(statement, i, card, transactions, addsPlans(plans, i) || undefined)) } : null
          }}
        />
      )}
      {step === 'done' && saved && <DoneStep saved={saved} follow={follow} />}

      {editedPlan && (
        <PlanEditor
          row={editedPlan}
          paidAfter={statement ? paidAfterStatement(statement.statementDate, transactions) : new Set()}
          choices={pairable(viewOf(editedPlan.card)?.installments ?? [], plans.filter((x) => x.card === editedPlan.card), plans.filter((x) => x.card === editedPlan.card).indexOf(editedPlan))}
          onClose={() => setEditingPlan(null)}
          onSave={(next) => (setPlans(plans.map((x) => (x.id === next.id ? next : x))), setEditingPlan(null))}
        />
      )}
      {form && statement && <CardForm key={form.index} draft={form.draft ?? cardDraftFrom(statement, form.index, cardIds.map((id) => cards.find((c) => c.id === id) ?? null))} onDone={cardAdded} />}

      {edited && (
        <RowEditor
          row={edited}
          statement={statement}
          onClose={() => setEditing(null)}
          onSave={(next) => (setRows(rows.map((r) => (r.id === next.id ? next : r))), setEditing(null))}
          onRemove={() => (setRows(rows.filter((r) => r.id !== edited.id)), setEditing(null))}
        />
      )}
    </div>
  )
}

function PickStep({ file, onFile, password, onPassword, error, onStart }: { file: File | null; onFile: (f: File | null) => void; password: string; onPassword: (p: string) => void; error: string | null; onStart: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const tooBig = !!file && file.size > MAX_STATEMENT_BYTES
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto p-4 *:shrink-0">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-bold">อัปโหลดใบแจ้งยอดบัตร</h2>
        <p className="text-[13px] leading-relaxed text-slate-600">รองรับไฟล์ PDF ที่ดาวน์โหลดจากอีเมลหรือแอปธนาคาร (ตอนนี้ ttb, UOB, CardX และกรุงศรี) ระบบจะหาว่าเป็นบัตรใบไหนและรอบบิลไหนให้เอง</p>
      </div>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        aria-label="เลือกไฟล์ PDF"
        className="hidden"
        onChange={(e) => {
          onFile(e.target.files?.[0] ?? null)
          e.target.value = ''
        }}
      />
      {!file ? (
        <button onClick={() => input.current?.click()} className="flex min-h-[190px] flex-col items-center justify-center gap-2.5 rounded-[20px] border-2 border-dashed border-indigo-300 bg-white p-4.5">
          <span className="grid size-14 place-items-center rounded-2xl bg-indigo-50 text-indigo-700">
            <FileText size={28} />
          </span>
          <span className="text-[15px] font-bold">เลือกไฟล์ PDF</span>
          <span className="text-xs text-muted">ไฟล์ละไม่เกิน 10 MB · 1 ไฟล์ต่อ 1 รอบบิล</span>
        </button>
      ) : (
        <>
          <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white py-3 pr-3 pl-3.5">
            <span className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-rose-100 text-[10px] font-extrabold text-rose-700">PDF</span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="truncate text-sm font-semibold">{file.name}</span>
              <span className="text-xs text-muted">{Math.max(1, Math.round(file.size / 1024))} KB</span>
            </span>
            <button aria-label="เอาไฟล์ออก" onClick={() => onFile(null)} className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-slate-100 text-slate-700">
              <X size={18} />
            </button>
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="st-pw" className="text-[13px] font-semibold text-slate-700">
              รหัสเปิดไฟล์ PDF <span className="font-normal text-muted">(ถ้ามี)</span>
            </label>
            <input
              id="st-pw"
              type="password"
              autoComplete="off"
              placeholder="เช่น วันเดือนปีเกิด"
              value={password}
              onChange={(e) => onPassword(e.target.value)}
              className="h-[46px] rounded-xl border border-slate-300 bg-white px-3.5 text-base placeholder:text-slate-400"
            />
            <span className="text-xs leading-normal text-muted">ใบแจ้งยอดส่วนใหญ่ล็อกด้วยวันเดือนปีเกิด แอปใช้รหัสนี้เปิดไฟล์ครั้งเดียว ไม่เก็บไว้</span>
          </div>
          {tooBig && <ErrorNote>ไฟล์ใหญ่เกิน 10 MB</ErrorNote>}
          <button disabled={tooBig} onClick={onStart} className={`h-[52px] rounded-[14px] text-[15px] font-bold ${tooBig ? 'bg-slate-200 text-slate-600' : 'bg-indigo-600 text-white'}`}>
            เริ่มอ่าน Statement
          </button>
        </>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex flex-col gap-2 rounded-[14px] border border-slate-200 bg-white px-3.5 py-3 text-xs leading-relaxed text-slate-600">
        <span className="text-[13px] font-bold text-slate-900">ระบบจะทำอะไรกับไฟล์นี้</span>
        <span>อ่านรายการ วันที่ และยอดเงินในเครื่องนี้ แล้วจัดหมวดให้ คุณตรวจและแก้ได้ก่อนบันทึกทุกครั้ง</span>
        <span>รายการที่ซ้ำกับที่จดไว้แล้ว เช่น Subscription หรือรายการผ่อน จะไม่ถูกเลือกไว้ให้ กันนับซ้ำ</span>
        <span>ไฟล์และรหัสไม่ถูกส่งออกจากเครื่อง และไม่ถูกเก็บไว้ บันทึกเฉพาะรายการที่คุณเลือก</span>
      </div>
    </div>
  )
}

interface ReviewProps {
  statement: Statement
  cards: CardView[]
  cardIds: (string | null)[]
  onCardIds: (ids: (string | null)[]) => void
  rows: ImportRow[]
  onRows: (rows: ImportRow[]) => void
  shown: number
  onShown: (i: number) => void
  filter: Filter
  onFilter: (f: Filter) => void
  follow: boolean
  onFollow: (on: boolean) => void
  onEdit: (id: string) => void
  onSave: () => void
  before: boolean
  normalOf: (i: number) => { now: number; next: number } | null
  plans: PlanRow[]
  onTogglePlan: (id: string) => void
  onEditPlan: (id: string) => void
  /** For the shown card when no app card is chosen: add it as a new card, or pick one. */
  choice: CardChoice
  onChoice: (c: CardChoice) => void
  /** Opens the card form; `thenSave` saves the import as soon as the card is added. */
  onAddCard: (thenSave: boolean) => void
  /** Cards added from this statement. */
  added: string[]
  /** JJ-93: statement cards to add as new cards; the "พบบัตรใหม่" list shows with 2 or more. */
  newCards: number[]
  unticked: number[]
  onTick: (i: number) => void
  /** Adds these statement cards as new cards, then saves. */
  onAddCards: (indexes: number[]) => void
  adding: boolean
  pickError: boolean
  onPickError: () => void
}

function ReviewStep(p: ReviewProps) {
  const { statement, rows, shown } = p
  const sc = statement.cards[shown]
  const card = p.cards.find((c) => c.id === p.cardIds[shown]) ?? null
  const own = rows.filter((r) => r.card === shown)
  const flagged = own.filter((r) => r.flag)
  const list = own.filter((r) => p.filter === 'all' || (p.filter === 'flag' ? !!r.flag : !r.flag))
  const chosen = rows.filter((r) => r.on && !r.locked && p.cardIds[r.card])
  const ownChosen = own.filter((r) => r.on && !r.locked)
  const spent = round2(ownChosen.filter((r) => !r.payment).reduce((n, r) => n + r.amount, 0))
  const isNew = !!card && p.added.includes(card.id)
  const balance = isNew ? null : p.normalOf(shown)
  const ownPlans = card ? p.plans.filter((x) => x.card === shown) : []
  const total = chosen.length + p.plans.filter((x) => p.cardIds[x.card] && planChosen(x)).length
  // Nothing to save but a card is linked: saving confirms the statement for the card (JJ-57).
  const canSave = total > 0 || p.cardIds.some(Boolean)
  // No app card for the shown card yet: the button adds it (or asks to pick one) before saving.
  const pending = card ? null : p.cards.length ? p.choice : 'new'
  const pendingCount = total + ownChosen.length + plansOf(statement, shown).filter((x) => x.monthly > 0).length
  // JJ-93: several new cards are added in one go from the list; one new card works as before.
  const multi = p.newCards.length > 1
  const ticked = tickedCards(p.newCards, p.unticked)
  const multiCount = total + ticked.reduce((n, i) => n + rows.filter((r) => r.card === i && r.on && !r.locked).length + plansOf(statement, i).filter((x) => x.monthly > 0).length, 0)
  const known = p.cards.some((c) => !!sc.last4 && c.last_four_digits === sc.last4)
  const sorted = useMemo(() => [...list].sort((a, b) => a.date.localeCompare(b.date)), [list])
  const toggle = (id: string) => p.onRows(rows.map((r) => (r.id === id && !r.locked ? { ...r, on: !r.on } : r)))

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pt-3.5 pb-4 *:shrink-0">
        {statement.cards.length > 1 && (
          <div role="tablist" aria-label="บัตรใน Statement นี้" className="flex gap-1.5 overflow-x-auto">
            {statement.cards.map((c, i) => (
              <button key={c.last4 + i} role="tab" aria-selected={i === shown} onClick={() => p.onShown(i)} className={`h-9 shrink-0 rounded-full border px-3 text-xs font-semibold ${i === shown ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700'}`}>
                {c.product ?? 'บัตร'}{c.last4 && ` •••• ${c.last4}`}
              </button>
            ))}
          </div>
        )}

        {multi && (
          <NewCardsList
            cards={p.newCards.map((i) => {
              const d = cardDraftFrom(statement, i, [])
              return { index: i, name: d.name, last4: d.last4, balance: d.balance }
            })}
            unticked={p.unticked}
            onTick={p.onTick}
          />
        )}

        <section className="flex flex-col gap-2.5 rounded-[18px] border border-slate-200 bg-white p-3.5">
          <div className="flex items-center gap-2.5">
            <CardSwatch color={card?.card_color ?? '#94A3B8'} className="h-[26px] w-10 rounded-[5px]" />
            <span className="flex min-w-0 flex-1 flex-col gap-px">
              <span className="truncate text-[15px] font-bold">
                {card ? `${card.card_name} •••• ${card.last_four_digits}` : `${sc.product ?? BANK_LABEL[statement.bank]}${sc.last4 && ` •••• ${sc.last4}`}`}
              </span>
              {card && sc.last4 && card.last_four_digits !== sc.last4 && (
                <span className="text-xs text-amber-800">
                  ใน Statement คือ {sc.product ?? 'บัตร'}{sc.last4 && ` •••• ${sc.last4}`} ·{' '}
                  <button onClick={() => p.onCardIds(p.cardIds.map((x, i) => (i === shown ? null : x)))} className="font-semibold underline">
                    เปลี่ยนบัตร
                  </button>
                </span>
              )}
              <span className="text-xs text-muted">
                รอบบิล {shortDate(dayOf(statement.statementDate))}
                {statement.dueDate && ` · ครบกำหนด ${shortDate(dayOf(statement.dueDate))}`}
              </span>
            </span>
            <span className={`shrink-0 rounded-full px-2 py-[3px] text-[11px] font-bold ${card ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>{card ? 'พบบัตรในแอป' : known ? 'ยังไม่ได้เลือกบัตร' : 'บัตรใหม่'}</span>
          </div>
          {!card && (
            <NewCardChoice
              draft={cardDraftFrom(statement, shown, p.cardIds.map((id) => p.cards.find((c) => c.id === id) ?? null))}
              cards={p.cards}
              choice={p.choice}
              onChoice={p.onChoice}
              onAdd={() => p.onAddCard(false)}
              onPick={(id) => p.onCardIds(p.cardIds.map((x, i) => (i === shown ? id : x)))}
              pickError={p.pickError}
            />
          )}
          <div className="flex items-baseline justify-between gap-2.5 border-t border-slate-100 pt-2.5">
            <span className="text-[13px] text-slate-600">
              เลือกไว้ {ownChosen.length} จาก {own.length} รายการ · ยอดใช้จ่าย
            </span>
            <span className="text-lg font-bold">{baht(spent)}</span>
          </div>
          <div className="flex justify-between gap-2 text-xs text-muted">
            <span>ยอดตาม Statement {baht(sc.totalBalance)}</span>
            {sc.minimumPayment !== undefined && <span>ขั้นต่ำ {baht(sc.minimumPayment)}</span>}
          </div>
          {balance && (
            <div className="flex items-center gap-2.5 border-t border-slate-100 pt-2.5">
              <span className="flex min-w-0 flex-1 flex-col gap-px">
                <span className="text-[13px] font-semibold">อัปเดตยอดรูดบัตรให้ตรงกับ Statement</span>
                <span className="text-xs text-muted">
                  ยอดรูดในแอปตอนนี้ {baht(balance.now)} → {baht(p.follow ? balance.next : balance.now + spent)}
                </span>
              </span>
              <Switch on={p.follow} label="อัปเดตยอดรูดบัตรให้ตรงกับ Statement" onClick={() => p.onFollow(!p.follow)} />
            </div>
          )}
        </section>

        {ownPlans.length > 0 && <PlansCard plans={ownPlans} onToggle={p.onTogglePlan} onEdit={p.onEditPlan} />}

        {p.before && <Notice>ไฟล์นี้เคยนำเข้าแล้ว รายการที่บันทึกไปแล้วจะไม่ถูกเลือกไว้ให้</Notice>}
        {statement.hasLoanSection && <Notice>ไฟล์นี้มียอดสินเชื่อด้วย แอปนำเข้าเฉพาะรายการบัตร อัปเดตสินเชื่อได้ที่แท็บสินเชื่อ</Notice>}
        {sc.balanceChecks === false && <Notice>ยอดในไฟล์รวมแล้วไม่ตรงกับยอดตาม Statement อาจอ่านรายการได้ไม่ครบ ตรวจก่อนบันทึก</Notice>}
        {own.some((r) => r.flag === 'plan') && <Notice>งวดผ่อนจัดการในส่วน “รายการผ่อนที่พบ” ด้านบน</Notice>}
        {flagged.length > 0 && <Notice>{flagged.length} รายการน่าจะจดไว้แล้ว หรือไม่ใช่รายจ่าย (ชำระบัตร รายการผ่อน ยอดที่แปลงเป็นผ่อน Subscription) จึงไม่ได้เลือกไว้ให้ กันนับซ้ำ ถ้าต้องการก็ติ๊กเลือกเองได้</Notice>}

        <div role="tablist" aria-label="กรองรายการ" className="flex gap-1.5">
          {(
            [
              ['all', `ทั้งหมด ${own.length}`],
              ['ok', `พร้อมบันทึก ${own.length - flagged.length}`],
              ['flag', `ควรตรวจ ${flagged.length}`],
            ] as const
          ).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={p.filter === id} onClick={() => p.onFilter(id)} className={`h-[34px] rounded-full border px-3 text-xs font-semibold ${p.filter === id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700'}`}>
              {label}
            </button>
          ))}
        </div>

        <div className="overflow-hidden rounded-[18px] border border-slate-200 bg-white">
          {sorted.map((r, i) => {
            const newDay = i === 0 || sorted[i - 1].date !== r.date
            return (
              <div key={r.id}>
                {newDay && <div className={`bg-slate-50 px-3.5 pt-2 pb-1 text-[11px] font-bold text-muted ${i ? 'border-t border-slate-100' : ''}`}>{shortDate(dayOf(r.date))}</div>}
                <div className={`flex items-center gap-1 pr-2 pl-1 ${newDay ? '' : 'border-t border-slate-100'} ${r.on ? '' : 'opacity-60'}`}>
                  <button role="checkbox" aria-checked={r.on} aria-disabled={r.locked} aria-label={`${r.on ? 'ไม่เลือก' : 'เลือก'} ${r.title}`} onClick={() => toggle(r.id)} className="grid h-14 w-11 shrink-0 place-items-center">
                    <span className={`grid size-[22px] place-items-center rounded-md border-2 text-white ${r.locked ? 'border-slate-300 bg-slate-100' : r.on ? 'border-indigo-600 bg-indigo-600' : 'border-slate-400 bg-white'}`}>{r.on && <Check size={14} strokeWidth={3} />}</span>
                  </button>
                  <button aria-label={`แก้ไข ${r.title}`} disabled={r.locked} onClick={() => p.onEdit(r.id)} className="flex min-h-14 min-w-0 flex-1 items-center gap-2.5 py-2 text-left">
                    <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
                      <span className="truncate text-sm font-semibold">{r.title}</span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        {r.payment ? <span className="rounded-full bg-indigo-50 px-2 py-px text-[11px] font-semibold text-indigo-700">ชำระบัตร</span> : <CategoryBadge of={r.category} />}
                        {r.flag && (
                          <span className="flex items-center gap-[3px] text-[11px] font-semibold text-amber-700">
                            <CircleAlert size={12} /> {FLAG_LABEL[r.flag](r.flagRef)}
                          </span>
                        )}
                        {r.line.foreign && <span className="text-[11px] text-muted">{`${r.line.foreign.currency} ${r.line.foreign.amount}`}</span>}
                      </span>
                    </span>
                    <span className={`shrink-0 text-sm font-bold ${r.payment || r.line.amount < 0 ? 'text-emerald-700' : ''}`}>
                      {r.payment || r.line.amount < 0 ? '−' : ''}
                      {baht(r.amount)}
                    </span>
                    {!r.locked && <ChevronRight size={16} strokeWidth={2.4} className="shrink-0 text-slate-400" />}
                  </button>
                </div>
              </div>
            )
          })}
          {sorted.length === 0 && <div className="px-4 py-6 text-center text-[13px] text-muted">ไม่มีรายการในกลุ่มนี้</div>}
        </div>
        <span className="px-1 text-[11px] leading-normal text-muted">แตะช่องสี่เหลี่ยมเพื่อเลือกหรือไม่เลือก แตะที่รายการเพื่อแก้ชื่อ ยอด วันที่ หมวด หรือลบออก</span>
      </div>
      <div className="flex shrink-0 flex-col gap-1.5 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))]">
        {multi && pending !== 'existing' && ticked.length > 0 ? (
          <button aria-disabled={p.adding} onClick={() => !p.adding && p.onAddCards(ticked)} className="h-[52px] rounded-[14px] bg-indigo-600 text-[15px] font-bold text-white">
            เพิ่ม {ticked.length} บัตรและบันทึก {multiCount} รายการ
          </button>
        ) : pending === 'new' && !multi ? (
          <button onClick={() => p.onAddCard(true)} className="h-[52px] rounded-[14px] bg-indigo-600 text-[15px] font-bold text-white">
            เพิ่มบัตรและบันทึก {pendingCount} รายการ
          </button>
        ) : pending === 'existing' ? (
          <button onClick={p.onPickError} className="h-[52px] rounded-[14px] bg-indigo-600 text-[15px] font-bold text-white">
            บันทึก {total + ownChosen.length} รายการ
          </button>
        ) : (
          <button aria-disabled={!canSave} onClick={() => canSave && p.onSave()} className={`h-[52px] rounded-[14px] text-[15px] font-bold ${canSave ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
            {total ? `บันทึก ${total} รายการ` : canSave ? 'ยืนยันใบแจ้งยอดนี้' : 'เลือกอย่างน้อย 1 รายการ'}
          </button>
        )}
        <span className="text-center text-[11px] text-muted">บันทึกตามวันที่ในใบแจ้งยอด ดูได้ในปฏิทินหน้าสรุปรายเดือน</span>
      </div>
    </>
  )
}

function DoneStep({ saved, follow }: { saved: Saved; follow: boolean }) {
  const none = saved.count + saved.instAdded + saved.instUpdated === 0
  const go = (tab: 'chat' | 'summary') => {
    closeSheet()
    useUi.setState({ tab })
  }
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <span className="grid size-[72px] place-items-center rounded-full bg-emerald-100 text-emerald-700">
        <CircleCheck size={36} />
      </span>
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-bold">{none ? 'ยืนยันใบแจ้งยอดแล้ว' : `บันทึกแล้ว ${saved.count + saved.instAdded + saved.instUpdated} รายการ`}</h2>
        <p className="text-[13px] leading-relaxed text-slate-600">
          {none ? `รายการในใบแจ้งยอดมีอยู่แล้ว บันทึกว่านำเข้าใบแจ้งยอดของบัตร ${saved.cards.join(', ')} แล้ว${follow ? ' และอัปเดตยอดรูดบัตรแล้ว' : ''}` : <>ยอดใช้จ่าย {baht(saved.total)} ลงบัตร {saved.cards.join(', ')} ตามวันที่ในใบแจ้งยอด{follow ? ' และอัปเดตยอดรูดบัตรแล้ว' : ''}
          {saved.added.length > 0 && ` · เพิ่มบัตร ${saved.added.join(', ')} แล้ว`}
          {saved.instAdded > 0 && ` · เพิ่มรายการผ่อน ${saved.instAdded} รายการ`}
          {saved.instUpdated > 0 && ` · อัปเดตรายการผ่อน ${saved.instUpdated} รายการ`}</>}
        </p>
        {saved.hints.map((h) => (
          <p key={h} className="mt-1 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
            {h}
          </p>
        ))}
      </div>
      <div className="flex w-full max-w-[300px] flex-col gap-2">
        <button onClick={() => go('chat')} className="h-[50px] rounded-[14px] bg-indigo-600 text-[15px] font-bold text-white">
          กลับไปหน้าแชท
        </button>
        <button onClick={() => go('summary')} className="h-[46px] rounded-[14px] border border-slate-300 bg-white text-sm font-semibold text-slate-700">
          ดูในสรุปรายเดือน
        </button>
      </div>
    </div>
  )
}
