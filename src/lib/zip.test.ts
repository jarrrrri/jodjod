import { describe, expect, it } from 'vitest'
import { crc32, makeZip } from './zip'

const enc = new TextEncoder()

describe('zip', () => {
  it('crc32 of known strings', () => {
    expect(crc32(enc.encode('123456789'))).toBe(0xcbf43926)
    expect(crc32(enc.encode(''))).toBe(0)
  })

  it('reads back entries from the central directory', () => {
    const files = [
      { name: 'รายการ.csv', data: enc.encode('สวัสดี') },
      { name: 'b.csv', data: enc.encode('hello') },
    ]
    const zip = makeZip(files, new Date(2025, 11, 25, 10, 0, 0))
    const v = new DataView(zip.buffer)
    const end = zip.length - 22
    expect(v.getUint32(end, true)).toBe(0x06054b50)
    expect(v.getUint16(end + 10, true)).toBe(2)
    let p = v.getUint32(end + 16, true)
    const dec = new TextDecoder()
    files.forEach((f) => {
      expect(v.getUint32(p, true)).toBe(0x02014b50)
      expect(v.getUint16(p + 8, true) & 0x0800).toBe(0x0800)
      expect(v.getUint16(p + 10, true)).toBe(0)
      expect(v.getUint32(p + 16, true)).toBe(crc32(f.data))
      expect(v.getUint32(p + 20, true)).toBe(f.data.length)
      expect(v.getUint32(p + 24, true)).toBe(f.data.length)
      const n = v.getUint16(p + 28, true)
      expect(dec.decode(zip.slice(p + 46, p + 46 + n))).toBe(f.name)
      const off = v.getUint32(p + 42, true)
      expect(v.getUint32(off, true)).toBe(0x04034b50)
      p += 46 + n
    })
  })
})
