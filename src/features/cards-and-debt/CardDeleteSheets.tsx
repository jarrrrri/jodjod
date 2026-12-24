import { Check, ChevronLeft, ChevronRight, Trash2, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { CategoryBadge } from '../../components/ui/CategoryBadge'
import { dayTitle, groupByDay, kindSign, txKind } from '../../lib/allTransactions'
import type { CardView } from '../../lib/calculators'
import { cardEffects, linkedRows } from '../../lib/deletedLabel'
import { baht, timeOf } from '../../lib/format'
import { allPicked, pickedRows, toggleAll, toggleId } from '../../lib/txSelection'
import { deleteCard, deleteTransactions, useData } from '../../store/data'
import { closeSheet, openSheet } from '../../store/ui'
import type { Transaction } from '../../types/database'

/** Rows add to what was charged; refunds, cashback and bill payments take away. */
const reduces = (t: Transaction) => t.type === 'INCOME' || t.type === 'CARD_BILL_PAYMENT'
const net = (rows: Transaction[]) => Math.round(rows.reduce((n, t) => n + (reduces(t) ? -t.amount : t.amount), 0) * 100) / 100

/** JJ-97 (D2): the card delete pop-up; says what stays and what goes, and can open the linked rows first. */
export function CardDeleteDialog({ card }: { card: CardView }) {
  const transactions = useData((s) => s.transactions)
  const linked = linkedRows(transactions, card.id).length
  const effects = cardEffects({ linked, installments: card.installments.length, subscriptions: card.subscriptions.length, owed: card.owed }, baht)
  const title = `ลบบัตร ${card.card_name}?`
  return (
    // Same z as the pages: this pop-up opens the linked rows page, which must cover it.
    <div className="absolute inset-0 z-20 flex items-center justify-center p-6">
      <button aria-label="ยกเลิก" tabIndex={-1} className="absolute inset-0 size-full bg-slate-900/50" onClick={() => closeSheet()} />
      <div role="alertdialog" aria-modal="true" aria-label={title} className="relative flex w-full max-w-80 flex-col items-center gap-2.5 rounded-[20px] bg-white px-5 pt-5 pb-4">
        <span className="grid size-12 place-items-center rounded-full bg-rose-50 text-rose-700">
          <Trash2 size={22} />
        </span>
        <h2 className="text-center text-[17px] font-bold break-words">{title}</h2>
        {effects.length > 0 && (
          <ul className="flex w-full flex-col gap-2 text-left text-[13px] leading-relaxed text-slate-700">
            {effects.map((e) => (
              <li key={e.text} className="flex items-start gap-2">
                <span aria-hidden="true" className={`mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-white ${e.stays ? 'bg-emerald-600' : 'bg-rose-600'}`}>
                  {e.stays ? <Check size={11} strokeWidth={3} /> : <X size={11} strokeWidth={3} />}
                </span>
                <span>
                  <span className="sr-only">{e.stays ? 'ยังอยู่: ' : 'จะถูกลบ: '}</span>
                  {e.text}
                </span>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-2 flex w-full flex-col gap-2">
          <button
            className="h-11 rounded-xl bg-rose-600 text-sm font-semibold text-white"
            onClick={() => {
              closeSheet()
              void deleteCard(card.id)
            }}
          >
            ยืนยัน ลบบัตร
          </button>
          {linked > 0 && (
            <button className="h-11 rounded-xl bg-indigo-50 text-sm font-semibold text-indigo-700" onClick={() => openSheet({ kind: 'cardLinked', cardId: card.id })}>
              ดูรายการที่ผูกกับบัตรนี้ ({linked})
            </button>
          )}
          <button autoFocus className="h-11 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700" onClick={() => closeSheet()}>
            ยกเลิก ไม่ลบ
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * JJ-97 (D3): every row linked to the card, from every month, by day; tap one to edit or delete it first.
 * JJ-100: "ลบหลายรายการ" turns on select mode, where rows are ticked and deleted together.
 */
export function CardLinkedPage({ card }: { card: CardView }) {
  const transactions = useData((s) => s.transactions)
  const rows = useMemo(() => linkedRows(transactions, card.id), [transactions, card.id])
  const days = useMemo(() => groupByDay(rows), [rows])
  const title = `รายการที่ผูกกับบัตร ${card.card_name}`
  // null: not in select mode. Leaving the page drops it with the component.
  const [ticked, setTicked] = useState<Set<string> | null>(null)
  const selecting = ticked !== null && rows.length > 0
  const picked = selecting ? pickedRows(ticked, rows) : []
  const k = picked.length
  const confirmDelete = () => {
    const ids = picked.map((t) => t.id)
    openSheet({
      kind: 'confirm',
      title: `ลบ ${ids.length} รายการ?`,
      body: `รวม ${baht(net(picked))} · รายการจะหายจากประวัติและสรุปรายเดือน กู้คืนไม่ได้`,
      yes: 'ลบเลย',
      onYes: () => {
        setTicked(null)
        void deleteTransactions(ids)
      },
    })
  }
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="absolute inset-0 z-20 flex flex-col bg-page pt-[env(safe-area-inset-top)]">
      <header className="flex shrink-0 items-center gap-1 border-b border-slate-200 bg-white py-2 pr-3 pl-2">
        <button aria-label="กลับ" onClick={() => closeSheet()} className="grid size-11 shrink-0 place-items-center rounded-xl">
          <ChevronLeft size={22} />
        </button>
        <div className="flex min-w-0 flex-col">
          <h1 className="text-[17px] font-bold break-words">{title}</h1>
          <span className="text-xs text-muted">
            {rows.length} รายการ · รวม {baht(net(rows))}
          </span>
        </div>
      </header>
      <div aria-live="polite" className="mx-4 mt-3 rounded-xl bg-sky-50 px-3 py-2 text-[13px] leading-relaxed text-sky-900">
        {!selecting
          ? 'ถ้าลบบัตร รายการเหล่านี้ยังอยู่ในประวัติและสรุปรายเดือน · แตะรายการเพื่อแก้ไขหรือลบก่อนได้'
          : k === 0
            ? 'ติ๊กรายการที่ต้องการลบ เลือกได้หลายรายการ'
            : `เลือกแล้ว ${k} รายการ · รวม ${baht(net(picked))}`}
      </div>
      {rows.length > 0 && (
        <div className="mx-4 mt-2 flex min-h-9 items-center justify-between gap-2">
          <span className="text-[13px] font-semibold text-slate-700">{selecting && `เลือกแล้ว (${k}) รายการ`}</span>
          <button onClick={() => setTicked(selecting ? null : new Set())} className="h-9 shrink-0 rounded-[10px] px-3 text-[13px] font-semibold text-indigo-700">
            {selecting ? 'ยกเลิก' : 'ลบหลายรายการ'}
          </button>
        </div>
      )}
      <div className="mt-2 min-h-0 flex-1 overflow-y-auto pb-4">
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-1 px-4 py-12 text-center">
            <span className="text-[15px] font-semibold">ไม่มีรายการที่ผูกกับบัตรนี้แล้ว</span>
            <span className="text-[13px] text-muted">ลบบัตรได้เลย ไม่มีรายการไหนได้รับผลกระทบ</span>
          </div>
        ) : (
          days.map((g) => (
            <section key={g.key} aria-label={dayTitle(g.date)}>
              <div className="flex items-baseline justify-between gap-2 bg-slate-100 px-4 py-1.5 text-xs font-semibold text-slate-700">
                <h2>{dayTitle(g.date)}</h2>
                <span className="shrink-0">รวม {baht(net(g.rows))}</span>
              </div>
              <ul className="flex flex-col bg-white px-4">
                {g.rows.map((t) => (
                  <li key={t.id}>
                    <button
                      {...(selecting && { role: 'checkbox', 'aria-checked': ticked.has(t.id) })}
                      onClick={() => (selecting ? setTicked(toggleId(ticked, t.id)) : openSheet({ kind: 'tx', tx: t, date: new Date(t.tx_date) }))}
                      className="flex w-full items-center gap-3 border-b border-slate-100 py-2.5 text-left"
                    >
                      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
                        <span className="max-w-full text-[15px] font-semibold break-words">{t.item_title}</span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <CategoryBadge of={t} />
                          <span className="text-[11px] text-muted">{timeOf(new Date(t.tx_date))}</span>
                        </div>
                      </div>
                      <span className={`shrink-0 text-[15px] font-bold ${reduces(t) ? 'text-emerald-700' : ''}`}>
                        {reduces(t) ? '+' : kindSign(txKind(t))}
                        {baht(t.amount)}
                      </span>
                      {selecting ? (
                        <span
                          aria-hidden="true"
                          className={`grid size-[22px] shrink-0 place-items-center rounded-md border-2 ${ticked.has(t.id) ? 'border-rose-600 bg-rose-600 text-white' : 'border-slate-300 bg-white'}`}
                        >
                          {ticked.has(t.id) && <Check size={14} strokeWidth={3} />}
                        </span>
                      ) : (
                        <ChevronRight size={16} className="shrink-0 text-slate-400" />
                      )}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
      <div className="grid shrink-0 grid-cols-2 gap-2.5 border-t border-slate-200 bg-white px-4 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
        {selecting ? (
          <>
            <button className="h-11 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700" onClick={() => setTicked(toggleAll(ticked, rows))}>
              {allPicked(ticked, rows) ? 'ไม่เลือกเลย' : 'เลือกทั้งหมด'}
            </button>
            <button
              disabled={k === 0}
              className="h-11 rounded-xl bg-rose-600 text-sm font-semibold text-white disabled:bg-slate-200 disabled:text-slate-500"
              onClick={confirmDelete}
            >
              {k === 0 ? 'ลบรายการ' : `ลบ ${k} รายการ`}
            </button>
          </>
        ) : (
          <>
            <button className="h-11 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700" onClick={() => closeSheet(2)}>
              ไม่ลบบัตร
            </button>
            <button className="h-11 rounded-xl bg-rose-600 text-sm font-semibold text-white" onClick={() => closeSheet()}>
              ลบบัตรนี้
            </button>
          </>
        )}
      </div>
    </div>
  )
}
