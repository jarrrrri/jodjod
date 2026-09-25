import { useState, type Dispatch, type FormEvent } from 'react'
import { BackIcon, CategoryIcon, PencilIcon } from '../components/Icons'
import { newCategory, splitKeywords } from '../lib/actions'
import { PALETTE, PICKABLE_COLORS, iconForName } from '../lib/categories'
import type { Nav } from '../lib/nav'
import type { Action } from '../lib/store'
import type { AppState, Category, ColorKey, Kind } from '../lib/types'

interface Props {
  state: AppState
  dispatch: Dispatch<Action>
  nav: Nav
  initialKind?: Kind
  /** Set when the user came here to pick a new category for something. */
  onCreated?: (category: Category) => void
}

export function CategoriesScreen({ state, dispatch, nav, initialKind, onCreated }: Props) {
  const [kind, setKind] = useState<Kind>(initialKind ?? 'expense')
  const [editing, setEditing] = useState<Category | null>(null)
  const [name, setName] = useState('')
  const [keywords, setKeywords] = useState('')
  const [color, setColor] = useState<ColorKey>('orange')
  const [error, setError] = useState('')

  const list = state.categories.filter((c) => c.kind === kind)

  function startEdit(c: Category) {
    setEditing(c)
    setName(c.name)
    setKeywords(c.keywords.join(', '))
    setColor(c.color)
    setError('')
    document.getElementById('cname')?.focus()
  }

  function resetForm() {
    setEditing(null)
    setName('')
    setKeywords('')
    setError('')
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      setError('ตั้งชื่อหมวดก่อนนะ')
      return
    }
    const clash = state.categories.find((c) => c.kind === kind && c.name === trimmed && c.id !== editing?.id)
    if (clash) {
      setError(`มีหมวด "${trimmed}" อยู่แล้ว`)
      return
    }
    const kw = splitKeywords(keywords)
    if (editing) {
      dispatch({
        type: 'update-category',
        id: editing.id,
        patch: { name: trimmed, keywords: kw, color, icon: editing.isDefault ? editing.icon : iconForName(trimmed) },
      })
      resetForm()
      return
    }
    const cat = newCategory(trimmed, kind, state.categories, kw, color)
    dispatch({ type: 'add-category', category: cat })
    resetForm()
    onCreated?.(cat)
  }

  function handleDelete() {
    if (!editing || editing.isDefault) return
    dispatch({ type: 'delete-category', id: editing.id })
    resetForm()
  }

  return (
    <div className="screen">
      <header className="page-header">
        <div className="page-header__row">
          <button className="icon-btn icon-btn--ghost" aria-label="กลับ" onClick={nav.back}>
            <BackIcon size={22} />
          </button>
          <h1 className="page-title">หมวดหมู่</h1>
        </div>
        <div className="segmented" role="group" aria-label="ประเภทหมวด">
          {(['expense', 'income'] as const).map((k) => (
            <button
              key={k}
              aria-pressed={kind === k}
              onClick={() => {
                setKind(k)
                resetForm()
              }}
            >
              {k === 'expense' ? 'รายจ่าย' : 'รายรับ'}
            </button>
          ))}
        </div>
      </header>

      <div className="scroll">
        <div className="page-body">
          <div className="card">
            {list.map((c) => {
              const p = PALETTE[c.color]
              return (
                <div key={c.id} className="cat-row">
                  <div className="cat-row__icon" style={{ background: p.bg }}>
                    <CategoryIcon icon={c.icon} color={p.fg} />
                  </div>
                  <div className="cat-row__text">
                    <span className="cat-row__name">{c.name}</span>
                    <span className="cat-row__kw">{c.keywords.length ? c.keywords.join(', ') : 'ยังไม่มีคำจับหมวด'}</span>
                  </div>
                  {c.isDefault && <span className="caption" style={{ whiteSpace: 'nowrap' }}>ค่าเริ่มต้น</span>}
                  <button className="icon-btn icon-btn--ghost" aria-label={`แก้ไขหมวด${c.name}`} onClick={() => startEdit(c)}>
                    <PencilIcon size={18} color="#5F5B52" />
                  </button>
                </div>
              )
            })}
          </div>

          <form className="card card--padded" onSubmit={handleSubmit}>
            <h2 className="lg">{editing ? `แก้ไขหมวด "${editing.name}"` : `เพิ่มหมวด${kind === 'income' ? 'รายรับ' : 'รายจ่าย'}ใหม่`}</h2>
            <div className="field">
              <label htmlFor="cname">ชื่อหมวด</label>
              <input
                id="cname"
                className={`input ${error ? 'input--error' : ''}`}
                type="text"
                placeholder="เช่น สัตว์เลี้ยง"
                value={name}
                onChange={(e) => {
                  setName(e.target.value)
                  setError('')
                }}
                aria-invalid={!!error}
                aria-describedby={error ? 'cname-err' : undefined}
              />
              {error && (
                <span id="cname-err" style={{ fontSize: 13, color: 'var(--danger)' }}>
                  {error}
                </span>
              )}
            </div>
            <div className="field">
              <label htmlFor="ckw">คำที่ให้ AI จับเข้าหมวดนี้ (ไม่บังคับ)</label>
              <input
                id="ckw"
                className="input"
                type="text"
                placeholder="เช่น อาหารแมว, ทราย, หาหมอ"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
              />
            </div>
            <div className="swatches" role="group" aria-label="สี">
              <span className="field__label" style={{ flexGrow: 1 }}>
                สี
              </span>
              {PICKABLE_COLORS.map((k) => (
                <button
                  key={k}
                  type="button"
                  className="swatch"
                  aria-label={PALETTE[k].label}
                  aria-pressed={color === k}
                  style={{ background: PALETTE[k].bg }}
                  onClick={() => setColor(k)}
                />
              ))}
            </div>
            <button type="submit" className="btn-primary btn-lg">
              {editing ? 'บันทึกหมวด' : 'เพิ่มหมวด'}
            </button>
            {editing && (
              <div className="btn-row">
                <button type="button" className="btn-secondary" style={{ flexGrow: 1 }} onClick={resetForm}>
                  ยกเลิกแก้ไข
                </button>
                {!editing.isDefault && (
                  <button type="button" className="btn-secondary btn-danger" style={{ flexGrow: 1 }} onClick={handleDelete}>
                    ลบหมวดนี้
                  </button>
                )}
              </div>
            )}
          </form>
          <p className="hint">หรือพิมพ์ในแชทก็ได้ เช่น "เพิ่มหมวด สัตว์เลี้ยง"</p>
          {editing && !editing.isDefault && (
            <p className="hint">ลบหมวดแล้ว รายการในหมวดนี้จะย้ายไป "อื่นๆ"</p>
          )}
        </div>
      </div>
    </div>
  )
}
