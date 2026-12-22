/** Longest name the form takes. */
export const NAME_MAX = 30
export const NAME_ERROR = 'ใส่ชื่ออย่างน้อย 1 ตัวอักษร'

/** The name without outer spaces; null when there is none. Some sign-ups stored the word "NULL". */
export function cleanName(name: string | null | undefined): string | null {
  const text = name?.trim() ?? ''
  return text === '' || text.toLowerCase() === 'null' ? null : text
}

/** What the app calls the user: their name, or else the part of the email before the @. */
export const shownName = (name: string | null | undefined, email: string | null | undefined) =>
  cleanName(name) ?? (email ?? '').split('@')[0]

/** Letter for the round avatar. Skips Thai vowels written before their consonant: "เจ" gives "จ". */
export function initialOf(name: string): string {
  const letter = [...name].find((c) => /[\p{L}\p{N}]/u.test(c) && !'เแโใไ'.includes(c))
  return letter?.toUpperCase() ?? '?'
}
