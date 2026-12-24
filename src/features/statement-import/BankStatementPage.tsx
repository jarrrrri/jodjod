// JJ-44: import a bank account's statement (B1–B5). From the chat: pick the account, pick the file,
// read, check (4 steps). From a wallet's details: the same without picking the account (3 steps).
import { Check, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, FileText, Plus } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { CategoryBadge } from '../../components/ui/CategoryBadge'
import { ErrorNote } from '../../components/ui/controls'
import { BANK_FLAG_LABEL, buildBankRows, walletMatch, type BankRow, type WalletMatch } from '../../lib/bankStatement/match'
import { readBankStatement } from '../../lib/bankStatement/read'
import { bankReadError, chosenFlow, chosenRows, compareBalance, hasStatements, isWrongAccount, needsChoice, periodLabel, rowGroups, saveAs } from '../../lib/bankStatement/review'
import { BANK_CODE_LABEL, type BankStatement } from '../../lib/bankStatement/types'
import { baht, dayMonth, signed } from '../../lib/format'
import { MAX_STATEMENT_BYTES } from '../../lib/statement/read'
import { StatementError } from '../../lib/statement/types'
import { activeWallets, findWallet, walletBalance, walletColor, WALLET_KIND_LABEL } from '../../lib/wallets'
import { importBankStatement, useData } from '../../store/data'
import { closeSheet, closeSheetsToWallet, openSheet, showToast } from '../../store/ui'
import type { Account, CreditCard, Transaction } from '../../types/database'
import { BankRowEditor } from './BankRowEditor'
import { LoadStep, Notice } from './importParts'

type Step = 'account' | 'pick' | 'file' | 'load' | 'wrong' | 'review'

const STAGES = ['เปิดไฟล์และอ่านข้อความ', 'หาบัญชีและช่วงวันที่', 'แยกรายการและวันที่', 'เทียบกับที่บันทึกไว้แล้ว']

const dayOf = (iso: string) => new Date(`${iso}T12:00:00`)

/** The rows for `wallet`, from the store as it is now. */
function rowsFor(statement: BankStatement, wallet: Account) {
  const { transactions, cards, categories } = useData.getState()
  return buildBankRows(statement, wallet, { transactions, cards, custom: categories })
}

