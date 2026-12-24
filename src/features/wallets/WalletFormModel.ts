// State and rules of the form that adds (JJ-17, W6) or edits (JJ-23) a wallet, kept apart from the screen so they can be tested.
import { moneyOnly } from '../../components/ui/controls'
import { ACCOUNT_TYPES } from '../../lib/accounts'
import { toNumber } from '../../lib/format'
import { findWallet, isWallet, walletBalance, WALLET_DEFAULTS } from '../../lib/wallets'
import { addWallet, setDefaultWallet, updateAccount, useData, type WalletInput } from '../../store/data'
import { closeSheet, showToast } from '../../store/ui'
import type { Account, Transaction, WalletKind } from '../../types/database'

/** Limits of `accounts` in the database (0007_accounts.sql). */
export const NAME_MAX = 30
export const INSTITUTION_MAX = 30
/** `base_amount` is numeric(14,2). */
const BASE_MAX = 1e12

export interface WalletFormState {
  kind: WalletKind
  name: string
  institution: string
  /** Balance now, as typed. Empty = 0 for a new wallet, no change for an existing one. */
  base: string
  /** The balance was typed in. Until then an existing wallet keeps its own, which may be below zero. */
  baseTouched?: boolean
  color: number
  showInChat: boolean
  /** JJ-39: "ตั้งเป็นบัญชีหลัก" ticked. Starts ticked for the wallet that is the default. */
  primary: boolean
}

/** What each kind's tile, name and second field say. `second: null` = no second field (cash). */
export const KIND_COPY: Record<WalletKind, { hint: string; namePlaceholder: string; second: { label: string; placeholder: string } | null }> = {
  bank: { hint: 'ออมทรัพย์ / กระแสรายวัน', namePlaceholder: 'เช่น KBank เงินเดือน', second: { label: 'ธนาคาร', placeholder: 'เช่น กสิกรไทย, SCB' } },
  ewallet: { hint: 'TrueMoney, ShopeePay', namePlaceholder: 'เช่น ShopeePay', second: { label: 'ผู้ให้บริการ', placeholder: 'เช่น TrueMoney, ShopeePay' } },
  cash: { hint: 'เงินในกระเป๋าสตางค์', namePlaceholder: 'เช่น เงินสด, กระปุกในบ้าน', second: null },
  save: { hint: 'แยกไว้ ไม่ใช้จ่ายประจำ', namePlaceholder: 'เช่น เงินสำรองฉุกเฉิน', second: { label: 'ธนาคาร', placeholder: 'เช่น ไทยพาณิชย์, ออมสิน' } },
}

export const NAME_ERROR = 'ตั้งชื่อกระเป๋าก่อน เช่น “KBank เงินเดือน”'
export const BASE_ERROR = 'ใส่ยอดเงินเป็นตัวเลข เช่น 1,500.50'

export const initialWalletForm = (kind: WalletKind = 'bank'): WalletFormState => ({
  kind,
  name: '',
  institution: '',
  base: '',
  color: WALLET_DEFAULTS[kind].color,
  showInChat: WALLET_DEFAULTS[kind].showInChat,
  primary: false,
})

/** The form filled in with a wallet that is there already. */
export const editWalletForm = (wallet: Account, transactions: Transaction[]): WalletFormState => ({
  kind: isWallet(wallet) ? wallet.kind : 'bank',
  name: wallet.name,
  institution: wallet.institution ?? '',
  base: String(walletBalance(wallet, transactions)),
  baseTouched: false,
  color: wallet.color,
  showInChat: wallet.show_in_chat,
  primary: wallet.is_default,
})

/** Another kind starts over with that kind's colour and chat switch; what was typed stays. */
export function pickWalletKind(form: WalletFormState, kind: WalletKind): WalletFormState {
  if (kind === form.kind) return form
  return { ...form, kind, color: WALLET_DEFAULTS[kind].color, showInChat: WALLET_DEFAULTS[kind].showInChat }
}

