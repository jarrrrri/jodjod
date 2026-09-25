import { useEffect, useReducer } from 'react'
import { DEFAULT_CATEGORIES, otherCategoryId } from './categories'
import { uid } from './format'
import type { AppState, Category, Message, Transaction } from './types'

const STORAGE_KEY = 'jodjod:v1'

export type Action =
  | { type: 'add-messages'; messages: Message[] }
  | { type: 'update-message'; id: string; patch: Partial<Message> }
  | { type: 'add-transactions'; transactions: Transaction[] }
  | { type: 'update-transaction'; id: string; patch: Partial<Transaction> }
  | { type: 'delete-transaction'; id: string }
  | { type: 'add-category'; category: Category }
  | { type: 'update-category'; id: string; patch: Partial<Category> }
  | { type: 'delete-category'; id: string }
  | { type: 'learn-keyword'; categoryId: string; word: string }

function welcome(): Message {
  return {
    id: uid(),
    role: 'bot',
    at: new Date().toISOString(),
    type: 'text',
    text: 'สวัสดี! พิมพ์รายการได้เลย เช่น "ข้าวมันไก่ 50" หรือ "แท็กซี่ 120 กับลาเต้ 75" จะแยกเป็นหลายรายการให้เอง ส่งรูปสลิปมาก็ได้ เดี๋ยวอ่านให้',
  }
}

function initialState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (raw) {
      const saved = JSON.parse(raw) as AppState
      // Slips still being read when the tab closed can never finish.
      saved.messages = saved.messages.map((m) =>
        m.role === 'bot' && m.type === 'slip' && m.status === 'reading' ? { ...m, status: 'failed' } : m,
      )
      return saved
    }
  } catch {
    // Fall through to a fresh state.
  }
  return { categories: DEFAULT_CATEGORIES, transactions: [], messages: [welcome()] }
}

function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'add-messages':
      return { ...state, messages: [...state.messages, ...action.messages] }
    case 'update-message':
      return {
        ...state,
        messages: state.messages.map((m) => (m.id === action.id ? ({ ...m, ...action.patch } as Message) : m)),
      }
    case 'add-transactions':
      return { ...state, transactions: [...state.transactions, ...action.transactions] }
    case 'update-transaction':
      return {
        ...state,
        transactions: state.transactions.map((t) => (t.id === action.id ? { ...t, ...action.patch } : t)),
      }
    case 'delete-transaction':
      return { ...state, transactions: state.transactions.filter((t) => t.id !== action.id) }
    case 'add-category':
      return { ...state, categories: [...state.categories, action.category] }
    case 'update-category':
      return {
        ...state,
        categories: state.categories.map((c) => (c.id === action.id ? { ...c, ...action.patch } : c)),
      }
    case 'delete-category': {
      const doomed = state.categories.find((c) => c.id === action.id)
      if (!doomed || doomed.isDefault) return state
      const fallback = otherCategoryId(doomed.kind)
      return {
        ...state,
        categories: state.categories.filter((c) => c.id !== action.id),
        transactions: state.transactions.map((t) => (t.categoryId === action.id ? { ...t, categoryId: fallback } : t)),
      }
    }
    case 'learn-keyword': {
      const word = action.word.trim().toLowerCase()
      if (!word || word.length > 24) return state
      return {
        ...state,
        categories: state.categories.map((c) => {
          const has = c.keywords.some((k) => k.toLowerCase() === word)
          if (c.id === action.categoryId) return has ? c : { ...c, keywords: [...c.keywords, word] }
          return has ? { ...c, keywords: c.keywords.filter((k) => k.toLowerCase() !== word) } : c
        }),
      }
    }
  }
}

function save(state: AppState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // Likely over quota: drop slip images, oldest first, until it fits.
    const slim: AppState = structuredClone(state)
    const withImages = [
      ...slim.messages.filter((m) => m.role === 'user' && m.type === 'image' && m.image),
      ...slim.transactions.filter((t) => t.slipImage),
    ]
    for (const item of withImages) {
      if ('slipImage' in item) delete item.slipImage
      else if ('image' in item) delete item.image
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(slim))
        return
      } catch {
        // keep trimming
      }
    }
  }
}

export function useAppStore() {
  const [state, dispatch] = useReducer(reducer, undefined, initialState)
  useEffect(() => save(state), [state])
  return [state, dispatch] as const
}