export function BankStatementPage({ walletId: from }: { walletId?: string }) {
  const accounts = useData((s) => s.accounts)
  const cards = useData((s) => s.cards)
  const transactions = useData((s) => s.transactions)
  const [walletId, setWalletId] = useState<string | null>(from ?? null)
  const [step, setStep] = useState<Step>(from ? 'pick' : 'account')
  // "เปลี่ยน" from a wallet's details adds the step of picking the account.
  const [skipAccount, setSkipAccount] = useState(!!from)
  const [askAccount, setAskAccount] = useState(false)
  const [added, setAdded] = useState<string[]>([])
  const [file, setFile] = useState<File | null>(null)
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [stage, setStage] = useState(0)
  const [statement, setStatement] = useState<BankStatement | null>(null)
  const [rows, setRows] = useState<BankRow[]>([])
  const [editing, setEditing] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const run = useRef(0)
  useEffect(() => () => void run.current++, [])

  // Deleted on another device meanwhile: back to picking one.
  const wallet = findWallet(accounts, walletId) ?? null
  const shown: Step = wallet ? step : 'account'

  /** Rows belong to the wallet they were made for, so another wallet always goes through `check` again. */
  function pickAccount(id: string) {
    setWalletId(id)
    setStep('account')
    setEditing(null)
    setAskAccount(false)
  }

  /** Shows the rows of `s` for wallet `id`, or why they can't be saved there. */
  function check(s: BankStatement, id: string) {
    const now = useData.getState().accounts
    const w = findWallet(now, id)
    if (!w) return setStep('account')
    // First whether it was read right: if not, the account number can't be trusted either.
    const built = rowsFor(s, w)
    if (!built.ok) {
      setError(built.reason)
      return setStep('file')
    }
    if (isWrongAccount(walletMatch(s, w, now))) return setStep('wrong')
    setRows(built.rows)
    setStep('review')
  }

  async function start() {
    if (!file || !walletId) return
    const id = ++run.current
    const typed = password
    let reason: 'locked' | 'wrong' | null = null
    setError(null)
    setStage(0)
    setStep('load')
    try {
      const s = await readBankStatement(
        file,
        async (wrong) => {
          if (!wrong && typed) return typed
          reason = wrong ? 'wrong' : 'locked'
          return null
        },
        (n) => id === run.current && setStage(n),
      )
      if (id !== run.current) return
      setStatement(s)
      check(s, walletId)
    } catch (err) {
      if (id !== run.current) return
      console.error('bank statement failed', err instanceof StatementError ? err.code : err)
      setError(bankReadError(err, reason))
      setStep('file')
    }
  }

  async function save() {
    if (!statement || !wallet || saving) return
    setSaving(true)
    setError(null)
    const result = await importBankStatement({ statement, walletId: wallet.id, rows, addedNow: added.includes(wallet.id) })
    if (result.ok && result.saved > 0) {
      closeSheetsToWallet(wallet.id)
      return showToast(`นำเข้า ${result.saved} รายการจาก Statement แล้ว`)
    }
    setSaving(false)
    setError(result.ok ? 'รายการที่เลือกนำเข้าไปแล้ว' : result.reason)
  }

  function back() {
    setError(null)
    if (shown === 'account' || (shown === 'pick' && skipAccount)) return closeSheet()
    if (shown === 'load') run.current++
    setStep(shown === 'pick' ? 'account' : shown === 'file' ? 'pick' : 'file')
  }

  const toAccount = () => (setSkipAccount(false), setError(null), setStep('account'))
  const number = { account: 0, pick: 1, file: 2, load: 2, wrong: 2, review: 3 }[shown] + (skipAccount ? 0 : 1)
  const edited = rows.find((r) => r.id === editing)
  const closes = shown === 'account' || (shown === 'pick' && skipAccount)

  return (
    <div role="dialog" aria-modal="true" aria-label="นำเข้า Statement บัญชี" className="absolute inset-0 z-30 flex flex-col bg-white">
      <header className="flex shrink-0 items-center gap-1 border-b border-slate-200 px-3 py-2.5">
        <button aria-label={!closes ? 'ย้อนกลับ' : from ? 'กลับไปหน้ากระเป๋า' : 'กลับไปหน้าแชท'} disabled={saving} onClick={back} className="grid size-11 shrink-0 place-items-center rounded-xl">
          <ChevronLeft size={22} />
        </button>
        <span className="flex min-w-0 flex-1 flex-col gap-px">
          <h1 className="text-[17px] font-bold">นำเข้า Statement บัญชี</h1>
          <span className="truncate text-xs text-muted">{shown === 'account' || !wallet ? 'เลือกบัญชีของไฟล์นี้ก่อน' : `ลงใน ${wallet.name}`}</span>
        </span>
        <span className="shrink-0 px-2 text-xs font-semibold text-muted">
          {number}/{skipAccount ? 3 : 4}
        </span>
      </header>

      {shown === 'account' && (
        <AccountStep
          accounts={accounts}
          transactions={transactions}
          walletId={wallet?.id ?? null}
          missing={askAccount}
          onPick={pickAccount}
          onAdd={() => openSheet({ kind: 'walletForm', onAdded: (id) => (setAdded((a) => [...a, id]), pickAccount(id), setStep('pick')) })}
          onNext={() => (wallet ? setStep(file ? 'file' : 'pick') : setAskAccount(true))}
        />
      )}
      {shown === 'pick' && wallet && <PickStep wallet={wallet} onChange={toAccount} onFile={(f) => (setFile(f), setPassword(''), setError(null), setStep('file'))} />}
      {shown === 'file' && wallet && file && (
        <FileStep wallet={wallet} onChange={toAccount} file={file} onChangeFile={() => (setError(null), setStep('pick'))} password={password} onPassword={setPassword} error={error} onStart={() => void start()} />
      )}
      {shown === 'load' && <LoadStep stages={STAGES} stage={stage} name={file?.name ?? ''} onCancel={() => (run.current++, setStep('file'))} />}
      {shown === 'wrong' && wallet && statement && (
        <WrongAccountStep
          statement={statement}
          wallet={wallet}
          owner={walletMatch(statement, wallet, accounts).owner}
          onOwner={(id) => (pickAccount(id), check(statement, id))}
          onAccount={toAccount}
          onFile={() => setStep('pick')}
        />
      )}
      {shown === 'review' && wallet && statement && (
        <ReviewStep
          statement={statement}
          wallet={wallet}
          accounts={accounts}
          cards={cards}
          rows={rows}
          balance={compareBalance(statement, wallet, rows, transactions, added.includes(wallet.id))}
          onToggle={(r) => (!r.on && needsChoice(r) ? setEditing(r.id) : setRows(rows.map((x) => (x.id === r.id ? { ...x, on: !x.on } : x))))}
          onEdit={setEditing}
          onSave={() => void save()}
          saving={saving}
          error={error}
        />
      )}
      {shown === 'review' && edited && wallet && (
        <BankRowEditor
          row={edited}
          wallets={activeWallets(accounts).filter((w) => w.id !== wallet.id)}
          cards={cards}
          onClose={() => setEditing(null)}
          onSave={(next) => (setRows(rows.map((r) => (r.id === next.id ? next : r))), setEditing(null))}
        />
      )}
    </div>
  )
}

