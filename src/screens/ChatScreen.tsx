import { useEffect, useRef, useState, type Dispatch, type FormEvent, type ReactNode } from 'react'
import {
  CameraIcon,
  ChartIcon,
  CheckIcon,
  GridPlusIcon,
  ImageIcon,
  ScanIcon,
  SendIcon,
  WalletLogo,
} from '../components/Icons'
import { CategoryChip, CategoryPill } from '../components/CategoryChip'
import { botText, newCategory, saveSlip } from '../lib/actions'
import { findCategory, otherCategoryId } from '../lib/categories'
import { dayKey, formatBaht, formatDayDivider, formatSigned, formatSlipDate, monthKey, uid } from '../lib/format'
import type { Nav } from '../lib/nav'
import { parseMessage, rankCategories } from '../lib/parse'
import { makeThumbnail, parseSlipText, readSlipText } from '../lib/slip'
import type { Action } from '../lib/store'
import type { AppState, BotMessage, Message, SlipDraft, Transaction } from '../lib/types'

interface Props {
  state: AppState
  dispatch: Dispatch<Action>
  nav: Nav
  onViewImage: (src: string) => void
}

type SlipMessage = Extract<BotMessage, { type: 'slip' }>

const HELP_TEXT =
  'พิมพ์ชื่อรายการตามด้วยจำนวนเงิน เช่น "ข้าวมันไก่ 50" ถ้ามีหลายอย่างพิมพ์รวมได้ "แท็กซี่ 120 กับลาเต้ 75" รายรับให้ขึ้นต้นแบบ "ได้เงินคืน 200" หรือ "เงินเดือน 35000"\n\nคำสั่งอื่น: "สรุป" ดูยอดเดือนนี้ · "เพิ่มหมวด สัตว์เลี้ยง" สร้างหมวดใหม่ · ส่งรูปสลิปมาให้อ่านก็ได้'

