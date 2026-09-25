import { useState, type Dispatch, type FormEvent } from 'react'
import { CategoryChip } from '../components/CategoryChip'
import { AlertIcon, BackIcon } from '../components/Icons'
import { newCategory, saveSlip } from '../lib/actions'
import { otherCategoryId } from '../lib/categories'
import { formatAmount, toLocalInput } from '../lib/format'
import type { Nav } from '../lib/nav'
import { bestCategory } from '../lib/parse'
import type { Action } from '../lib/store'
import type { AppState, BotMessage, Kind, Transaction } from '../lib/types'

type SlipMessage = Extract<BotMessage, { type: 'slip' }>

interface Props {
  target: { type: 'tx'; tx: Transaction } | { type: 'slip'; message: SlipMessage }
  state: AppState
  dispatch: Dispatch<Action>
  nav: Nav
  onViewImage: (src: string) => void
  onDeleted: (tx: Transaction) => void
}

export function EditScreen({ target, state, dispatch, nav, onViewImage, onDeleted }: Props) {
  const tx = target.type === 'tx' ? target.tx : undefined
  const message = target.type === 'slip' ? target.message : undefined
  const draft = message?.draft

  const [amount, setAmount] = useState(() => {
    const a = tx?.amount ?? draft?.amount
    return a === undefined ? '' : formatAmount(a)
  })
  const [kind, setKind] = useState<Kind>(tx?.kind ?? draft?.kind ?? 'expense')
  const [when, setWhen] = useState(() => toLocalInput(tx?.date ?? draft?.date ?? message?.at ?? new Date().toISOString()))
  const [payee, setPayee] = useState(tx?.payee ?? draft?.payee ?? '')
  const [note, setNote] = useState(tx ? tx.note : draft?.memo ?? '')
  const [categoryId, setCategoryId] = useState(
    tx?.categoryId ?? message?.selectedCategoryId ?? draft?.suggestedCategoryIds[0] ?? otherCategoryId(kind),
  )
  const [newCatName, setNewCatName] = useState<string | null>(null)
  const [error, setError] = useState('')

  const isSlip = target.type === 'slip' || tx?.source === 'slip'
  const slipImage = tx?.slipImage ?? draft?.image
  const slipName = tx?.slipName ?? draft?.fileName
  const suggested = draft?.suggestedCategoryIds[0]
  const failed = message?.status === 'failed'

  const missing = draft && !failed
    ? [
        draft.amount === undefined && 'จำนวนเงิน',
        !draft.date && 'วันเวลา',
        !draft.payee && (draft.kind === 'income' ? 'ชื่อผู้โอน' : 'ชื่อผู้รับ'),
        !draft.bank && 'ธนาคาร',
        !draft.memo && 'บันทึกช่วยจำ',
      ].filter((x): x is string => !!x)
    : []
  const readCount = 6 - missing.length

  function changeKind(next: Kind) {
    setKind(next)
    const current = state.categories.find((c) => c.id === categoryId)
    if (current?.kind !== next) setCategoryId(bestCategory(`${note} ${payee}`, next, state.categories).id)
  }

  function addCategory() {
    const name = newCatName?.trim()
    if (!name) return
    const existing = state.categories.find((c) => c.kind === kind && c.name === name)
    if (existing) {
      setCategoryId(existing.id)
    } else {
      const cat = newCategory(name, kind, state.categories)
      dispatch({ type: 'add-category', category: cat })
      setCategoryId(cat.id)
    }
    setNewCatName(null)
  }

  function handleSave(e: FormEvent) {
    e.preventDefault()
    const value = parseFloat(amount.replace(/[,\s฿]/g, ''))
    if (!(value > 0)) {
      setError('ใส่จำนวนเงินก่อนนะ')
      return
    }
    const date = new Date(when)
    const fields = {
      amount: Math.round(value * 100) / 100,
      kind,
      date: Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString(),
      note: note.trim() || payee.trim() || (kind === 'income' ? 'รับเงิน' : 'โอนเงิน'),
      payee: payee.trim() || undefined,
      categoryId,
    }
    if (tx) {
      dispatch({ type: 'update-transaction', id: tx.id, patch: fields })
    } else if (message && draft) {
      saveSlip(dispatch, message.id, fields, draft)
    }
    nav.back()
  }

  function handleDelete() {
    if (!tx) return
    dispatch({ type: 'delete-transaction', id: tx.id })
    onDeleted(tx)
    nav.back()
  }

  const categories = state.categories.filter((c) => c.kind === kind)

  return (
    <form className="screen screen--white" onSubmit={handleSave}>
      <header className="page-header">
        <div className="page-header__row">
          <button type="button" className="icon-btn icon-btn--ghost" aria-label="กลับ" onClick={nav.back}>
            <BackIcon size={22} />
          </button>
          <h1 className="page-title">{message ? 'ตรวจข้อมูลจากสลิป' : 'แก้ไขรายการ'}</h1>
        </div>
      </header>

      <div className="scroll">
        <div className="page-body">
          {isSlip && slipName && (
            <div className="slip-summary">
              {slipImage ? (
                <img className="slip-summary__thumb" src={slipImage} alt="" />
              ) : (
                <div className="slip-summary__thumb" />
              )}
              <div className="slip-summary__text">
                <span style={{ fontSize: 14, fontWeight: 600, overflowWrap: 'anywhere' }}>{slipName}</span>
                <span style={{ fontSize: 13, color: 'var(--muted)' }}>
                  {message
                    ? failed
                      ? 'AI อ่านสลิปนี้ไม่ได้'
                      : `AI อ่านได้ ${readCount} จาก 6 ช่อง`
                    : tx?.bank
                      ? `ธนาคาร ${tx.bank}`
                      : 'บันทึกจากสลิป'}
                </span>
                {slipImage && (
                  <button type="button" className="link-btn" onClick={() => onViewImage(slipImage)}>
                    ดูรูปเต็ม
                  </button>
                )}
              </div>
            </div>
          )}

          {message && (failed || missing.length > 0) && (
            <div className="warning" role="note">
              <AlertIcon size={18} />
              <span>
                {failed
                  ? 'อ่านสลิปไม่ได้ กรอกข้อมูลเองได้เลย'
                  : `อ่าน${missing.join(', ')}ในสลิปไม่ชัด ${draft?.amount === undefined ? 'ช่วยกรอกจำนวนเงินก่อนบันทึก' : 'กรอกเพิ่มได้ถ้าต้องการ'}`}
              </span>
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="field">
              <label htmlFor="amt">จำนวนเงิน (บาท)</label>
              <input
                id="amt"
                className={`input input--amount ${error ? 'input--error' : message && draft?.amount === undefined && !amount ? 'input--warn' : ''}`}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                placeholder="0.00"
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value)
                  setError('')
                }}
                aria-invalid={!!error}
                aria-describedby={error ? 'amt-err' : undefined}
              />
              {error && (
                <span id="amt-err" style={{ fontSize: 13, color: 'var(--danger)' }}>
                  {error}
                </span>
              )}
            </div>
            <div className="two-col" style={{ gap: 10, gridTemplateColumns: 'minmax(0, 2fr) minmax(0, 3fr)' }}>
              <div className="field">
                <label htmlFor="type">ประเภท</label>
                <select id="type" className="input" value={kind} onChange={(e) => changeKind(e.target.value as Kind)}>
                  <option value="expense">รายจ่าย</option>
                  <option value="income">รายรับ</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="when">วันเวลา</label>
                <input
                  id="when"
                  className={`input ${message && !draft?.date && !failed ? 'input--warn' : ''}`}
                  type="datetime-local"
                  value={when}
                  onChange={(e) => setWhen(e.target.value)}
                  style={{ padding: '0 10px' }}
                />
              </div>
            </div>
            {isSlip && (
              <div className="field">
                <label htmlFor="to">{kind === 'income' ? 'รับจาก' : 'โอนให้'}</label>
                <input
                  id="to"
                  className={`input ${message && !draft?.payee && !payee && !failed ? 'input--warn' : ''}`}
                  type="text"
                  value={payee}
                  onChange={(e) => setPayee(e.target.value)}
                />
              </div>
            )}
            <div className="field">
              <label htmlFor="memo">{isSlip ? 'บันทึกช่วยจำ' : 'รายการ'}</label>
              <input
                id="memo"
                className={`input ${message && !draft?.memo && !note && !failed ? 'input--warn' : ''}`}
                type="text"
                placeholder={isSlip ? 'เช่น ซื้อรองเท้า' : 'เช่น ข้าวมันไก่'}
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <span className="field__label" id="cat-label">
              หมวดหมู่
            </span>
            <div className="chips" role="group" aria-labelledby="cat-label" style={{ gap: 8 }}>
              {categories.map((c) => (
                <CategoryChip
                  key={c.id}
                  large
                  category={c}
                  selected={c.id === categoryId}
                  onClick={() => setCategoryId(c.id)}
                  suffix={message && c.id === suggested && !failed ? ' · AI แนะนำ' : undefined}
                />
              ))}
              {newCatName === null ? (
                <button type="button" className="chip chip--lg chip--new" onClick={() => setNewCatName('')}>
                  + หมวดใหม่
                </button>
              ) : (
                <div style={{ display: 'flex', gap: 8, width: '100%' }}>
                  <label htmlFor="newcat" className="sr-only">
                    ชื่อหมวดใหม่
                  </label>
                  <input
                    id="newcat"
                    className="input"
                    autoFocus
                    placeholder="ชื่อหมวดใหม่"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault()
                        addCategory()
                      } else if (e.key === 'Escape') setNewCatName(null)
                    }}
                  />
                  <button type="button" className="btn-secondary" onClick={addCategory} disabled={!newCatName.trim()}>
                    เพิ่ม
                  </button>
                </div>
              )}
            </div>
          </div>

          {tx && (
            <button type="button" className="btn-secondary btn-danger" onClick={handleDelete}>
              ลบรายการนี้
            </button>
          )}
        </div>
      </div>

      <div className="footer-bar">
        <button type="button" className="btn-secondary btn-lg" style={{ padding: '0 18px' }} onClick={nav.back}>
          ยกเลิก
        </button>
        <button type="submit" className="btn-primary btn-lg">
          บันทึกรายการ
        </button>
      </div>
    </form>
  )
}
