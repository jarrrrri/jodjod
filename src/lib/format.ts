import type { Kind } from './types'

const money = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const moneyShort = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })

export function formatBaht(amount: number) {
  return `฿${money.format(amount)}`
}

export function formatBahtShort(amount: number) {
  return `฿${moneyShort.format(amount)}`
}

export function formatAmount(amount: number) {
  return money.format(amount)
}

export function formatSigned(amount: number, kind: Kind) {
  return `${kind === 'income' ? '+' : '−'}${formatBaht(amount)}`
}

const dayLabel = new Intl.DateTimeFormat('th-TH', { weekday: 'short', day: 'numeric', month: 'short' })
const slipDate = new Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', year: '2-digit' })
const time = new Intl.DateTimeFormat('th-TH', { hour: '2-digit', minute: '2-digit', hour12: false })
const monthYear = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric' })

export function dayKey(d: Date) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

export function monthKey(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

export function formatMonthKey(key: string) {
  const [y, m] = key.split('-').map(Number)
  return monthYear.format(new Date(y, m - 1, 1)).replace('พ.ศ. ', '')
}

export function formatDayDivider(d: Date, now = new Date()) {
  const label = dayLabel.format(d)
  const yesterday = new Date(now)
  yesterday.setDate(now.getDate() - 1)
  if (dayKey(d) === dayKey(now)) return `วันนี้ · ${label}`
  if (dayKey(d) === dayKey(yesterday)) return `เมื่อวาน · ${label}`
  return label
}

/** "25 ก.ย. 69 · 14:02" */
export function formatSlipDate(iso: string) {
  const d = new Date(iso)
  return `${slipDate.format(d)} · ${time.format(d)}`
}

export function formatShortDate(iso: string) {
  const d = new Date(iso)
  return `${d.getDate()} ${dayLabel.formatToParts(d).find((p) => p.type === 'month')?.value ?? ''}`
}

/** Value for <input type="datetime-local"> in local time. */
export function toLocalInput(iso: string) {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function uid() {
  return crypto.randomUUID()
}
