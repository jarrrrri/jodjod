export const MONTHS = ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม']
export const MONTHS_SHORT = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const WEEKDAYS = ['อาทิตย์', 'จันทร์', 'อังคาร', 'พุธ', 'พฤหัสบดี', 'ศุกร์', 'เสาร์']

/** ฿1,200 or ฿1,200.50: satang only when there are any. */
export function baht(n: number) {
  const digits = Math.round(Math.abs(n) * 100) % 100 === 0 ? 0 : 2
  return `${n < 0 ? '-' : ''}฿${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

/** +฿1,200 or −฿1,200 */
export const signed = (n: number) => `${n < 0 ? '−' : '+'}${baht(Math.abs(n))}`

/** 1.2k, for the calendar cells. */
export const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(Math.round(n)))

const pad = (n: number) => String(n).padStart(2, '0')
export const timeOf = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
/** 2026-12-20, the value of a date input. */
export const dateInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** `date` moved to `day` (a date input's value) and `time` (a time input's). Keeps the seconds of an unchanged time, so chat order stays the same. */
export function atDayTime(date: Date, day: string, time: string) {
  const [year, month, dayOfMonth] = day.split('-').map(Number)
  const [h, m] = (time || '12:00').split(':').map(Number)
  const when = new Date(date)
  when.setFullYear(year, month - 1, dayOfMonth)
  if (h !== date.getHours() || m !== date.getMinutes()) when.setHours(h, m, 0, 0)
  return when
}
/** 20 ธ.ค. */
export const dayMonth = (d: Date) => `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`
/** 20 ธ.ค. 69 */
export const shortDate = (d: Date) => `${dayMonth(d)} ${(d.getFullYear() + 543) % 100}`
/** อาทิตย์ที่ 20 ธันวาคม 2569 */
export const longDate = (d: Date) => `${WEEKDAYS[d.getDay()]}ที่ ${d.getDate()} ${monthYear(d)}`
export const monthYear = (d: Date) => `${MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`
/** มี.ค. 70 */
export const monthShort = (d: Date) => `${MONTHS_SHORT[d.getMonth()]} ${(d.getFullYear() + 543) % 100}`
export const shortMonthYear = (d: Date) => `${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear() + 543}`

/** Text typed in a money field → number, or NaN. */
export const toNumber = (text: string) => {
  const t = text.replace(/,/g, '').trim()
  return /^\d*\.?\d*$/.test(t) && /\d/.test(t) ? Math.round(parseFloat(t) * 100) / 100 : NaN
}
