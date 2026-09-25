import { useState } from 'react'
import { BackIcon } from '../components/Icons'
import { PALETTE, findCategory } from '../lib/categories'
import { formatBaht, formatBahtShort, formatMonthKey, formatShortDate, formatSigned, monthKey } from '../lib/format'
import type { Nav } from '../lib/nav'
import type { AppState } from '../lib/types'

export function SummaryScreen({ state, nav }: { state: AppState; nav: Nav }) {
  const current = monthKey(new Date())
  const [month, setMonth] = useState(current)
  const [picking, setPicking] = useState(false)
  const [showAll, setShowAll] = useState(false)

  const months = [...new Set([current, ...state.transactions.map((t) => monthKey(new Date(t.date)))])].sort().reverse()
  const txs = state.transactions
    .filter((t) => monthKey(new Date(t.date)) === month)
    .sort((a, b) => b.date.localeCompare(a.date))
  const income = txs.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0)
  const expense = txs.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0)
  const balance = income - expense

  const byCategory = new Map<string, number>()
  for (const t of txs) if (t.kind === 'expense') byCategory.set(t.categoryId, (byCategory.get(t.categoryId) ?? 0) + t.amount)
  const spend = [...byCategory.entries()]
    .map(([id, total]) => ({ category: findCategory(state.categories, id), total }))
    .sort((a, b) => b.total - a.total)
  const max = spend[0]?.total ?? 0

  const recent = showAll ? txs : txs.slice(0, 5)

  return (
    <div className="screen">
      <header className="page-header">
        <div className="page-header__row">
          <button className="icon-btn icon-btn--ghost" aria-label="กลับไปแชท" onClick={nav.back}>
            <BackIcon size={22} />
          </button>
          <h1 className="page-title">{formatMonthKey(month)}</h1>
          <button className="btn-sm" style={{ minHeight: 40 }} onClick={() => setPicking((p) => !p)} aria-expanded={picking}>
            เปลี่ยนเดือน
          </button>
        </div>
        {picking && (
          <div className="month-picker" role="group" aria-label="เลือกเดือน">
            {months.map((m) => (
              <button
                key={m}
                className={`chip ${m === month ? 'chip--selected' : ''}`}
                style={m === month ? { borderColor: 'var(--brand)', background: 'var(--brand-soft)', color: 'var(--brand)' } : undefined}
                aria-pressed={m === month}
                onClick={() => {
                  setMonth(m)
                  setPicking(false)
                  setShowAll(false)
                }}
              >
                {formatMonthKey(m)}
              </button>
            ))}
          </div>
        )}
      </header>

      <div className="scroll">
        <div className="page-body" style={{ gap: 14 }}>
          <div className="balance">
            <span className="balance__label">{month === current ? 'คงเหลือเดือนนี้' : 'คงเหลือเดือนนั้น'}</span>
            <span className="balance__value">
              {balance < 0 ? '−' : ''}
              {formatBaht(Math.abs(balance))}
            </span>
            <div className="two-col" style={{ marginTop: 8 }}>
              <div className="balance__sub">
                <span>รายรับ</span>
                <span>+{formatBaht(income)}</span>
              </div>
              <div className="balance__sub">
                <span>รายจ่าย</span>
                <span>−{formatBaht(expense)}</span>
              </div>
            </div>
          </div>

          <section className="card card--padded" aria-labelledby="spend-title">
            <h2 id="spend-title">จ่ายไปกับอะไรบ้าง</h2>
            {spend.length === 0 && <div className="empty">ยังไม่มีรายจ่ายเดือนนี้</div>}
            {spend.map(({ category, total }) => (
              <div key={category.id} className="bar-item">
                <div className="bar-item__row">
                  <span>{category.name}</span>
                  <span>{formatBahtShort(total)}</span>
                </div>
                <div
                  className="bar-track"
                  role="meter"
                  aria-label={category.name}
                  aria-valuenow={Math.round((total / expense) * 100)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuetext={`${Math.round((total / expense) * 100)}% ของรายจ่าย`}
                >
                  <div className="bar-fill" style={{ width: `${Math.max((total / max) * 100, 2)}%`, background: PALETTE[category.color].bar }} />
                </div>
              </div>
            ))}
          </section>

          <section className="card list-card" aria-labelledby="recent-title">
            <div className="list-card__head">
              <h2 id="recent-title">{showAll ? `ทั้งหมด ${txs.length} รายการ` : 'ล่าสุด'}</h2>
              {txs.length > 5 && (
                <button className="link-btn" onClick={() => setShowAll((s) => !s)}>
                  {showAll ? 'ย่อ' : 'ดูทั้งหมด'}
                </button>
              )}
            </div>
            {txs.length === 0 && <div className="empty" style={{ borderTop: '1px solid var(--line-soft)' }}>ยังไม่มีรายการ</div>}
            {recent.map((t) => (
              <button key={t.id} className="list-row" onClick={() => nav.go({ name: 'edit-tx', txId: t.id })}>
                <span className="list-row__main">
                  <span>
                    {t.note}
                    {t.source === 'slip' ? ' · สลิป' : ''}
                  </span>
                  <span className="list-row__sub">
                    {formatShortDate(t.date)} · {findCategory(state.categories, t.categoryId).name}
                  </span>
                </span>
                <span className="list-row__amount" style={t.kind === 'income' ? { color: 'var(--brand)' } : undefined}>
                  {formatSigned(t.amount, t.kind)}
                </span>
              </button>
            ))}
          </section>
        </div>
      </div>
    </div>
  )
}
