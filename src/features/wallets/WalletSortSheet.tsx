import { Lock, Menu } from 'lucide-react'
import { useState, type PointerEvent } from 'react'
import { PresetChip } from '../../components/ui/PresetChip'
import { Sheet } from '../../components/ui/Sheet'
import { baht } from '../../lib/format'
import { WALLET_PRESETS, type WalletPreset } from '../../lib/walletSort'
import { activeWallets, WALLET_KIND_LABEL, walletBalance, walletColor, walletGroups } from '../../lib/wallets'
import { reorderWallets, useData } from '../../store/data'
import { closeSheet } from '../../store/ui'
import type { Account, WalletKind } from '../../types/database'
import { WALLET_ICON } from './walletStyle'

const ROW = 56
const STEP = ROW + 8 // row height plus the gap below it

/**
 * JJ-101: "จัดลำดับบัญชี". Same pattern as the card sort sheet. A row moves only inside its own group;
 * the main wallet stays locked first in its group (JJ-39). Every change is saved at once.
 */
export function WalletSortSheet() {
  const accounts = useData((s) => s.accounts)
  const transactions = useData((s) => s.transactions)
  const groups = walletGroups(activeWallets(accounts)).filter((g) => g.wallets.length > 0)

  // Ids to save: the movable wallets of each group, spending first.
  const idsOf = (lists: Account[][]) => lists.flatMap((l) => l.filter((w) => !w.is_default).map((w) => w.id))
  const save = (replace: Map<string, Account[]>) => void reorderWallets(idsOf(groups.map((g) => replace.get(g.id) ?? g.wallets)))

  // The preset tapped last and the order it gave: a manual move or a failed save changes the order and clears the highlight.
  const [picked, setPicked] = useState<{ label: string; order: string } | null>(null)
  const order = idsOf(groups.map((g) => g.wallets)).join()

  function pick(p: WalletPreset) {
    const sorted = new Map(groups.map((g) => [g.id, [...g.wallets.filter((w) => w.is_default), ...p.sort(g.wallets.filter((w) => !w.is_default), transactions)]]))
    setPicked({ label: p.label, order: idsOf([...sorted.values()]).join() })
    save(sorted)
  }

  return (
    <Sheet title="จัดลำดับบัญชี" subtitle="ใช้ลำดับนี้ทั้งหน้าบัญชีของฉัน ปุ่ม “จ่ายจาก” ในแชท และหน้าเลือกบัญชี">
      <div className="flex flex-col gap-2">
        <span className="text-xs font-semibold text-slate-700">เรียงอัตโนมัติ</span>
        <div className="flex flex-wrap gap-2">
          {WALLET_PRESETS.map((p) => (
            <PresetChip key={p.label} label={p.label} selected={picked?.label === p.label && picked.order === order} onClick={() => pick(p)} />
          ))}
        </div>
      </div>
      <span className="text-xs font-semibold text-slate-700">หรือจัดเอง: แตะค้างที่ ☰ แล้วลากขึ้นลง</span>
      {groups.map((g) => (
        <GroupList key={g.id} label={g.label} wallets={g.wallets} balanceOf={(w) => walletBalance(w, transactions)} onChange={(list) => save(new Map([[g.id, list]]))} />
      ))}
      <p className="text-[11px] leading-relaxed text-muted">บัญชีหลักอยู่บนสุดเสมอ อยากให้บัญชีอื่นขึ้นก่อน ให้ตั้งบัญชีนั้นเป็นบัญชีหลักในหน้าแก้ไขบัญชี</p>
      <button onClick={() => closeSheet()} className="h-12 shrink-0 rounded-[14px] bg-indigo-600 text-[15px] font-semibold text-white">
        เสร็จ
      </button>
    </Sheet>
  )
}

function GroupList({ label, wallets, balanceOf, onChange }: { label: string; wallets: Account[]; balanceOf: (w: Account) => number; onChange: (list: Account[]) => void }) {
  const [drag, setDrag] = useState<{ id: string; startY: number; dy: number } | null>(null)
  // The locked main wallet is first; only the rest can move.
  const lockedCount = wallets.filter((w) => w.is_default).length
  const last = wallets.length - 1
  const from = wallets.findIndex((w) => w.id === drag?.id)
  const clamp = (i: number) => Math.max(lockedCount, Math.min(last, i))
  const to = drag ? clamp(from + Math.round(drag.dy / STEP)) : from

  function move(index: number, target: number) {
    const list = [...wallets]
    list.splice(clamp(target), 0, ...list.splice(index, 1))
    onChange(list)
  }

  function offset(i: number) {
    if (!drag) return 0
    if (i === from) return drag.dy
    if (from < i && i <= to) return -STEP
    return to <= i && i < from ? STEP : 0
  }

  function onMove(e: PointerEvent) {
    if (!drag) return
    const dy = Math.max((lockedCount - from) * STEP - 20, Math.min((last - from) * STEP + 20, e.clientY - drag.startY))
    setDrag({ ...drag, dy })
  }

  return (
    <div className="flex flex-col gap-2" role="group" aria-label={label}>
      <span className="text-xs font-bold text-slate-900">{label}</span>
      {wallets.map((w, i) => {
        const dragging = w.id === drag?.id
        const kind = w.kind as WalletKind
        const Icon = WALLET_ICON[kind]
        const color = walletColor(w)
        return (
          <div
            key={w.id}
            style={{ height: ROW, transform: `translateY(${offset(i)}px)` }}
            className={`relative flex shrink-0 items-center gap-2.5 rounded-[14px] border bg-white pr-1 pl-3 ${dragging ? 'z-10 border-indigo-300 shadow-xl' : 'border-slate-100'}`}
          >
            <span className="w-5 shrink-0 text-center text-[13px] font-bold text-slate-500">{i + 1}</span>
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-[10px]" style={{ color: color.fg, background: color.bg }}>
              <Icon size={17} />
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate text-sm font-semibold">{w.name}</span>
                {w.is_default && <span className="shrink-0 rounded-full bg-[#EEF2FF] px-1.5 text-[11px] font-bold text-[#3730A3]">บัญชีหลัก</span>}
              </span>
              <span className="truncate text-[11px] text-muted">
                {WALLET_KIND_LABEL[kind]} · {baht(balanceOf(w))}
              </span>
            </span>
            {w.is_default ? (
              <span role="img" aria-label="บัญชีหลักอยู่บนสุดเสมอ" className="grid h-12 w-11 shrink-0 place-items-center text-slate-400">
                <Lock size={16} />
              </span>
            ) : (
              <button
                aria-label={`จัดลำดับ ${w.name} ลำดับที่ ${i + 1} ลากขึ้นลง หรือกดลูกศรบนแป้นพิมพ์`}
                onPointerDown={(e) => {
                  if (e.button !== 0 || drag) return
                  e.currentTarget.setPointerCapture(e.pointerId)
                  setDrag({ id: w.id, startY: e.clientY, dy: 0 })
                }}
                onPointerMove={onMove}
                onPointerUp={() => {
                  if (!drag) return
                  setDrag(null)
                  move(from, to)
                }}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(e) => {
                  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return
                  e.preventDefault()
                  move(i, i + (e.key === 'ArrowUp' ? -1 : 1))
                }}
                className={`grid h-12 w-11 shrink-0 touch-none place-items-center rounded-[10px] ${dragging ? 'cursor-grabbing text-indigo-600' : 'text-slate-500'}`}
              >
                <Menu size={18} />
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