export function ChatScreen({ state, dispatch, nav, onViewImage }: Props) {
  const [text, setText] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const galleryRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  const now = new Date()
  const today = dayKey(now)
  const todayTx = state.transactions.filter((t) => dayKey(new Date(t.date)) === today)
  const spentToday = todayTx.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0)
  const earnedToday = todayTx.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0)

  const last = state.messages[state.messages.length - 1]
  const lastSlipStatus = last?.role === 'bot' && last.type === 'slip' ? last.status : ''
  useEffect(() => {
    const el = scrollRef.current
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [state.messages.length, lastSlipStatus])

  function handleSend(e: FormEvent) {
    e.preventDefault()
    const input = text.trim()
    if (!input) return
    setText('')
    const at = new Date().toISOString()
    const userMsg: Message = { id: uid(), role: 'user', at, type: 'text', text: input }
    dispatch({ type: 'add-messages', messages: [userMsg, reply(input, at)] })
  }

  function reply(input: string, at: string): BotMessage {
    const cmd = parseMessage(input, state.categories)
    switch (cmd.type) {
      case 'items': {
        const txs: Transaction[] = cmd.items.map((item) => ({
          id: uid(),
          kind: item.kind,
          amount: item.amount,
          note: item.note || findCategory(state.categories, item.categoryId).name,
          categoryId: item.categoryId,
          date: at,
          source: 'chat',
        }))
        dispatch({ type: 'add-transactions', transactions: txs })
        return { id: uid(), role: 'bot', at, type: 'saved', txIds: txs.map((t) => t.id) }
      }
      case 'add-category': {
        const exists = state.categories.find((c) => c.kind === cmd.kind && c.name === cmd.name)
        if (exists) return botText(`มีหมวด "${cmd.name}" อยู่แล้ว`, 'categories')
        dispatch({ type: 'add-category', category: newCategory(cmd.name, cmd.kind, state.categories) })
        return botText(
          `เพิ่มหมวด${cmd.kind === 'income' ? 'รายรับ' : ''} "${cmd.name}" แล้ว ต่อไปพิมพ์ "${cmd.name} 100" ก็จะเข้าหมวดนี้ หรือเพิ่มคำที่ให้จับเข้าหมวดได้ในหน้าหมวดหมู่`,
          'categories',
        )
      }
      case 'summary': {
        const month = monthKey(new Date())
        const txs = state.transactions.filter((t) => monthKey(new Date(t.date)) === month)
        const income = txs.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0)
        const expense = txs.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0)
        return botText(
          `เดือนนี้รับ ${formatBaht(income)} จ่าย ${formatBaht(expense)}\nคงเหลือ ${formatBaht(income - expense)} จาก ${txs.length} รายการ`,
          'summary',
        )
      }
      case 'help':
        return botText(HELP_TEXT)
      case 'unknown':
        return botText('ไม่เจอจำนวนเงินในข้อความ ลองพิมพ์แบบ "ค่ารถ 40" หรือ "ได้เงินคืน 200" นะ')
    }
  }

  async function handleFile(file: File | undefined) {
    if (!file) return
    const at = new Date().toISOString()
    const fileName = file.name || `slip_${at.slice(11, 16).replace(':', '')}.jpg`
    const image = await makeThumbnail(file)
    const botId = uid()
    dispatch({
      type: 'add-messages',
      messages: [
        { id: uid(), role: 'user', at, type: 'image', fileName, image },
        { id: botId, role: 'bot', at, type: 'slip', status: 'reading', progress: 0 },
      ],
    })

    let lastProgress = 0
    try {
      const raw = await readSlipText(file, (p) => {
        if (p - lastProgress < 0.05) return
        lastProgress = p
        dispatch({ type: 'update-message', id: botId, patch: { progress: p } })
      })
      const fields = parseSlipText(raw)
      const kind = fields.isIncoming ? 'income' : 'expense'
      const draft: SlipDraft = {
        fileName,
        image,
        amount: fields.amount,
        date: fields.date,
        payee: fields.payee,
        bank: fields.bank,
        memo: fields.memo,
        kind,
        suggestedCategoryIds: suggestFor(fields.payee, fields.memo, kind),
      }
      dispatch({
        type: 'update-message',
        id: botId,
        patch: { status: 'ready', draft, selectedCategoryId: draft.suggestedCategoryIds[0] },
      })
    } catch (err) {
      console.error('slip OCR failed', err)
      const draft: SlipDraft = { fileName, image, kind: 'expense', suggestedCategoryIds: suggestFor(undefined, undefined, 'expense') }
      dispatch({ type: 'update-message', id: botId, patch: { status: 'failed', draft, selectedCategoryId: draft.suggestedCategoryIds[0] } })
    }
  }

  /**
   * Same payee as a past slip → reuse that category; then keyword matches;
   * with no clue at all, the categories slips most often end up in.
   */
  function suggestFor(payee: string | undefined, memo: string | undefined, kind: SlipDraft['kind']) {
    const scored = rankCategories(`${payee ?? ''} ${memo ?? ''}`, kind, state.categories)
    const slipUse = new Map<string, number>()
    for (const t of state.transactions) if (t.source === 'slip') slipUse.set(t.categoryId, (slipUse.get(t.categoryId) ?? 0) + 1)
    const fallbackBoost = (id: string) => (slipUse.get(id) ?? 0) * 10 + (id === 'shopping' ? 2 : id === 'bills' ? 1 : 0)
    const ranked = [...scored]
      .sort((a, b) => b.score - a.score || fallbackBoost(b.id) - fallbackBoost(a.id))
      .map((c) => c.id)
    const previous = payee
      ? [...state.transactions].reverse().find((t) => t.payee === payee && t.kind === kind)?.categoryId
      : undefined
    const ids = previous ? [previous, ...ranked.filter((id) => id !== previous)] : ranked
    // Put "other" last so a real category is the first guess.
    const other = otherCategoryId(kind)
    return [...ids.filter((id) => id !== other), other]
  }

  function prefill(value: string) {
    setText(value)
    inputRef.current?.focus()
  }

  const items: ReactNode[] = []
  let lastDay = ''
  for (const m of state.messages) {
    const d = new Date(m.at)
    if (dayKey(d) !== lastDay) {
      lastDay = dayKey(d)
      items.push(
        <div key={`day-${lastDay}`} className="day-pill">
          {formatDayDivider(d, now)}
        </div>,
      )
    }
    items.push(
      <MessageView key={m.id} message={m} state={state} dispatch={dispatch} nav={nav} onViewImage={onViewImage} />,
    )
  }

  return (
    <div className="screen">
      <header className="chat-header">
        <div className="brand-row">
          <div className="brand-logo">
            <WalletLogo size={22} color="#fff" />
          </div>
          <div className="brand-text">
            <div className="brand-name">จดจด</div>
            <div className="brand-sub">พิมพ์หรือส่งสลิปมาได้เลย</div>
          </div>
          <button className="icon-btn" aria-label="สรุปเดือนนี้" onClick={() => nav.go({ name: 'summary' })}>
            <ChartIcon />
          </button>
          <button className="icon-btn" aria-label="หมวดหมู่" onClick={() => nav.go({ name: 'categories' })}>
            <GridPlusIcon />
          </button>
        </div>
        <div className="two-col">
          <div className="stat">
            <span className="stat__label">จ่ายวันนี้</span>
            <span className="stat__value">{formatBaht(spentToday)}</span>
          </div>
          <div className="stat stat--income">
            <span className="stat__label">รับวันนี้</span>
            <span className="stat__value">+{formatBaht(earnedToday)}</span>
          </div>
        </div>
      </header>

      <main className="scroll" ref={scrollRef}>
        <div className="chat" aria-live="polite">
          {items}
        </div>
      </main>

      <div className="quick-row">
        <button className="quick-chip" onClick={() => nav.go({ name: 'summary' })}>
          สรุปเดือนนี้
        </button>
        <button className="quick-chip" onClick={() => nav.go({ name: 'categories' })}>
          + เพิ่มหมวดหมู่
        </button>
        <button className="quick-chip" onClick={() => prefill('ได้เงินเดือน ')}>
          ได้เงินเดือน
        </button>
        <button className="quick-chip" onClick={() => prefill('ได้เงินคืน ')}>
          ได้เงินคืน
        </button>
      </div>

      <form className="composer" onSubmit={handleSend}>
        <button type="button" className="composer__tool" aria-label="แนบรูปสลิป" onClick={() => galleryRef.current?.click()}>
          <ImageIcon size={22} />
        </button>
        <button type="button" className="composer__tool" aria-label="ถ่ายรูปสลิป" onClick={() => cameraRef.current?.click()}>
          <CameraIcon size={22} />
        </button>
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            void handleFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => {
            void handleFile(e.target.files?.[0])
            e.target.value = ''
          }}
        />
        <label htmlFor="entry" className="sr-only">
          พิมพ์รายการ
        </label>
        <input
          ref={inputRef}
          id="entry"
          className="composer__input"
          type="text"
          autoComplete="off"
          enterKeyHint="send"
          placeholder="เช่น ค่ารถ 40 หรือ ได้เงินคืน 200"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="composer__send" aria-label="ส่ง">
          <SendIcon color="#fff" />
        </button>
      </form>
    </div>
  )
}

