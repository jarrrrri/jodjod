export type Kind = 'expense' | 'income'

export type ColorKey = 'orange' | 'blue' | 'purple' | 'yellow' | 'green' | 'gray'

export type IconKey =
  | 'food'
  | 'car'
  | 'bag'
  | 'bolt'
  | 'cup'
  | 'paw'
  | 'heart'
  | 'home'
  | 'wallet'
  | 'coins'
  | 'refund'
  | 'tag'

export interface Category {
  id: string
  name: string
  kind: Kind
  keywords: string[]
  color: ColorKey
  icon: IconKey
  isDefault: boolean
}

export interface Transaction {
  id: string
  kind: Kind
  amount: number
  note: string
  categoryId: string
  date: string // ISO
  source: 'chat' | 'slip'
  payee?: string
  bank?: string
  slipName?: string
  slipImage?: string // downscaled data URL
}

/** What the slip reader pulled out of an image, before the user confirms it. */
export interface SlipDraft {
  fileName: string
  image?: string
  amount?: number
  date?: string
  payee?: string
  bank?: string
  memo?: string
  kind: Kind
  suggestedCategoryIds: string[]
}

export type BotMessage =
  | { id: string; role: 'bot'; at: string; type: 'saved'; txIds: string[] }
  | { id: string; role: 'bot'; at: string; type: 'text'; text: string; action?: 'summary' | 'categories' }
  | {
      id: string
      role: 'bot'
      at: string
      type: 'slip'
      status: 'reading' | 'ready' | 'failed' | 'saved' | 'cancelled'
      progress?: number
      draft?: SlipDraft
      selectedCategoryId?: string
      txId?: string
    }

export type UserMessage =
  | { id: string; role: 'user'; at: string; type: 'text'; text: string }
  | { id: string; role: 'user'; at: string; type: 'image'; fileName: string; image?: string }

export type Message = BotMessage | UserMessage

export interface AppState {
  categories: Category[]
  transactions: Transaction[]
  messages: Message[]
}
