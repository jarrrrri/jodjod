// JJ-15: a wallet's details (W2). Shown by App in place of the accounts tab while
// `useUi.walletDetailId` is set; see `openWalletDetail`.
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, ChevronLeft, ChevronRight, FileText, Pencil, Trash2 } from 'lucide-react'
import { useLayoutEffect, useMemo, useState, type ReactNode } from 'react'
import { Segmented } from '../../components/ui/controls'
import { hasStatements } from '../../lib/bankStatement/review'
import { baht, signed } from '../../lib/format'
import { findWallet, isArchived, isLastWallet, walletBalance, walletColor, walletMonthFlow, walletMonthTransfers, WALLET_KIND_LABEL } from '../../lib/wallets'
import { useData } from '../../store/data'
import { closeWalletDetail, openSheet, useUi } from '../../store/ui'
import type { WalletKind } from '../../types/database'
import { WALLET_ICON } from './walletStyle'
import { groupByDay, openingRow, PAGE_SIZE, ROW_COLOR, WALLET_FILTERS, walletRows, type RowKind, type WalletFilter, type WalletRow } from './WalletDetailRows'

const ROW_ICON = { in: ArrowDownLeft, out: ArrowUpRight, xfer: ArrowLeftRight } satisfies Record<RowKind, unknown>
const ROW_BG: Record<RowKind, string> = { in: '#ECFDF5', out: '#FFF1F2', xfer: '#F1F5F9' }

interface Props {
  walletId: string
  /** For tests: the filter it opens with. */
  initialFilter?: WalletFilter
}

/** Opening another wallet starts again from "ทั้งหมด" and the first page. */
export function WalletDetail(props: Props) {
  return <Details key={props.walletId} {...props} />
}

