/** Store-only (no compression) zip writer. Enough for a handful of CSV files; no dependency. */
export interface ZipEntry {
  name: string
  data: Uint8Array
}

let table: Uint32Array | null = null
export function crc32(data: Uint8Array): number {
  if (!table) {
    table = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      table[n] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (let i = 0; i < data.length; i++) crc = table[(crc ^ data[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

const dosTime = (d: Date) => (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)
const dosDate = (d: Date) => (Math.max(0, d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()

export function makeZip(entries: ZipEntry[], when: Date = new Date()): Uint8Array {
  const enc = new TextEncoder()
  const names = entries.map((e) => enc.encode(e.name))
  const local = entries.reduce((n, e, i) => n + 30 + names[i].length + e.data.length, 0)
  const central = entries.reduce((n, _, i) => n + 46 + names[i].length, 0)
  const out = new Uint8Array(local + central + 22)
  const v = new DataView(out.buffer)
  const time = dosTime(when)
  const date = dosDate(when)
  let p = 0
  const offsets: number[] = []
  entries.forEach((e, i) => {
    offsets.push(p)
    v.setUint32(p, 0x04034b50, true)
    v.setUint16(p + 4, 20, true)
    v.setUint16(p + 6, 0x0800, true) // bit 11: UTF-8 file name
    v.setUint16(p + 8, 0, true) // stored
    v.setUint16(p + 10, time, true)
    v.setUint16(p + 12, date, true)
    v.setUint32(p + 14, crc32(e.data), true)
    v.setUint32(p + 18, e.data.length, true)
    v.setUint32(p + 22, e.data.length, true)
    v.setUint16(p + 26, names[i].length, true)
    out.set(names[i], p + 30)
    out.set(e.data, p + 30 + names[i].length)
    p += 30 + names[i].length + e.data.length
  })
  const centralStart = p
  entries.forEach((e, i) => {
    v.setUint32(p, 0x02014b50, true)
    v.setUint16(p + 4, 20, true)
    v.setUint16(p + 6, 20, true)
    v.setUint16(p + 8, 0x0800, true)
    v.setUint16(p + 10, 0, true)
    v.setUint16(p + 12, time, true)
    v.setUint16(p + 14, date, true)
    v.setUint32(p + 16, crc32(e.data), true)
    v.setUint32(p + 20, e.data.length, true)
    v.setUint32(p + 24, e.data.length, true)
    v.setUint16(p + 28, names[i].length, true)
    v.setUint32(p + 42, offsets[i], true)
    out.set(names[i], p + 46)
    p += 46 + names[i].length
  })
  v.setUint32(p, 0x06054b50, true)
  v.setUint16(p + 8, entries.length, true)
  v.setUint16(p + 10, entries.length, true)
  v.setUint32(p + 12, p - centralStart, true)
  v.setUint32(p + 16, centralStart, true)
  return out
}