function Initial({ wallet, className }: { wallet: Account; className: string }) {
  const color = walletColor(wallet)
  return (
    <span aria-hidden="true" style={{ color: color.fg, background: color.bg }} className={`grid shrink-0 place-items-center font-bold ${className}`}>
      {[...wallet.name][0]}
    </span>
  )
}

const kindOf = (w: Account) => `${w.kind === 'invest' ? w.type : WALLET_KIND_LABEL[w.kind]}${w.institution ? ` · ${w.institution}` : ''}`

interface AccountStepProps {
  accounts: Account[]
  transactions: Transaction[]
  walletId: string | null
  /** "ต่อไป" was tapped with none picked. */
  missing: boolean
  onPick: (id: string) => void
  onAdd: () => void
  onNext: () => void
}

/** W10: whose statement is it? */
export function AccountStep({ accounts, transactions, walletId, missing, onPick, onAdd, onNext }: AccountStepProps) {
  const wallets = activeWallets(accounts)
  const skipped = wallets.filter((w) => !hasStatements(w))
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto px-5 pt-4.5 pb-5 *:shrink-0">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-bold">Statement นี้เป็นของบัญชีไหน?</h2>
          <span className="text-[13px] leading-relaxed text-slate-600">เลือกบัญชีที่ตรงกับไฟล์ที่จะอัปโหลด รายการทั้งหมดจะบันทึกลงบัญชีนี้</span>
        </div>
        <div className="flex flex-col gap-2">
          <div role="radiogroup" aria-label="เลือกบัญชีของ Statement" className="flex flex-col gap-2">
            {wallets.filter(hasStatements).map((w) => {
              const on = w.id === walletId
              return (
                <button key={w.id} role="radio" aria-checked={on} onClick={() => onPick(w.id)} className={`flex min-h-16 w-full items-center gap-3 rounded-2xl border-[1.5px] px-3 py-2.5 text-left ${on ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-200 bg-white'}`}>
                  <span aria-hidden="true" className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-indigo-600' : 'border-slate-400'}`}>
                    {on && <span className="size-2.5 rounded-full bg-indigo-600" />}
                  </span>
                  <Initial wallet={w} className="size-[38px] rounded-xl text-[15px]" />
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm font-bold">{w.name}</span>
                    <span className="truncate text-xs text-muted">{kindOf(w)}</span>
                  </span>
                  <span className="shrink-0 text-[13px] font-bold">{baht(walletBalance(w, transactions))}</span>
                </button>
              )
            })}
          </div>
          <button onClick={onAdd} className="flex min-h-14 w-full items-center gap-3 rounded-2xl border-[1.5px] border-dashed border-indigo-300 bg-white px-3 py-2.5 text-left text-indigo-700">
            <span aria-hidden="true" className="grid size-[38px] shrink-0 place-items-center rounded-xl bg-indigo-50">
              <Plus size={20} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm font-bold">เป็นบัญชีใหม่ที่ยังไม่มีในแอป</span>
              <span className="text-xs text-muted">เพิ่มบัญชีก่อน แล้วกลับมาอัปโหลดต่อ</span>
            </span>
          </button>
        </div>
        {missing && (
          <span role="alert" className="text-xs text-rose-700">
            เลือกบัญชีก่อน หรือเพิ่มบัญชีใหม่
          </span>
        )}
        {skipped.length > 0 && <span className="text-xs leading-normal text-muted">ไม่แสดง {skipped.map((w) => w.name).join(', ')} เพราะ e-Wallet และเงินสดไม่มี Statement PDF</span>}
        <p className="rounded-[14px] border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-600">แอปไม่ขอเลขที่บัญชีของคุณ จึงต้องให้เลือกเองว่าไฟล์นี้เป็นของบัญชีไหน ถ้าเลือกผิด ยอดจะไปลงอีกบัญชี</p>
      </div>
      <Footer>
        <button onClick={onNext} className={`h-[52px] w-full rounded-[14px] text-[15px] font-bold text-white ${walletId ? 'bg-indigo-600' : 'bg-slate-500'}`}>
          ต่อไป: เลือกไฟล์ Statement
        </button>
      </Footer>
    </>
  )
}

