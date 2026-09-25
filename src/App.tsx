import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { CloseIcon } from './components/Icons'
import type { Nav, Screen } from './lib/nav'
import { useAppStore } from './lib/store'
import type { Category, Transaction } from './lib/types'
import { CategoriesScreen } from './screens/CategoriesScreen'
import { ChatScreen } from './screens/ChatScreen'
import { EditScreen } from './screens/EditScreen'
import { SummaryScreen } from './screens/SummaryScreen'

interface Toast {
  text: string
  undo?: () => void
}

export default function App() {
  const [state, dispatch] = useAppStore()
  const [screen, setScreen] = useState<Screen>({ name: 'chat' })
  const [lightbox, setLightbox] = useState<string | null>(null)
  const [toast, setToast] = useState<Toast | null>(null)
  const toastTimer = useRef<number>(undefined)

  // Screens live in browser history so the phone's back gesture works.
  useEffect(() => {
    history.replaceState({ screen: { name: 'chat' } }, '')
    const onPop = (e: PopStateEvent) => {
      setLightbox(null)
      setScreen((e.state as { screen?: Screen } | null)?.screen ?? { name: 'chat' })
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const nav: Nav = useMemo(
    () => ({
      go: (next) => {
        history.pushState({ screen: next }, '')
        setScreen(next)
      },
      back: () => history.back(),
    }),
    [],
  )

  const showToast = useCallback((t: Toast) => {
    window.clearTimeout(toastTimer.current)
    setToast(t)
    toastTimer.current = window.setTimeout(() => setToast(null), 5000)
  }, [])

  function onDeleted(tx: Transaction) {
    showToast({
      text: 'ลบรายการแล้ว',
      undo: () => {
        dispatch({ type: 'add-transactions', transactions: [tx] })
        setToast(null)
      },
    })
  }

  function onCategoryCreated(category: Category) {
    if (screen.name !== 'categories' || !screen.assignTo) return
    const target = screen.assignTo
    if (target.type === 'slip') {
      dispatch({ type: 'update-message', id: target.messageId, patch: { selectedCategoryId: category.id } })
    } else {
      dispatch({ type: 'update-transaction', id: target.txId, patch: { categoryId: category.id } })
    }
    showToast({ text: `เพิ่มหมวด "${category.name}" แล้ว` })
    nav.back()
  }

  let content
  switch (screen.name) {
    case 'chat':
      content = <ChatScreen state={state} dispatch={dispatch} nav={nav} onViewImage={setLightbox} />
      break
    case 'summary':
      content = <SummaryScreen state={state} nav={nav} />
      break
    case 'categories':
      content = (
        <CategoriesScreen
          key={screen.kind ?? 'all'}
          state={state}
          dispatch={dispatch}
          nav={nav}
          initialKind={screen.kind}
          onCreated={screen.assignTo ? onCategoryCreated : undefined}
        />
      )
      break
    case 'edit-tx': {
      const tx = state.transactions.find((t) => t.id === screen.txId)
      content = tx ? (
        <EditScreen key={tx.id} target={{ type: 'tx', tx }} state={state} dispatch={dispatch} nav={nav} onViewImage={setLightbox} onDeleted={onDeleted} />
      ) : (
        <Missing nav={nav} />
      )
      break
    }
    case 'review-slip': {
      const message = state.messages.find((m) => m.id === screen.messageId)
      if (message?.role === 'bot' && message.type === 'slip' && message.status === 'saved' && message.txId) {
        // Already saved (e.g. via back/forward) — edit the stored transaction instead.
        const tx = state.transactions.find((t) => t.id === message.txId)
        content = tx ? (
          <EditScreen key={tx.id} target={{ type: 'tx', tx }} state={state} dispatch={dispatch} nav={nav} onViewImage={setLightbox} onDeleted={onDeleted} />
        ) : (
          <Missing nav={nav} />
        )
      } else if (message?.role === 'bot' && message.type === 'slip' && message.draft) {
        content = (
          <EditScreen
            key={message.id}
            target={{ type: 'slip', message }}
            state={state}
            dispatch={dispatch}
            nav={nav}
            onViewImage={setLightbox}
            onDeleted={onDeleted}
          />
        )
      } else {
        content = <Missing nav={nav} />
      }
      break
    }
  }

  return (
    <div className="app">
      {content}
      {lightbox && (
        <div className="lightbox" role="dialog" aria-label="รูปสลิป" onClick={() => setLightbox(null)}>
          <button className="icon-btn" aria-label="ปิด" onClick={() => setLightbox(null)}>
            <CloseIcon />
          </button>
          <img src={lightbox} alt="รูปสลิป" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
      {toast && (
        <div className="toast" role="status">
          {toast.text}
          {toast.undo && <button onClick={toast.undo}>เลิกทำ</button>}
        </div>
      )}
    </div>
  )
}

function Missing({ nav }: { nav: Nav }) {
  return (
    <div className="screen" style={{ alignItems: 'center', justifyContent: 'center', gap: 12 }}>
      <p className="hint">ไม่พบรายการนี้แล้ว</p>
      <button className="btn-secondary" onClick={nav.back}>
        กลับ
      </button>
    </div>
  )
}
