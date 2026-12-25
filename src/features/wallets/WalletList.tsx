import { ArrowDownLeft, ArrowDownUp, ArrowLeftRight, ArrowUpRight, ChevronDown, ChevronRight, Plus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { baht } from '../../lib/format'
import { activeWallets, monthFlowAll, WALLET_KIND_LABEL, walletBalance, walletColor, walletGroups, walletMonthFlow, walletMonthTransfers, walletsTotal } from '../../lib/wallets'
import { useData } from '../../store/data'
import { openSheet, openWalletDetail, useUi } from '../../store/ui'
import type { Account, WalletKind } from '../../types/database'
import { toggleRow } from './openRow'
import { WALLET_ICON } from './walletStyle'

const plus = (n: number) => `+${baht(n)}`
const minus = (n: number) => `−${baht(n)}`
const signed = (n: number) => (n < 0 ? minus(-n) : baht(n))

/** The "กระเป๋าเงิน" tab: wallets in groups (see `walletGroups`), with their balances. */
export function WalletList() {
  const accounts = useData((s) => s.accounts)
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  const wallets = activeWallets(accounts)
  const groups = walletGroups(wallets).filter((g) => g.wallets.length > 0)
  const total = walletsTotal(wallets, transactions)
  // Money in and out of deleted wallets still counts, as in the monthly summary.
  const flow = monthFlowAll(accounts, transactions, today)
  // Every row starts closed, on each visit; the user opens the one they want.
  const [openId, setOpenId] = useState<string | null>(null)

  return (
    <div className="flex flex-col gap-3 px-4 pt-3.5">
      <section aria-label="สรุปกระเป๋าเงิน" className="flex flex-col gap-3 rounded-[20px] border border-slate-200 bg-white px-4 py-3.5">
        <div className="flex flex-col">
          <span className="text-xs text-muted">เงินในทุกกระเป๋ารวมกัน</span>
          <span className={`text-[26px] leading-tight font-bold break-words ${total < 0 ? 'text-rose-700' : 'text-slate-900'}`}>{signed(total)}</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <FlowBox label="เงินเข้าเดือนนี้" value={plus(flow.in)} tone="text-emerald-700" />
          <FlowBox label="ใช้ไปเดือนนี้" value={minus(flow.out)} tone="text-rose-700" />
        </div>
        {flow.transfer > 0 && (
          <p data-testid="transfer-note" className="flex items-start gap-1.5 text-[11px] leading-relaxed text-muted">
            <ArrowLeftRight size={13} className="mt-px shrink-0" />
            <span>โอนระหว่างกระเป๋า {baht(flow.transfer)} เดือนนี้ ไม่นับเป็นรายรับหรือรายจ่าย</span>
          </p>
        )}
      </section>

      {groups.map((g) => (
        <section key={g.id} aria-label={g.label} className="flex flex-col rounded-[20px] border border-slate-200 bg-white px-4 pt-3 pb-1.5">
          {/* Just the name: the summary card has the total and each row has its own balance. */}
          <div className="flex items-center justify-between pb-1">
            <h2 className="text-[15px] font-bold">{g.label}</h2>
            {g.id === 'spending' && wallets.length > 1 && (
              <button onClick={() => openSheet({ kind: 'sortWallets' })} className="-my-1 -mr-2 flex h-10 items-center gap-1.5 rounded-full border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700">
                <ArrowDownUp size={15} /> จัดลำดับ
              </button>
            )}
          </div>
          {g.wallets.map((w, i) => (
            <WalletRow
              key={w.id}
              wallet={w}
              first={i === 0}
              open={openId === w.id}
              balance={walletBalance(w, transactions)}
              flow={walletMonthFlow(w, transactions, today)}
              moved={walletMonthTransfers(w, transactions, today)}
              onToggle={() => setOpenId(toggleRow(openId, w.id))}
            />
          ))}
          {g.id === 'spending' && (
            <button
              onClick={() => openSheet({ kind: 'walletForm' })}
              className="my-1.5 flex h-11 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-slate-300 text-[13px] font-semibold text-slate-700"
            >
              <Plus size={15} /> เพิ่มบัญชีธนาคาร / วอลเล็ต / เงินสด
            </button>
          )}
        </section>
      ))}

      {groups.length === 0 && (
        <section className="flex flex-col items-center gap-2 rounded-[20px] border border-slate-200 bg-white px-4 py-5 text-center">
          <span className="text-sm font-semibold">ยังไม่มีกระเป๋าเงิน</span>
          <span className="text-xs text-muted">เพิ่มบัญชีธนาคาร วอลเล็ต หรือเงินสด เพื่อดูยอดคงเหลือแยกแต่ละที่</span>
          <button onClick={() => openSheet({ kind: 'walletForm' })} className="mt-1 flex h-10 items-center gap-1.5 rounded-full bg-indigo-600 px-4 text-[13px] font-semibold text-white">
            <Plus size={15} /> เพิ่มบัญชี / วอลเล็ต
          </button>
        </section>
      )}
    </div>
  )
}

function FlowBox({ label, value, tone, note }: { label: string; value: string; tone: string; note?: string | false }) {
  return (
    <div className="flex min-w-0 flex-col rounded-xl bg-slate-50 px-3 py-2">
      <span className="text-[11px] text-muted">{label}</span>
      <span className={`text-[15px] font-bold break-words ${tone}`}>{value}</span>
      {note && <span className="text-[11px] text-muted">{note}</span>}
    </div>
  )
}

interface RowProps {
  wallet: Account
  first: boolean
  open: boolean
  balance: number
  flow: { in: number; out: number }
  /** Transfers of the month, which `flow` leaves out. */
  moved: { in: number; out: number }
  onToggle: () => void
}

function WalletRow({ wallet: w, first, open, balance, flow, moved, onToggle }: RowProps) {
  const kind = w.kind as WalletKind
  const Icon = WALLET_ICON[kind]
  const color = walletColor(w)
  const panel = `wallet-${w.id}`

  return (
    <div className={`flex flex-col ${first ? '' : 'border-t border-slate-100'}`}>
      <button onClick={onToggle} aria-expanded={open} aria-controls={panel} className="flex items-center gap-3 py-3 text-left">
        <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ color: color.fg, background: color.bg }}>
          <Icon size={20} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="flex min-w-0 items-center gap-1.5"><span className="truncate text-[15px] font-semibold">{w.name}</span>{w.is_default && <span className="shrink-0 rounded-full bg-[#EEF2FF] px-1.5 text-[11px] font-bold text-[#3730A3]">บัญชีหลัก</span>}</span>
          <span className="truncate text-xs text-muted">
            {WALLET_KIND_LABEL[kind]}
            {w.institution && ` · ${w.institution}`}
          </span>
        </span>
        <span className={`shrink-0 text-[15px] font-bold ${balance < 0 ? 'text-rose-700' : ''}`}>{signed(balance)}</span>
        <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div id={panel} className="flex flex-col gap-2.5 pb-3">
          <div className="grid grid-cols-2 gap-2">
            <FlowBox label="เงินเข้าเดือนนี้" value={plus(flow.in)} tone="text-emerald-700" note={moved.in > 0 && `รับโอนอีก ${baht(moved.in)} ไม่นับรวม`} />
            <FlowBox label="เงินออกเดือนนี้" value={minus(flow.out)} tone="text-rose-700" note={moved.out > 0 && `โอนออกอีก ${baht(moved.out)} ไม่นับรวม`} />
          </div>
          <div className="flex gap-2">
            <FlowButton onClick={() => openSheet({ kind: 'walletFlow', walletId: w.id, mode: 'in' })}>
              <ArrowDownLeft size={14} /> เงินเข้า
            </FlowButton>
            <FlowButton onClick={() => openSheet({ kind: 'walletFlow', walletId: w.id, mode: 'out' })}>
              <ArrowUpRight size={14} /> จ่ายออก
            </FlowButton>
            <FlowButton onClick={() => openSheet({ kind: 'walletFlow', walletId: w.id, mode: 'xfer' })}>
              <ArrowLeftRight size={14} /> โอน
            </FlowButton>
          </div>
          <button onClick={() => openWalletDetail(w.id)} className="-my-1 flex h-10 items-center justify-center gap-0.5 self-center px-2 text-[13px] font-semibold text-indigo-700">
            ดูรายละเอียดทั้งหมด <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  )
}

function FlowButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-[13px] font-semibold text-slate-700">
      {children}
    </button>
  )
}