const Footer = ({ children }: { children: ReactNode }) => (
  <div className="flex shrink-0 flex-col gap-2 border-t border-slate-200 bg-white px-5 pt-3 pb-[max(18px,env(safe-area-inset-bottom))]">{children}</div>
)

function AccountBar({ wallet, onChange }: { wallet: Account; onChange: () => void }) {
  return (
    <div className="flex items-center gap-2.5 rounded-[14px] border border-indigo-200 bg-indigo-50/50 px-3 py-2.5">
      <Initial wallet={wallet} className="size-[34px] rounded-[10px] text-sm" />
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <span className="text-[11px] text-muted">Statement ของบัญชี</span>
        <span className="truncate text-sm font-bold">{wallet.name}</span>
      </span>
      <button aria-label="เปลี่ยนบัญชี" onClick={onChange} className="h-11 shrink-0 px-2.5 text-[13px] font-semibold text-indigo-700">
        เปลี่ยน
      </button>
    </div>
  )
}

/** W10c: the file. */
export function PickStep({ wallet, onChange, onFile }: { wallet: Account; onChange: () => void; onFile: (f: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-4.5 pb-5 *:shrink-0">
      <AccountBar wallet={wallet} onChange={onChange} />
      <p className="text-sm leading-relaxed text-slate-700">ดาวน์โหลด Statement บัญชีเป็นไฟล์ PDF จากแอปธนาคาร แล้วอัปโหลดที่นี่ แอปจะอ่านรายการเงินเข้า–ออกทั้งหมด แยกรายการที่บันทึกไว้แล้วออก และให้คุณเลือกก่อนบันทึก</p>
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        aria-label="เลือกไฟล์ PDF"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0]
          e.target.value = ''
          if (picked) onFile(picked)
        }}
      />
      <button onClick={() => input.current?.click()} className="flex flex-col items-center gap-2 rounded-[18px] border-2 border-dashed border-indigo-300 bg-indigo-50 px-4 py-6.5 text-indigo-800">
        <span className="grid size-12 place-items-center rounded-[14px] bg-white text-indigo-600">
          <FileText size={24} />
        </span>
        <span className="text-[15px] font-bold">เลือกไฟล์ PDF จากเครื่อง</span>
        <span className="text-xs text-indigo-700">ไฟล์ Statement รายเดือน ขนาดไม่เกิน 10 MB</span>
      </button>
      <div className="flex flex-col gap-2">
        <span className="text-[13px] font-bold">ธนาคารที่อ่านได้ตอนนี้</span>
        <div className="flex flex-wrap gap-1.5">
          {['กสิกรไทย', 'ไทยพาณิชย์'].map((bank) => (
            <span key={bank} className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
              {bank}
            </span>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-2.5 rounded-[14px] border border-slate-200 bg-slate-50 p-3.5">
        <span className="text-[13px] font-bold">ขอ Statement จากแอปธนาคารยังไง</span>
        <ol className="flex list-decimal flex-col gap-1 pl-5 text-xs leading-relaxed text-slate-600">
          <li>เปิดแอปธนาคาร เลือกบัญชีที่ต้องการ</li>
          <li>หาเมนู “ขอ Statement” หรือ “รายการเดินบัญชี”</li>
          <li>เลือกเดือน แล้วบันทึกเป็น PDF ลงเครื่อง</li>
        </ol>
      </div>
      <span className="text-xs leading-relaxed text-muted">อ่านไฟล์ในเครื่องนี้ ไม่เก็บไฟล์และรหัส PDF ไว้ในแอป</span>
    </div>
  )
}

interface FileStepProps {
  wallet: Account
  onChange: () => void
  file: Pick<File, 'name' | 'size'>
  onChangeFile: () => void
  password: string
  onPassword: (p: string) => void
  error: string | null
  onStart: () => void
}

export function FileStep({ wallet, onChange, file, onChangeFile, password, onPassword, error, onStart }: FileStepProps) {
  const tooBig = file.size > MAX_STATEMENT_BYTES
  return (
    <form
      noValidate
      onSubmit={(e: FormEvent) => {
        e.preventDefault()
        if (!tooBig) onStart()
      }}
      className="flex min-h-0 flex-1 flex-col"
    >
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-5 pt-4.5 pb-5 *:shrink-0">
        <AccountBar wallet={wallet} onChange={onChange} />
        <div className="flex items-center gap-3 rounded-[14px] border border-slate-200 bg-slate-50 px-3.5 py-3">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-[10px] bg-rose-100 text-[11px] font-bold text-rose-700">
            PDF
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-px">
            <span className="truncate text-sm font-semibold">{file.name}</span>
            <span className="text-xs text-muted">{Math.max(1, Math.round(file.size / 1024))} KB</span>
          </span>
          <button type="button" onClick={onChangeFile} className="h-11 shrink-0 px-2.5 text-[13px] font-semibold text-indigo-700">
            เปลี่ยนไฟล์
          </button>
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="bs-pw" className="text-[13px] font-semibold text-slate-700">
            รหัสเปิดไฟล์ PDF <span className="font-normal text-muted">(ถ้ามี)</span>
          </label>
          <input
            id="bs-pw"
            type="password"
            autoComplete="off"
            value={password}
            onChange={(e) => onPassword(e.target.value)}
            className="h-12 rounded-xl border-[1.5px] border-slate-300 bg-white px-3.5 text-base"
          />
          <span className="text-xs leading-normal text-muted">ธนาคารส่วนใหญ่ตั้งรหัสเป็นวันเดือนปีเกิด ดูรูปแบบได้ในอีเมลหรือหน้าที่ดาวน์โหลดไฟล์</span>
        </div>
        {tooBig && <ErrorNote>ไฟล์ใหญ่เกิน 10 MB</ErrorNote>}
        {error && <ErrorNote>{error}</ErrorNote>}
      </div>
      <Footer>
        <button disabled={tooBig} className={`h-[52px] w-full rounded-[14px] text-[15px] font-bold ${tooBig ? 'bg-slate-200 text-slate-600' : 'bg-indigo-600 text-white'}`}>
          อ่านรายการ
        </button>
      </Footer>
    </form>
  )
}

interface WrongProps {
  statement: BankStatement
  wallet: Account
  owner: WalletMatch['owner']
  onOwner: (id: string) => void
  onAccount: () => void
  onFile: () => void
}

/** The file is another account's: not in the design, so the words need the PO's OK. */
export function WrongAccountStep({ statement, wallet, owner, onOwner, onAccount, onFile }: WrongProps) {
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-y-auto p-6 text-center">
        <span className="grid size-16 place-items-center rounded-[20px] bg-amber-50 text-amber-700">
          <CircleAlert size={30} />
        </span>
        <h2 className="text-lg font-bold">ไฟล์นี้เป็นของบัญชีอื่น</h2>
        <p role="alert" className="max-w-[300px] text-[13px] leading-relaxed text-slate-600">
          ไฟล์นี้คือบัญชี {BANK_CODE_LABEL[statement.bank]} •••• {statement.accountLast4} {owner ? `ซึ่งตรงกับ “${owner.name}” ในแอป` : ''} ไม่ใช่ “{wallet.name}” ที่เลือกไว้
        </p>
      </div>
      <Footer>
        {owner && (
          <button onClick={() => onOwner(owner.id)} className="h-[52px] w-full truncate rounded-[14px] bg-indigo-600 px-4 text-[15px] font-bold text-white">
            นำเข้าลง “{owner.name}” แทน
          </button>
        )}
        <button onClick={onAccount} className={`h-[52px] w-full rounded-[14px] text-[15px] font-bold ${owner ? 'border border-slate-300 bg-white text-slate-700' : 'bg-indigo-600 text-white'}`}>
          เลือกบัญชีอื่น
        </button>
        <button onClick={onFile} className="h-11 w-full text-sm font-semibold text-slate-600">
          เลือกไฟล์อื่น
        </button>
      </Footer>
    </>
  )
}

