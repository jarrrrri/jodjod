// JJ-46: how a money input shows its amount. Commas while typing, 2 decimals once the field is left.
// Only what is shown changes: `toNumber` reads every form here as the same number.

export interface MoneyEdit {
  text: string
  /** Where the caret goes in `text`. */
  caret: number
}

export interface MoneyEditOptions {
  /** A minus may be typed. A minus already in the field is always kept. */
  allowMinus?: boolean
  /** The key was Delete (forward), not Backspace. Decides which digit goes when only a comma was deleted. */
  forward?: boolean
}

interface Sig {
  c: string
  /** Before the caret. */
  pre: boolean
}

const isMinus = (c: string) => c === '-' || c === '−'

/** Digits and dots of `raw`, and whether it has a minus (a digit typed in front of the minus must not drop it). */
function split(raw: string, caret: number) {
  let minus = false
  const chars: Sig[] = []
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]
    if ((c >= '0' && c <= '9') || c === '.') chars.push({ c, pre: i < caret })
    else if (isMinus(c)) minus = true
  }
  return { minus, chars }
}

/** 1234567 → 1,234,567 */
const group = (int: string) => int.replace(/\B(?=(\d{3})+(?!\d))/g, ',')

/** Rounds to satang the way `toNumber` does. "1234.5" → { int: "1234", frac: "50" } */
function rounded(digits: string) {
  const satang = parseFloat(digits || '0') * 100
  if (satang < Number.MAX_SAFE_INTEGER) {
    // Same float rounding as `toNumber`, so what is shown is what gets saved (1.005 → 1.00 in both).
    const [int, frac] = (Math.round(satang) / 100).toFixed(2).split('.')
    return { int, frac }
  }
  // Too big for a float to keep every digit (or toFixed would give "1e+24"): rounded on the digits themselves.
  const [rawInt = '', rawFrac = ''] = digits.split('.')
  const cents = `${rawInt.replace(/^0+/, '')}${rawFrac.padEnd(2, '0').slice(0, 2)}`
  const all = (rawFrac[2] ?? '0') >= '5' ? addOne(cents) : cents
  const padded = all.padStart(3, '0')
  return { int: padded.slice(0, -2), frac: padded.slice(-2) }
}

/** "1999" → "2000" on a string of digits of any length. */
function addOne(n: string) {
  const d = [...n]
  let i = d.length - 1
  while (i >= 0 && d[i] === '9') d[i--] = '0'
  return i < 0 ? `1${d.join('')}` : `${d.slice(0, i).join('')}${+d[i] + 1}${d.slice(i + 1).join('')}`
}

/** A minus only in front of a non-zero amount: "-0" rounds to 0.00, not -0.00. */
const sign = (minus: boolean, r: { int: string; frac: string }) => (minus && /[1-9]/.test(r.int + r.frac) ? '-' : '')

/**
 * The field after a key press or a paste. `prev` is what the field showed, `raw` what the browser made
 * of it, `caret` the caret in `raw`. A dot or third decimal typed where it does not fit is ignored.
 */
export function moneyTyping(prev: string, raw: string, caret: number, opts: MoneyEditOptions = {}): MoneyEdit {
  // Backspace or Delete took only a comma: take the digit next to it, or the caret would get stuck.
  if (raw.length === prev.length - 1 && prev[caret] === ',' && raw.replace(/,/g, '') === prev.replace(/,/g, '')) {
    const at = opts.forward ? caret : caret - 1
    if (at >= 0 && at < raw.length) {
      raw = raw.slice(0, at) + raw.slice(at + 1)
      caret = at
    }
  }
  // One key typed: exactly one char went in just before the caret and nothing else changed.
  // A paste over a selection can also end up one char longer; that is cleaned up like any paste.
  const typedOne =
    raw.length === prev.length + 1 &&
    caret >= 1 &&
    raw.slice(0, caret - 1) === prev.slice(0, caret - 1) &&
    raw.slice(caret) === prev.slice(caret - 1)
  const inserted = raw.length > prev.length
  const { minus: rawMinus, chars } = split(raw, caret)
  const minus = rawMinus && (opts.allowMinus === true || [...prev].some(isMinus))

  const dotAt = chars.findIndex((s) => s.c === '.')
  let int = dotAt < 0 ? chars : chars.slice(0, dotAt)
  const dot = dotAt < 0 ? null : chars[dotAt]
  let frac = dotAt < 0 ? [] : chars.slice(dotAt + 1)
  const ignore = () => ({ text: prev, caret: Math.max(0, Math.min(prev.length, caret - 1)) })

  if (frac.some((s) => s.c === '.')) {
    if (typedOne) return ignore()
    frac = frac.filter((s) => s.c !== '.')
  }
  if (frac.length > 2) {
    if (typedOne) return ignore()
    // Pasted with more decimals: rounded, as saving would, caret at the end.
    const r = rounded(`${int.map((s) => s.c).join('') || '0'}.${frac.map((s) => s.c).join('')}`)
    const text = `${sign(minus, r)}${group(r.int)}.${r.frac}`
    return { text, caret: text.length }
  }
  // Leading zeros go when something is typed in ("0" then "5" is 5), never when deleting, so no digit is lost.
  if (inserted) while (int.length > 1 && int[0].c === '0') int = int.slice(1)
  if (dot && int.length === 0) int = [{ c: '0', pre: dot.pre }]

  const kept = [...int, ...(dot ? [dot] : []), ...frac]
  const before = kept.filter((s) => s.pre).length
  const text = `${minus ? '-' : ''}${group(int.map((s) => s.c).join(''))}${dot ? '.' : ''}${frac.map((s) => s.c).join('')}`
  return { text, caret: caretAfter(text, before) }
}

/** Position in `text` just after its `count`-th digit or dot. */
function caretAfter(text: string, count: number) {
  let seen = 0
  // A minus in front stays in front of the caret.
  for (let i = text.startsWith('-') ? 1 : 0; i < text.length; i++) {
    if (seen === count) return i
    const c = text[i]
    if ((c >= '0' && c <= '9') || c === '.') seen++
  }
  return text.length
}

/** What a field shows when it is not being typed in: 100000 → 100,000.00. Empty stays empty. */
export function moneyBlur(text: string): string {
  const { minus, chars } = split(text, 0)
  const digits = chars.map((s) => s.c).join('')
  // Nothing to format, or not a number: shown as it is, so the error under it makes sense.
  if (!/\d/.test(digits) || !/^\d*\.?\d*$/.test(digits)) return text.trim()
  const r = rounded(digits)
  return `${sign(minus, r)}${group(r.int)}.${r.frac}`
}

/** What a field shows once tapped: as when left, without a ".00" (1,000.00 → 1,000), so more digits can be typed. */
export const moneyFocus = (text: string) => moneyBlur(text).replace(/\.00$/, '')