/** Editing: another kind keeps the wallet's colour and chat switch. */
export const changeWalletKind = (form: WalletFormState, kind: WalletKind): WalletFormState => (kind === form.kind ? form : { ...form, kind })

/**
 * Cuts text to `max` code units, like the input's maxLength, without splitting a character such as an
 * emoji in half (Postgres refuses half a character). Never longer than char_length allows.
 */
function clip(text: string, max: number): string {
  let out = ''
  for (const ch of text) {
    if (out.length + ch.length > max) break
    out += ch
  }
  return out
}

/** Cuts typed text to the database limits. The name is checked again after trimming. */
export const clipName = (text: string) => clip(text, NAME_MAX)
export const clipInstitution = (text: string) => clip(text, INSTITUTION_MAX)

export interface WalletFormErrors {
  name?: string
  base?: string
}

/** Editing: is there a new balance to save? Not touched, or cleared: no. */
const hasNewBase = (form: WalletFormState) => form.baseTouched === true && form.base.trim() !== ''

/** Editing: `moneyOnly` that keeps one minus in front, "-" or "−" (U+2212, as the app shows it). */
export const signedMoneyOnly = (text: string) => (/^\s*[-−]/.test(text) ? '-' : '') + moneyOnly(text)

/** What `signedMoneyOnly` leaves → number, or NaN, also for a minus alone. */
const signedNumber = (text: string) => (text.startsWith('-') ? 0 - toNumber(text.slice(1)) : toNumber(text))

/** Editing: as `walletFormErrors`, but the balance may be below zero, and is not checked when it stays as it is. */
export function walletEditErrors(form: WalletFormState): WalletFormErrors {
  const errors = walletFormErrors({ ...form, base: '' })
  // NaN fails the comparison too.
  if (hasNewBase(form) && !(Math.abs(signedNumber(form.base)) < BASE_MAX)) errors.base = BASE_ERROR
  return errors
}

export function walletFormErrors(form: WalletFormState): WalletFormErrors {
  const errors: WalletFormErrors = {}
  const name = form.name.trim()
  if (name.length === 0 || name.length > NAME_MAX) errors.name = NAME_ERROR
  if (form.base.trim() !== '') {
    const base = toNumber(form.base)
    if (!Number.isFinite(base) || base < 0 || base >= BASE_MAX) errors.base = BASE_ERROR
  }
  return errors
}

/** What `addWallet` gets. Cash has no bank or app. The type is left to `addWallet`. */
export function toWalletInput(form: WalletFormState): WalletInput {
  const institution = KIND_COPY[form.kind].second ? clipInstitution(form.institution.trim()) : ''
  return {
    kind: form.kind,
    name: form.name.trim(),
    institution: institution || undefined,
    base: form.base.trim() === '' ? 0 : toNumber(form.base),
    color: form.color,
    showInChat: form.showInChat,
  }
}

/**
 * Saves the form, or says it can't. Closes the page first, like the other forms; the new wallet
 * shows at once and goes away again (with a toast from the store) if saving fails.
 * `saved` belongs to one opening of the page: the page only goes away when the browser's back step
 * lands (popstate), so a second tap before that must not add the same wallet again.
 * `onAdded` (JJ-44) gets the new wallet's id once it is saved.
 */