interface ReviewProps {
  statement: BankStatement
  wallet: Account
  accounts: Account[]
  cards: CreditCard[]
  rows: BankRow[]
  balance: ReturnType<typeof compareBalance>
  onToggle: (row: BankRow) => void
  onEdit: (id: string) => void
  onSave: () => void
  saving?: boolean
  error?: string | null
}

const TAG = {
  in: 'bg-emerald-100 text-emerald-800',
  out: 'bg-rose-100 text-rose-800',
  xfer: 'bg-indigo-100 text-indigo-800',
  card: 'bg-violet-100 text-violet-800',
}

/** W13: check the rows, next to whether the balance will agree with the bank's. */
export function ReviewStep({ statement, wallet, accounts, cards, rows, balance, onToggle, onEdit, onSave, saving = false, error = null }: ReviewProps) {
  const { fresh, saved } = rowGroups(rows)
  const flow = chosenFlow(rows)
  const count = chosenRows(rows).length
  const agrees = balance.diff === 0
  const tagOf = (r: BankRow) => {
    const as = saveAs(r)
    if (as === 'xfer') return `${r.income ? 'โอนจาก' : 'โอนไป'} ${findWallet(accounts, r.toWalletId)?.name ?? 'บัญชีอื่น'} · ${r.income ? 'ไม่นับรายรับ' : 'ไม่นับรายจ่าย'}`
    if (as === 'card') return `จ่ายบิล ${cards.find((c) => c.id === r.cardId)?.card_name ?? 'บัตร'} · ไม่นับซ้ำ`
    return as === 'in' ? 'รายรับ' : 'รายจ่าย'
  }

  const row = (r: BankRow, i: number) => {
    const as = saveAs(r)
    const done = r.flag === 'done'
    // Said in words only while it matters: a duplicate, or a row that still needs an answer.
    const warn = r.flag && (r.flag === 'dup' || done || needsChoice(r)) ? BANK_FLAG_LABEL[r.flag](r.flagRef) : null
    return (
      <div key={r.id} className={`flex min-h-[60px] items-center gap-1 py-1.5 pr-3.5 pl-1 ${i ? 'border-t border-slate-100' : ''}`}>
        <button role="checkbox" aria-checked={r.on && !done} disabled={done} aria-label={`${r.on ? 'ไม่นำเข้า' : 'นำเข้า'} ${r.title}`} onClick={() => onToggle(r)} className="grid size-11 shrink-0 place-items-center">
          <span className={`grid size-[22px] place-items-center rounded-[7px] border-2 text-white ${done ? 'border-slate-300 bg-slate-100' : r.on ? 'border-indigo-600 bg-indigo-600' : 'border-slate-400 bg-white'}`}>{r.on && !done && <Check size={14} strokeWidth={3} />}</span>
        </button>
        <button disabled={done} aria-label={`แก้ไข ${r.title}`} onClick={() => onEdit(r.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left">
          <span className="flex min-w-0 flex-1 flex-col gap-[3px]">
            <span className="truncate text-sm font-semibold">{r.title}</span>
            <span className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="shrink-0 text-xs text-muted">{dayMonth(dayOf(r.date))}</span>
              {!done && <span className={`max-w-full truncate rounded-full px-2 py-px text-[11px] font-bold ${TAG[as]}`}>{tagOf(r)}</span>}
              {!r.flag && (as === 'in' || as === 'out') && <CategoryBadge of={r.category} />}
              {warn && (
                <span className={`flex min-w-0 items-center gap-[3px] text-[11px] font-semibold ${done ? 'text-slate-600' : 'text-amber-700'}`}>
                  {!done && <CircleAlert size={12} className="shrink-0" />} <span className="truncate">{warn}</span>
                </span>
              )}
            </span>
          </span>
          <span className={`shrink-0 text-[15px] font-bold ${r.income ? 'text-emerald-700' : as === 'out' ? 'text-rose-700' : 'text-slate-700'}`}>{signed(r.income ? r.amount : -r.amount)}</span>
          {!done && <ChevronRight size={16} className="shrink-0 text-slate-400" />}
        </button>
      </div>
    )
  }

  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto bg-page px-4 pt-3.5 pb-4 *:shrink-0">
        <section className="flex flex-col gap-2.5 rounded-[18px] border border-slate-200 bg-white p-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[15px] font-bold">
              {BANK_CODE_LABEL[statement.bank]} · {periodLabel(statement.periodFrom, statement.periodTo)}
            </span>
            <span className="shrink-0 text-xs text-muted">พบ {rows.length} รายการ</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-px rounded-xl bg-emerald-50 px-2.5 py-2">
              <span className="text-[11px] font-semibold text-emerald-700">เงินเข้าที่จะเพิ่ม</span>
              <span className="text-[15px] font-bold text-emerald-800">{signed(flow.in)}</span>
            </div>
            <div className="flex flex-col gap-px rounded-xl bg-rose-50 px-2.5 py-2">
              <span className="text-[11px] font-semibold text-rose-700">เงินออกที่จะเพิ่ม</span>
              <span className="text-[15px] font-bold text-rose-800">−{baht(flow.out)}</span>
            </div>
          </div>
          <div aria-label="เทียบยอด" role="group" className={`flex flex-col gap-1 rounded-xl border px-3 py-2.5 ${agrees ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50'}`}>
            <div className="flex justify-between gap-2 text-[13px]">
              <span className="text-slate-600">ยอดปลายงวดตาม Statement</span>
              <span className="font-bold">{baht(balance.bank)}</span>
            </div>
            <div className="flex justify-between gap-2 text-[13px]">
              <span className="text-slate-600">ยอดในแอปหลังนำเข้า</span>
              <span className="font-bold">{baht(balance.app)}</span>
            </div>
            <span role="status" className={`flex items-center gap-1.5 text-xs font-semibold ${agrees ? 'text-emerald-700' : 'text-amber-800'}`}>
              {agrees ? <CircleCheck size={14} className="shrink-0" /> : <CircleAlert size={14} className="shrink-0" />}
              {agrees ? 'ยอดตรงกับธนาคาร' : `ต่างจากธนาคาร ${baht(Math.abs(balance.diff))} เช็กรายการที่ติ๊กออกหรือติ๊กเพิ่ม`}
            </span>
          </div>
        </section>

        {rows.length > 0 && rows.every((r) => r.flag === 'done') && <Notice>นำเข้าไฟล์นี้แล้ว ไม่มีรายการใหม่ใน “{wallet.name}”</Notice>}

        {fresh.length > 0 && (
          <Group title={`รายการใหม่ ${fresh.length} รายการ`} sub="เลือกไว้ให้แล้ว แตะช่องติ๊กเพื่อเอาออก · หมวดเป็นการเดาของแอป แตะรายการเพื่อเปลี่ยน">
            {fresh.map(row)}
          </Group>
        )}
        {saved.length > 0 && (
          <Group title={`บันทึกไว้แล้ว ${saved.length} รายการ`} sub="ยอดและวันที่ตรงกับในแอป จึงไม่นำเข้าซ้ำ">
            {saved.map(row)}
          </Group>
        )}
        {rows.length === 0 && <p className="py-6 text-center text-[13px] text-muted">ไม่มีรายการในช่วงนี้</p>}
      </div>
      <Footer>
        {error && <ErrorNote>{error}</ErrorNote>}
        <button disabled={!count || saving} onClick={onSave} className={`h-[52px] w-full rounded-[14px] text-[15px] font-bold ${count ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
          {saving ? 'กำลังบันทึก…' : count ? `นำเข้า ${count} รายการ` : 'ยังไม่ได้เลือกรายการ'}
        </button>
      </Footer>
    </>
  )
}

function Group({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <div className="flex flex-col gap-px px-1">
        <h2 className="text-sm font-bold">{title}</h2>
        <span className="text-xs text-muted">{sub}</span>
      </div>
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">{children}</div>
    </section>
  )
}
