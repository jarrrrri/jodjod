import { Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, FileText, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { CategoryBadge } from '../../components/ui/CategoryBadge'
import { ErrorNote, Switch } from '../../components/ui/controls'
import { CardSwatch } from '../../components/ui/Sheet'
import { round2, type CardView } from '../../lib/calculators'
import { baht, shortDate } from '../../lib/format'
import { buildRows, FLAG_LABEL, importedBefore, normalFromStatement, type ImportRow } from '../../lib/statement/match'
import { MAX_STATEMENT_BYTES, readStatement } from '../../lib/statement/read'
import { BANK_LABEL, StatementError, type Statement } from '../../lib/statement/types'
import { importStatement, useCardViews, useData } from '../../store/data'
import { closeSheet, openSheet, useUi } from '../../store/ui'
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
  const [saved, setSaved] = useState<{ count: number; total: number; cards: string[] } | null>(null)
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

  async function save() {
    if (!statement) return
    const chosen = rows.filter((r) => r.on && !r.locked && cardIds[r.card])
    if (!chosen.length) return
    const normals = new Map<string, number>()
    if (follow) {
      statement.cards.forEach((_, i) => {
        const card = viewOf(i)
        if (card && rows.some((r) => r.card === i)) normals.set(card.id, normalFromStatement(statement, i, card, transactions))
      })
    }
    const count = await importStatement({ fingerprint: statement.fingerprint, statementDate: statement.statementDate, rows, cardIds, normals })
    if (count === null) return
    const names = [...new Set(chosen.map((r) => viewOf(r.card)?.card_name).filter((n): n is string => !!n))]
    setSaved({ count, total: round2(chosen.filter((r) => !r.payment).reduce((n, r) => n + r.amount, 0)), cards: names })
    setStep('done')
  }

  const stepIndex = { pick: 0, load: 1, review: 2, done: 3 }[step]
  const edited = rows.find((r) => r.id === editing)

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
      {step === 'load' && <LoadStep stage={stage} name={file?.name ?? ''} onCancel={() => (run.current++, setStep('pick'))} />}
      {step === 'review' && statement && (
        <ReviewStep
          statement={statement}
          cards={cards}
          cardIds={cardIds}
          onCardIds={(ids) => {
            setCardIds(ids)
            setRows(buildRows(statement, ids.map((id) => cards.find((c) => c.id === id) ?? null), { transactions, subscriptions, custom }))
          }}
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
            return card ? { now: card.normal, next: Math.max(0, normalFromStatement(statement, i, card, transactions)) } : null
          }}
        />
      )}
      {step === 'done' && saved && <DoneStep saved={saved} follow={follow} />}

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

