import { ArrowDownToLine, ArrowUpFromLine, Info, Pencil, Plus } from 'lucide-react'
import { accountBalance, accountMonthFlow, accountStyle } from '../../lib/accounts'
import { baht, shortDate } from '../../lib/format'
import { useData } from '../../store/data'
import { openSheet, useUi } from '../../store/ui'

const signedBaht = (n: number) => `${n < 0 ? '−' : '+'}${baht(Math.abs(n))}`

/**
 * The investment accounts, with buy and sell buttons. Savings accounts are wallets now and show in
 * the wallet list instead.
 */
export function AccountList({ kind }: { kind: 'invest' }) {
  const transactions = useData((s) => s.transactions)
  const today = useUi((s) => s.today)
  const accounts = useData((s) => s.accounts)
    // JJ-82: a deleted (archived) account stays in the store only to name its rows.
    .filter((a) => a.kind === kind && a.archived_at == null)
    .sort((a, b) => a.sort_order - b.sort_order)
  const monthFlow = accounts.reduce((sum, a) => sum + accountMonthFlow(a, transactions, today), 0)

  return (
    <div className="flex flex-col gap-3 px-4 pt-3.5">
      <section className="flex flex-col rounded-[20px] border border-slate-200 bg-white px-4 py-3.5">
        <div className="flex items-baseline justify-between gap-2 pb-1.5">
          <h2 className="text-[15px] font-bold">พอร์ตลงทุน</h2>
          <span className="text-xs text-muted">
            {monthFlow ? `ลงเพิ่มเดือนนี้ ${signedBaht(monthFlow)}` : 'เดือนนี้ยังไม่มีรายการ'}
          </span>
        </div>
        {accounts.map((a, i) => {
          const style = accountStyle(a.type)
          const flow = accountMonthFlow(a, transactions, today)
          return (
            <div key={a.id} className={`flex flex-col gap-2.5 py-3 ${i ? 'border-t border-slate-100' : ''}`}>
              <button aria-label={`แก้ไข ${a.name}`} onClick={() => openSheet({ kind: 'accountForm', id: a.id })} className="flex items-center gap-3 text-left">
                <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl text-base font-bold" style={{ color: style.fg, background: style.bg }}>
                  {[...a.name][0]}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-[15px] font-semibold">{a.name}</span>
                  <span className="truncate text-xs text-muted">
                    {a.type}
                    {a.institution && ` · ${a.institution}`}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end">
                  <span className="text-[15px] font-bold">{baht(accountBalance(a, transactions))}</span>
                  <span className={`text-[11px] ${flow > 0 ? 'text-emerald-700' : flow < 0 ? 'text-rose-700' : 'text-muted'}`}>
                    {flow ? `${signedBaht(flow)} เดือนนี้` : a.value_updated_at ? `อัปเดต ${shortDate(new Date(a.value_updated_at))}` : ''}
                  </span>
                </span>
              </button>
              <div className="flex gap-2">
                <FlowButton onClick={() => openSheet({ kind: 'transfer', accountId: a.id, direction: 'deposit' })}>
                  <ArrowDownToLine size={14} /> ซื้อเพิ่ม
                </FlowButton>
                <FlowButton onClick={() => openSheet({ kind: 'transfer', accountId: a.id, direction: 'withdraw' })}>
                  <ArrowUpFromLine size={14} /> ขาย/ถอน
                </FlowButton>
                <FlowButton onClick={() => openSheet({ kind: 'accountForm', id: a.id })}>
                  <Pencil size={14} /> แก้มูลค่า
                </FlowButton>
              </div>
            </div>
          )
        })}
        {accounts.length === 0 && (
          <div className="flex flex-col items-center gap-1 py-5 text-center">
            <span className="text-sm font-semibold">ยังไม่มีพอร์ตลงทุน</span>
            <span className="text-xs text-muted">เพิ่มพอร์ตหุ้นหรือกองทุน แล้วใส่มูลค่าตั้งต้นได้เลย</span>
          </div>
        )}
        <button
          onClick={() => openSheet({ kind: 'accountForm', type: kind })}
          className="mt-1 flex h-11 items-center justify-center gap-1.5 rounded-xl border-[1.5px] border-dashed border-slate-300 text-[13px] font-semibold text-slate-700"
        >
          <Plus size={15} /> เพิ่มพอร์ตลงทุน
        </button>
      </section>
      <p className="flex gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
        <Info size={14} className="mt-0.5 shrink-0" />
        <span>
          มูลค่าพอร์ตคือตัวเลขที่คุณบันทึกเอง แอปไม่คำนวณกำไร/ขาดทุนให้ ซื้อเพิ่มจะบวกเงินต้น ถ้าราคาเปลี่ยนกด “แก้มูลค่า” ได้ทุกเมื่อ
        </span>
      </p>
    </div>
  )
}

function FlowButton({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className="flex h-10 flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-[13px] font-semibold text-slate-700">
      {children}
    </button>
  )
}
