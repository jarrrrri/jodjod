import type { Dispatch } from 'react'
import { uid } from './format'
import type { Action } from './store'
import type { BotMessage, Category, Kind, Transaction } from './types'
import { PICKABLE_COLORS, iconForName } from './categories'

export function botText(text: string, action?: 'summary' | 'categories'): BotMessage {
  return { id: uid(), role: 'bot', at: new Date().toISOString(), type: 'text', text, action }
}

export interface TxFields {
  amount: number
  kind: Kind
  date: string
  note: string
  payee?: string
  categoryId: string
}

/** Records a slip as a transaction and marks its chat card as saved. */
export function saveSlip(
  dispatch: Dispatch<Action>,
  messageId: string,
  fields: TxFields,
  slip: { fileName: string; image?: string; bank?: string },
) {
  const tx: Transaction = {
    id: uid(),
    ...fields,
    source: 'slip',
    bank: slip.bank,
    slipName: slip.fileName,
    slipImage: slip.image,
  }
  dispatch({ type: 'add-transactions', transactions: [tx] })
  dispatch({ type: 'update-message', id: messageId, patch: { status: 'saved', txId: tx.id } })
  return tx
}

export function newCategory(name: string, kind: Kind, existing: Category[], keywords: string[] = [], color?: Category['color']): Category {
  const used = existing.filter((c) => c.kind === kind && !c.isDefault).length
  return {
    id: uid(),
    name: name.trim(),
    kind,
    keywords,
    color: color ?? PICKABLE_COLORS[(used + 4) % PICKABLE_COLORS.length],
    icon: iconForName(name),
    isDefault: false,
  }
}

export function splitKeywords(s: string) {
  return s
    .split(/[,،、\n]/)
    .map((k) => k.trim())
    .filter(Boolean)
}