function MessageView({ message: m, state, dispatch, nav, onViewImage }: { message: Message } & Props) {
  if (m.role === 'user') {
    if (m.type === 'text') return <div className="bubble-user">{m.text}</div>
    return (
      <button
        className="bubble-slip"
        aria-label={`ดูรูป ${m.fileName}`}
        onClick={() => m.image && onViewImage(m.image)}
        disabled={!m.image}
      >
        {m.image ? <img src={m.image} alt="" /> : <SlipPlaceholder />}
        <span className="bubble-slip__name">{m.fileName}</span>
      </button>
    )
  }

  switch (m.type) {
    case 'text':
      return (
        <div className="bot-card">
          <div className="bot-card__text" style={{ whiteSpace: 'pre-line' }}>
            {m.text}
          </div>
          {m.action && (
            <div className="btn-row">
              <button className="btn-sm" onClick={() => nav.go({ name: m.action === 'summary' ? 'summary' : 'categories' })}>
                {m.action === 'summary' ? 'ดูสรุปเดือนนี้' : 'ไปหน้าหมวดหมู่'}
              </button>
            </div>
          )}
        </div>
      )
    case 'saved':
      return <SavedCard txIds={m.txIds} state={state} dispatch={dispatch} nav={nav} />
    case 'slip':
      return <SlipCard message={m} state={state} dispatch={dispatch} nav={nav} />
  }
}

function SlipPlaceholder() {
  return (
    <div className="slip-placeholder">
      <ScanIcon size={28} color="#5F5B52" />
      {[100, 80, 90, 60].map((w) => (
        <div key={w} className="slip-placeholder__line" style={{ width: `${w}%` }} />
      ))}
    </div>
  )
}

