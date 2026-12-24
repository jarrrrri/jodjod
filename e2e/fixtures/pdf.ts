// Builds a tiny text-only PDF for the statement e2e tests, optionally locked with a password
// (standard security handler V1/R2, RC4 40-bit: the oldest one, enough for pdf.js to ask for a password).
// Fake data only: callers pass made-up statement lines.
import { createHash } from 'node:crypto'

const md5 = (...parts: Buffer[]) => createHash('md5').update(Buffer.concat(parts)).digest()

const PAD = Buffer.from('28BF4E5E4E758A4164004E56FFFA01082E2E00B6D0683E802F0CA9FE6453697A', 'hex')
const padPassword = (pw: string) => Buffer.concat([Buffer.from(pw, 'latin1'), PAD]).subarray(0, 32)

function rc4(key: Buffer, data: Buffer): Buffer {
  const s = Array.from({ length: 256 }, (_, i) => i)
  let j = 0
  for (let i = 0; i < 256; i++) {
    j = (j + s[i] + key[i % key.length]) & 255
    ;[s[i], s[j]] = [s[j], s[i]]
  }
  const out = Buffer.alloc(data.length)
  let a = 0
  let b = 0
  for (let k = 0; k < data.length; k++) {
    a = (a + 1) & 255
    b = (b + s[a]) & 255
    ;[s[a], s[b]] = [s[b], s[a]]
    out[k] = data[k] ^ s[(s[a] + s[b]) & 255]
  }
  return out
}

const escapeText = (s: string) => s.replace(/[\\()]/g, '\\$&')

/**
 * One page, one row per entry of `rows`, top to bottom; each row is a list of cells.
 * pdf.js then reports one text item per cell, spaced wider than the app's "new column" gap,
 * so the app reads the row back as "cell | cell | cell".
 */
export function buildPdf(rows: string[][], options: { password?: string } = {}): Buffer {
  const fontSize = 8
  const lineHeight = 14
  const height = 40 + rows.length * lineHeight
  const ops: string[] = ['BT', `/F1 ${fontSize} Tf`]
  rows.forEach((cells, r) => {
    let x = 30
    for (const cell of cells) {
      // Helvetica is narrower than 5pt per character at 8pt, so the gap to the next cell is always > 8pt.
      ops.push(`1 0 0 1 ${x} ${height - 30 - r * lineHeight} Tm (${escapeText(cell)}) Tj`)
      x += cell.length * 5 + 24
    }
  })
  ops.push('ET')
  const content = Buffer.from(ops.join('\n'), 'latin1')

  // Encryption (only with a password).
  const id = Buffer.from('0123456789abcdef0123456789abcdef', 'hex')
  let key: Buffer | null = null
  let encryptDict = ''
  if (options.password !== undefined) {
    const owner = padPassword('owner-fake-password')
    const ownerKey = md5(owner).subarray(0, 5)
    const O = rc4(ownerKey, padPassword(options.password))
    const P = Buffer.alloc(4)
    P.writeInt32LE(-4)
    key = md5(padPassword(options.password), O, P, id).subarray(0, 5)
    const U = rc4(key, PAD)
    encryptDict = `<< /Filter /Standard /V 1 /R 2 /O <${O.toString('hex')}> /U <${U.toString('hex')}> /P -4 >>`
  }
  const objectKey = (num: number) => {
    const n = Buffer.from([num & 255, (num >> 8) & 255, (num >> 16) & 255, 0, 0])
    return md5(key as Buffer, n).subarray(0, Math.min((key as Buffer).length + 5, 16))
  }

  const streamBody = key ? rc4(objectKey(4), content) : content
  const objects: Buffer[] = [
    Buffer.from('<< /Type /Catalog /Pages 2 0 R >>'),
    Buffer.from('<< /Type /Pages /Kids [3 0 R] /Count 1 >>'),
    Buffer.from(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 1400 ${height}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`),
    Buffer.concat([Buffer.from(`<< /Length ${streamBody.length} >>\nstream\n`), streamBody, Buffer.from('\nendstream')]),
    Buffer.from('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'),
  ]
  if (encryptDict) objects.push(Buffer.from(encryptDict))

  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n')]
  const offsets: number[] = []
  let size = parts[0].length
  objects.forEach((body, i) => {
    offsets.push(size)
    const part = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), body, Buffer.from('\nendobj\n')])
    parts.push(part)
    size += part.length
  })
  const xref = [`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`, ...offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`)].join('')
  const idHex = id.toString('hex')
  const trailer = `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /ID [<${idHex}> <${idHex}>]${encryptDict ? ' /Encrypt 6 0 R' : ''} >>\nstartxref\n${size}\n%%EOF\n`
  parts.push(Buffer.from(xref + trailer))
  return Buffer.concat(parts)
}