export function saveWalletForm(form: WalletFormState, saved: { current: boolean } = { current: false }, onAdded?: (id: string) => void): boolean {
  if (saved.current) return true
  const errors = walletFormErrors(form)
  if (errors.name || errors.base) return false
  saved.current = true
  const input = toWalletInput(form)
  closeSheet()
  const before = new Set(useData.getState().accounts.map((a) => a.id))
  const adding = addWallet(input)
  // The new row is in the store at once; its id is the one that was not there before.
  const newId = useData.getState().accounts.find((a) => !before.has(a.id))?.id
  void adding.then(async (ok) => {
    if (!ok) return
    // JJ-44: back in the statement import, which needs the wallet to be in the database.
    if (newId) onAdded?.(newId)
    // JJ-39: added first, then made the default. If that fails the wallet stays, and the store shows its own toast.
    if (form.primary && newId && !(await setDefaultWallet(newId))) return
    if (onAdded) return showToast(`เพิ่ม “${input.name}” แล้ว · เลือกไฟล์ Statement ของบัญชีนี้ต่อได้เลย`)
    showToast(form.primary ? `เพิ่ม “${input.name}” และตั้งเป็นบัญชีหลักแล้ว` : `เพิ่ม “${input.name}” แล้ว`)
  })
  return true
}

/**
 * As `saveWalletForm`, for the wallet with `id`. A balance not typed in is not saved, so it stays
 * what it is, and a kind not changed keeps the wallet's `type`, such as "ฝากประจำ".
 */
export function saveWalletEdit(id: string, form: WalletFormState, saved: { current: boolean } = { current: false }): boolean {
  if (saved.current) return true
  const errors = walletEditErrors(form)
  if (errors.name || errors.base) return false
  saved.current = true
  const wallet = findWallet(useData.getState().accounts, id)
  closeSheet()
  if (!wallet) {
    // Deleted on another device while the form was open.
    showToast('ไม่พบกระเป๋านี้ อาจถูกลบไปแล้ว')
    return true
  }
  const input = toWalletInput(form)
  const oldDefault = form.primary && !wallet.is_default ? useData.getState().accounts.find((a) => a.is_default) : undefined
  void updateAccount(id, {
    kind: input.kind,
    type: input.kind === wallet.kind ? wallet.type : ACCOUNT_TYPES[input.kind][0],
    name: input.name,
    institution: input.institution ?? '',
    value: hasNewBase(form) ? signedNumber(form.base) : undefined,
    color: input.color,
    showInChat: input.showInChat,
  }).then(async (ok) => {
    if (!ok) return
    // JJ-39: fields first, then the switch. If the switch fails the edit stays, and the store shows its own toast.
    if (form.primary && !wallet.is_default) {
      if (!(await setDefaultWallet(id))) return
      return showToast(oldDefault ? `ตั้ง “${input.name}” เป็นบัญชีหลักแทน “${oldDefault.name}” แล้ว` : `ตั้ง “${input.name}” เป็นบัญชีหลักแล้ว`)
    }
    showToast(`บันทึกการแก้ไข “${input.name}” แล้ว`)
  })
  return true
}

/** The X button. Once saved, the page is already on its way back (popstate), so it must not go back again. */
export function closeWalletForm(saved: { current: boolean }) {
  if (saved.current) return
  closeSheet()
}

/** JJ-39: in edit, the box a user never touched is not a choice, so it cannot switch the default (it may have moved while the form was open). */
export function withPrimaryChoice(form: WalletFormState, editing: boolean, touched: boolean): WalletFormState {
  return editing && !touched ? { ...form, primary: false } : form
}

/** JJ-39: hint under the "ตั้งเป็นบัญชีหลัก" checkbox. */
export function primaryHint({ editingIsDefault, checked, defaultName }: { editingIsDefault: boolean; checked: boolean; defaultName: string }): string {
  if (editingIsDefault) return 'บัญชีนี้เป็นบัญชีหลักอยู่ ถ้าจะเปลี่ยน ให้ไปแก้ไขบัญชีอื่นแล้วติ๊กตั้งเป็นบัญชีหลักแทน'
  if (checked) return `จะเปลี่ยนบัญชีหลักจาก “${defaultName}” มาเป็นบัญชีนี้ ตอนจดในแชทจะเลือกบัญชีนี้ไว้ให้ก่อน`
  return `บัญชีหลักตอนนี้คือ “${defaultName}” บัญชีหลักจะถูกเลือกไว้ก่อนตอนจดในแชท และขึ้นเป็นอันดับแรก`
}