function SavedCard({
  txIds,
  state,
  dispatch,
  nav,
  title,
}: {
  txIds: string[]
  state: AppState
  dispatch: Dispatch<Action>
  nav: Nav
  title?: string
}) {
  const [picking, setPicking] = useState(false)
  const txs = txIds.map((id) => state.transactions.find((t) => t.id === id))
  const live = txs.filter((t): t is Transaction => !!t)
  const allGone = live.length === 0

  const head = allGone
    ? 'ลบรายการแล้ว'
    : title ?? (txIds.length > 1 ? `แยกเป็น ${txIds.length} รายการ` : live[0].kind === 'income' ? 'บันทึกรายรับแล้ว' : 'บันทึกรายจ่ายแล้ว')

  const custom = [...new Set(live.map((t) => findCategory(state.categories, t.categoryId)).filter((c) => !c.isDefault).map((c) => c.name))]
  const unsure = live.some((t) => t.categoryId === otherCategoryId(t.kind))

  function recategorize(tx: Transaction, categoryId: string) {
    dispatch({ type: 'update-transaction', id: tx.id, patch: { categoryId } })
    // Remember the choice so the same words land here next time.
    if (tx.source === 'chat' && categoryId !== otherCategoryId(tx.kind)) {
      dispatch({ type: 'learn-keyword', categoryId, word: tx.note })
    }
  }

  return (
    <div className="bot-card">
      <div className={`bot-card__head ${allGone ? '' : 'bot-card__head--ok'}`}>
        {!allGone && <CheckIcon size={16} />}
        {head}
      </div>
      {txs.map((tx, i) => {
        const id = txIds[i]
        if (!tx) return null
        const cat = findCategory(state.categories, tx.categoryId)
        return (
          <div key={id} style={{ display: 'contents' }}>
            {i > 0 && <div className="divider" />}
            <button className="tx-row" onClick={() => nav.go({ name: 'edit-tx', txId: tx.id })} aria-label={`แก้ไข ${tx.note}`}>
              <CategoryPill category={cat} />
              <span className="tx-row__note">{tx.note}</span>
              <span className={`tx-row__amount ${tx.kind === 'income' ? 'tx-row__amount--income' : ''}`}>
                {formatSigned(tx.amount, tx.kind)}
              </span>
            </button>
            {picking && (
              <div className="chips" role="group" aria-label={`เลือกหมวดของ ${tx.note}`}>
                {state.categories
                  .filter((c) => c.kind === tx.kind)
                  .map((c) => (
                    <CategoryChip key={c.id} category={c} selected={c.id === tx.categoryId} onClick={() => recategorize(tx, c.id)} />
                  ))}
                <button
                  className="chip chip--new"
                  onClick={() => nav.go({ name: 'categories', kind: tx.kind, assignTo: { type: 'tx', txId: tx.id } })}
                >
                  + หมวดใหม่
                </button>
              </div>
            )}
          </div>
        )
      })}
      {txIds.length > live.length && live.length > 0 && <div className="bot-card__note">ลบไป {txIds.length - live.length} รายการ</div>}
      {!allGone && !picking && custom.length > 0 && (
        <div className="bot-card__note">{custom.map((n) => `"${n}"`).join(', ')} เป็นหมวดที่คุณสร้างเอง</div>
      )}
      {!allGone && !picking && unsure && <div className="bot-card__note">ยังไม่แน่ใจหมวด เลยใส่ "อื่นๆ" ไว้ก่อน</div>}
      {!allGone && (
        <div className="btn-row">
          <button className="btn-sm" onClick={() => setPicking((p) => !p)} aria-expanded={picking}>
            {picking ? 'เสร็จแล้ว' : 'เปลี่ยนหมวด'}
          </button>
          {live.length === 1 ? (
            <button className="btn-sm" onClick={() => nav.go({ name: 'edit-tx', txId: live[0].id })}>
              แก้ไข
            </button>
          ) : (
            <span className="caption" style={{ alignSelf: 'center' }}>
              แตะรายการเพื่อแก้ไข
            </span>
          )}
        </div>
      )}
    </div>
  )
}