function Details({ walletId, initialFilter = 'all' }: Props) {
  const accounts = useData((s) => s.accounts)
  const transactions = useData((s) => s.transactions)
  const categories = useData((s) => s.categories)
  const today = useUi((s) => s.today)
  const [filter, setFilter] = useState<WalletFilter>(initialFilter)
  const [shown, setShown] = useState(PAGE_SIZE)
  const wallet = findWallet(accounts, walletId)
  // JJ-37: from the store as it is now, so deleting the other wallet disables this at once.
  const isLast = isLastWallet(accounts, walletId)
  // Back or forward to a history entry of a deleted wallet shows the list.
  const deleted = accounts.some((a) => a.id === walletId && isArchived(a))
  useLayoutEffect(() => {
    if (deleted) useUi.setState({ walletDetailId: null })
  }, [deleted])
  const rows = useMemo(() => (wallet ? walletRows(wallet, transactions, accounts, categories, filter) : []), [wallet, transactions, accounts, categories, filter])
  const totals = useMemo(
    () => (wallet ? { balance: walletBalance(wallet, transactions), flow: walletMonthFlow(wallet, transactions, today), moved: walletMonthTransfers(wallet, transactions, today) } : null),
    [wallet, transactions, today],
  )

  const header = (
    <header className="flex h-14 shrink-0 items-center gap-1 px-2">
      <button type="button" aria-label="กลับไปหน้ากระเป๋าเงิน" onClick={closeWalletDetail} className="grid size-11 shrink-0 place-items-center rounded-xl">
        <ChevronLeft size={22} />
      </button>
      <h1 className="truncate text-lg font-bold">{wallet?.name ?? 'กระเป๋าเงิน'}</h1>
      {wallet?.is_default && <span className="shrink-0 rounded-full bg-[#EEF2FF] px-1.5 text-[11px] font-bold text-[#3730A3]">บัญชีหลัก</span>}
      {wallet && (
        <>
          <button
            type="button"
            aria-label={`แก้ไขบัญชี ${wallet.name}`}
            onClick={() => openSheet({ kind: 'walletForm', id: wallet.id })}
            className="ml-auto flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-[#4338CA]"
          >
            <Pencil size={16} aria-hidden /> แก้ไข
          </button>
          <button
            type="button"
            aria-label={`ลบบัญชี ${wallet.name}`}
            onClick={() => openSheet({ kind: 'walletDelete', walletId: wallet.id })}
            disabled={isLast}
            aria-disabled={isLast || undefined}
            aria-describedby={isLast ? 'last-wallet-note' : undefined}
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold disabled:text-slate-400 text-[#BE123C]"
          >
            <Trash2 size={16} aria-hidden /> ลบ
          </button>
        </>
      )}
    </header>
  )
  // Seen without a tap: phones have no hover for a tooltip.
  const lastNote = wallet && isLast && (
    <p id="last-wallet-note" className="-mt-2 px-4 pb-1 text-right text-xs text-muted">
      ต้องมีอย่างน้อยหนึ่งบัญชี
    </p>
  )
  if (!wallet || !totals) {
    return (
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-6">
        {header}
      {lastNote}
        <p className="py-6 text-center text-sm text-muted">ไม่พบกระเป๋านี้ อาจถูกลบไปแล้ว</p>
      </div>
    )
  }

  const kind = wallet.kind as WalletKind
  const Icon = WALLET_ICON[kind]
  const color = walletColor(wallet)
  const { balance, flow, moved } = totals
  const days = groupByDay(rows.slice(0, shown), today)
  const more = rows.length - shown
  const opening = more > 0 ? null : openingRow(wallet, filter)
  const pickFilter = (f: WalletFilter) => {
    setFilter(f)
    setShown(PAGE_SIZE)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-6">
      {header}
      {lastNote}
      <div className="flex flex-col gap-3 px-4">
        <section className="flex flex-col gap-3 rounded-[20px] border border-slate-200 bg-white px-4 py-4">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl" style={{ color: color.fg, background: color.bg }}>
              <Icon size={20} />
            </span>
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-xs text-muted">
                {WALLET_KIND_LABEL[kind]}
                {wallet.institution && ` · ${wallet.institution}`} · คงเหลือ
              </span>
              <span className={`text-[28px] leading-tight font-bold ${balance < 0 ? 'text-rose-700' : ''}`}>{baht(balance)}</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col rounded-[14px] bg-emerald-50 px-3 py-2.5">
              <span className="text-xs text-emerald-700">เงินเข้าเดือนนี้</span>
              <span className="text-lg font-bold text-emerald-800">{baht(flow.in)}</span>
              {moved.in > 0 && <span className="text-[11px] text-emerald-700">รับโอนอีก {baht(moved.in)} ไม่นับรวม</span>}
            </div>
            <div className="flex flex-col rounded-[14px] bg-rose-50 px-3 py-2.5">
              <span className="text-xs text-rose-700">เงินออกเดือนนี้</span>
              <span className="text-lg font-bold text-rose-800">{baht(flow.out)}</span>
              {moved.out > 0 && <span className="text-[11px] text-rose-700">โอนออกอีก {baht(moved.out)} ไม่นับรวม</span>}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <FlowButton onClick={() => openSheet({ kind: 'walletFlow', walletId: wallet.id, mode: 'in' })}>
              <ArrowDownLeft size={15} /> เงินเข้า
            </FlowButton>
            <FlowButton onClick={() => openSheet({ kind: 'walletFlow', walletId: wallet.id, mode: 'out' })}>
              <ArrowUpRight size={15} /> จ่ายออก
            </FlowButton>
            <FlowButton onClick={() => openSheet({ kind: 'walletFlow', walletId: wallet.id, mode: 'xfer' })}>
              <ArrowLeftRight size={15} /> โอน
            </FlowButton>
          </div>
          {hasStatements(wallet) && (
            <button onClick={() => openSheet({ kind: 'bankStatement', walletId: wallet.id })} className="flex w-full items-center gap-2.5 rounded-[14px] border border-indigo-200 bg-indigo-50 py-2.5 pr-2.5 pl-3 text-left text-indigo-800">
              <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-[10px] bg-indigo-100 text-indigo-700">
                <FileText size={17} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-px">
                <span className="text-[13px] font-bold">นำเข้า Statement บัญชี (PDF)</span>
                <span className="truncate text-xs text-indigo-700">ดึงรายการเงินเข้า–ออกทั้งเดือนอัตโนมัติ</span>
              </span>
              <ChevronRight size={16} className="shrink-0" />
            </button>
          )}
        </section>

        <Segmented label="กรองรายการ" options={WALLET_FILTERS} value={filter} onValue={pickFilter} />

        <section aria-label="รายการ" className="flex flex-col rounded-[20px] border border-slate-200 bg-white px-4 py-1">
          {days.map((day) => (
            <div key={day.key} className="flex flex-col">
              <h2 className="pt-3 pb-1 text-xs font-semibold text-muted">{day.label}</h2>
              {day.rows.map((row) => (
                <Row key={row.tx.id} row={row} />
              ))}
            </div>
          ))}
          {rows.length === 0 && (
            <div className="flex flex-col items-center gap-1 py-6 text-center">
              <span className="text-sm font-semibold">ยังไม่มีรายการในหมวดนี้</span>
              <span className="text-xs text-muted">กด “เงินเข้า” หรือ “จ่ายออก” ด้านบนเพื่อบันทึก</span>
            </div>
          )}
          {more > 0 && (
            <button onClick={() => setShown((n) => n + PAGE_SIZE)} className="my-2 h-10 rounded-xl border border-slate-200 text-[13px] font-semibold text-slate-700">
              ดูเพิ่ม ({more} รายการ)
            </button>
          )}
          {opening && (
            <div data-row="opening" className="flex items-center justify-between gap-3 border-t border-slate-100 py-3">
              <span className="text-[13px] text-muted">{opening.label}</span>
              <span className="text-[15px] font-bold">{baht(opening.amount)}</span>
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

function Row({ row }: { row: WalletRow }) {
  const Icon = ROW_ICON[row.kind]
  const body = (
    <>
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full" style={{ color: ROW_COLOR[row.kind], background: ROW_BG[row.kind] }}>
        <Icon size={16} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-[15px] font-semibold">{row.title}</span>
        <span className="truncate text-[11px] text-muted">{row.detail}</span>
      </span>
      <span className="shrink-0 text-[15px] font-bold" style={{ color: ROW_COLOR[row.kind] }}>
        {signed(row.amount)}
      </span>
    </>
  )
  const className = 'flex items-center gap-3 border-b border-slate-100 py-2.5 text-left last:border-b-0'
  // Transfers have no form to edit them in yet, so they are not buttons.
  if (row.kind === 'xfer') return <div data-row={row.kind} className={className}>{body}</div>
  return (
    <button data-row={row.kind} onClick={() => openSheet({ kind: 'tx', tx: row.tx, date: new Date(row.tx.tx_date) })} className={className}>
      {body}
    </button>
  )
}

function FlowButton({ onClick, children }: { onClick: () => void; children: ReactNode }) {
  return (
    <button onClick={onClick} className="flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-[13px] font-semibold text-slate-700">
      {children}
    </button>
  )
}