function LoadStep({ stage, name, onCancel }: { stage: number; name: string; onCancel: () => void }) {
  const percent = Math.round(((stage + 1) / STAGES.length) * 100)
  return (
    <div role="status" aria-live="polite" className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5.5 p-6">
      <div className="relative size-24">
        <svg width="96" height="96" viewBox="0 0 96 96" aria-hidden="true" className="-rotate-90">
          <circle cx="48" cy="48" r="40" fill="none" stroke="#E0E7FF" strokeWidth="8" />
          <circle cx="48" cy="48" r="40" fill="none" stroke="#4F46E5" strokeWidth="8" strokeLinecap="round" strokeDasharray="251.3" strokeDashoffset={251.3 * (1 - percent / 100)} className="transition-[stroke-dashoffset] duration-300 motion-reduce:transition-none" />
        </svg>
        <span className="absolute inset-0 grid place-items-center text-xl font-bold text-indigo-900">{percent}%</span>
      </div>
      <div className="flex flex-col items-center gap-1 text-center">
        <span className="text-[17px] font-bold">กำลังอ่าน Statement</span>
        <span className="text-[13px] break-all text-muted">{name}</span>
      </div>
      <ul className="flex w-full max-w-[300px] flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5">
        {STAGES.map((label, i) => {
          const done = i < stage
          const now = i === stage
          return (
            <li key={label} className={`flex items-center gap-2.5 text-sm ${now ? 'font-bold text-slate-900' : done ? 'text-slate-600' : 'text-slate-400'}`}>
              <span aria-hidden="true" className={`grid size-[22px] shrink-0 place-items-center rounded-full border-2 ${done ? 'border-emerald-500 bg-emerald-500 text-white' : now ? 'border-indigo-500' : 'border-slate-300'}`}>
                {done && <Check size={13} strokeWidth={3} />}
              </span>
              {label}
            </li>
          )
        })}
      </ul>
      <button onClick={onCancel} className="h-10 rounded-[10px] border border-slate-300 bg-white px-4 text-[13px] font-semibold text-slate-700">
        ยกเลิก
      </button>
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
  const balance = p.normalOf(shown)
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
            <span className={`shrink-0 rounded-full px-2 py-[3px] text-[11px] font-bold ${card ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>{card ? 'พบบัตรในแอป' : 'ยังไม่ได้เลือกบัตร'}</span>
          </div>
          {!card && <CardPicker cards={p.cards} last4={sc.last4} onPick={(id) => p.onCardIds(p.cardIds.map((x, i) => (i === shown ? id : x)))} />}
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

        {p.before && <Notice>ไฟล์นี้เคยนำเข้าแล้ว รายการที่บันทึกไปแล้วจะไม่ถูกเลือกไว้ให้</Notice>}
        {statement.hasLoanSection && <Notice>ไฟล์นี้มียอดสินเชื่อด้วย แอปนำเข้าเฉพาะรายการบัตร อัปเดตสินเชื่อได้ที่แท็บสินเชื่อ</Notice>}
        {sc.balanceChecks === false && <Notice>ยอดในไฟล์รวมแล้วไม่ตรงกับยอดตาม Statement อาจอ่านรายการได้ไม่ครบ ตรวจก่อนบันทึก</Notice>}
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
        <button aria-disabled={!chosen.length} onClick={() => chosen.length && p.onSave()} className={`h-[52px] rounded-[14px] text-[15px] font-bold ${chosen.length ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
          {chosen.length ? `บันทึก ${chosen.length} รายการ` : 'เลือกอย่างน้อย 1 รายการ'}
        </button>
        <span className="text-center text-[11px] text-muted">บันทึกตามวันที่ในใบแจ้งยอด ดูได้ในปฏิทินหน้าสรุปรายเดือน</span>
      </div>
    </>
  )
}

function CardPicker({ cards, last4, onPick }: { cards: CardView[]; last4: string; onPick: (id: string) => void }) {
  if (!cards.length) return <ErrorNote>ยังไม่มีบัตรในแอป เพิ่มบัตร{last4 && `ที่ลงท้าย ${last4} `}ก่อน แล้วนำเข้าใหม่</ErrorNote>
  return (
    <div className="flex flex-col gap-2 rounded-xl bg-amber-50 p-2.5">
      <span className="text-xs text-amber-900">{last4 ? `ไม่พบบัตรที่ลงท้าย ${last4} ในแอป` : 'ใน Statement ไม่มีเลขท้ายบัตร'} เลือกบัตรที่จะบันทึกรายการเข้าไป</span>
      <div className="flex flex-wrap gap-1.5">
        {cards.map((c) => (
          <button key={c.id} onClick={() => onPick(c.id)} className="flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold">
            <CardSwatch color={c.card_color} /> {c.card_name} •••• {c.last_four_digits}
          </button>
        ))}
      </div>
    </div>
  )
}

const Notice = ({ children }: { children: React.ReactNode }) => (
  <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs leading-normal text-amber-900">
    <CircleAlert size={14} className="mt-px shrink-0" />
    <span>{children}</span>
  </div>
)

function DoneStep({ saved, follow }: { saved: { count: number; total: number; cards: string[] }; follow: boolean }) {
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
        <h2 className="text-xl font-bold">บันทึกแล้ว {saved.count} รายการ</h2>
        <p className="text-[13px] leading-relaxed text-slate-600">
          ยอดใช้จ่าย {baht(saved.total)} ลงบัตร {saved.cards.join(', ')} ตามวันที่ในใบแจ้งยอด{follow ? ' และอัปเดตยอดรูดบัตรแล้ว' : ''}
        </p>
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