function SlipCard({ message: m, state, dispatch, nav }: { message: SlipMessage; state: AppState; dispatch: Dispatch<Action>; nav: Nav }) {
  if (m.status === 'saved' && m.txId) {
    return <SavedCard txIds={[m.txId]} state={state} dispatch={dispatch} nav={nav} title="บันทึกจากสลิปแล้ว" />
  }

  if (m.status === 'reading') {
    const pct = Math.round((m.progress ?? 0) * 100)
    return (
      <div className="bot-card" aria-busy="true">
        <div className="bot-card__head">
          <ScanIcon size={16} />
          กำลังอ่านสลิป…
        </div>
        <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress__bar" style={{ width: `${Math.max(pct, 4)}%` }} />
        </div>
        <div className="caption">ครั้งแรกจะช้าหน่อย ต้องโหลดตัวอ่านภาษาไทย</div>
      </div>
    )
  }

  if (m.status === 'cancelled') {
    return (
      <div className="bot-card">
        <div className="bot-card__head">ไม่บันทึกสลิปนี้</div>
      </div>
    )
  }

  const draft = m.draft
  if (!draft) return null
  const failed = m.status === 'failed'
  const selected = m.selectedCategoryId ?? draft.suggestedCategoryIds[0]
  const chips = [...new Set([...draft.suggestedCategoryIds.slice(0, 2), selected])]
    .map((id) => state.categories.find((c) => c.id === id))
    .filter((c) => !!c)

  function confirm() {
    if (!draft || draft.amount === undefined) return
    saveSlip(
      dispatch,
      m.id,
      {
        amount: draft.amount,
        kind: draft.kind,
        date: draft.date ?? m.at,
        note: draft.memo || draft.payee || 'โอนเงิน',
        payee: draft.payee,
        categoryId: selected,
      },
      draft,
    )
  }

  return (
    <div className="bot-card">
      <div className="bot-card__head">
        <ScanIcon size={16} />
        {failed ? 'อ่านสลิปไม่ได้ — กรอกเองได้นะ' : draft.amount === undefined ? 'อ่านจำนวนเงินไม่ออก — ช่วยกรอกหน่อย' : 'อ่านสลิปแล้ว — ช่วยยืนยันหมวดหน่อย'}
      </div>
      {!failed && (
        <dl className="detail-grid" style={{ margin: 0 }}>
          <dt>จำนวนเงิน</dt>
          <dd style={{ fontWeight: 600, fontSize: 15 }} className={draft.amount === undefined ? 'missing' : ''}>
            {draft.amount === undefined ? 'อ่านไม่ออก' : formatSigned(draft.amount, draft.kind)}
          </dd>
          <dt>{draft.kind === 'income' ? 'รับจาก' : 'โอนให้'}</dt>
          <dd className={draft.payee ? '' : 'missing'}>{draft.payee ?? 'อ่านไม่ออก'}</dd>
          <dt>วันที่</dt>
          <dd className={draft.date ? '' : 'missing'}>{draft.date ? formatSlipDate(draft.date) : 'อ่านไม่ออก'}</dd>
          <dt>ธนาคาร</dt>
          <dd className={draft.bank ? '' : 'missing'}>{draft.bank ?? 'อ่านไม่ออก'}</dd>
        </dl>
      )}
      {!failed && draft.amount !== undefined && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <span className="caption">AI คิดว่าเป็นหมวด…</span>
          <div className="chips">
            {chips.map((c) => (
              <CategoryChip
                key={c.id}
                category={c}
                selected={c.id === selected}
                onClick={() => dispatch({ type: 'update-message', id: m.id, patch: { selectedCategoryId: c.id } })}
              />
            ))}
            <button
              className="chip chip--new"
              onClick={() => nav.go({ name: 'categories', kind: draft.kind, assignTo: { type: 'slip', messageId: m.id } })}
            >
              + หมวดใหม่
            </button>
          </div>
        </div>
      )}
      <div className="btn-row" style={{ flexWrap: 'nowrap' }}>
        {!failed && draft.amount !== undefined && (
          <button className="btn-primary" onClick={confirm}>
            ยืนยันบันทึก
          </button>
        )}
        <button
          className={failed || draft.amount === undefined ? 'btn-primary' : 'btn-secondary'}
          onClick={() => nav.go({ name: 'review-slip', messageId: m.id })}
        >
          {failed || draft.amount === undefined ? 'กรอกข้อมูลเอง' : 'ดู/แก้ข้อมูล'}
        </button>
        <button
          className="btn-secondary"
          aria-label="ไม่บันทึกสลิปนี้"
          onClick={() => dispatch({ type: 'update-message', id: m.id, patch: { status: 'cancelled' } })}
        >
          ข้าม
        </button>
      </div>
    </div>
  )
}
