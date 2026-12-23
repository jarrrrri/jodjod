// Amount strings exactly as the app prints them (baht / signed in src/lib/format.ts), so specs don't type "−" and "฿" by hand.
const fmt = (n: number) => `฿${n.toLocaleString('en-US', { maximumFractionDigits: 2, minimumFractionDigits: Number.isInteger(n) ? 0 : 2 })}`

/** ฿1,200, or -฿55 (ASCII minus, as the header prints a negative balance). */
export const baht = (n: number) => (n < 0 ? `-${fmt(-n)}` : fmt(n))
/** −฿40: an expense in a bubble. */
export const out = (n: number) => `−${fmt(n)}`
/** +฿30,000: an income in a bubble. */
export const inc = (n: number) => `+${fmt(n)}`
