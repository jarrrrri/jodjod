/** A piece of text on a PDF page: where it starts, its baseline and how wide it is, in points. */
export interface TextPiece {
  str: string
  x: number
  y: number
  width: number
}

const SAME_LINE = 2.5 // points between baselines
const NEW_CELL = 8 // a gap wider than this starts another column

/**
 * Joins the pieces of one page into lines, top to bottom. Columns are kept apart with " | "
 * so a statement row reads like "05 DEC | 03 DEC | SHOP NAME | 1,200.00".
 */
export function pageLines(pieces: TextPiece[]): string[] {
  const rows: { y: number; pieces: TextPiece[] }[] = []
  for (const p of pieces) {
    if (!p.str.trim()) continue
    const row = rows.find((r) => Math.abs(r.y - p.y) <= SAME_LINE)
    if (row) row.pieces.push(p)
    else rows.push({ y: p.y, pieces: [p] })
  }
  // PDF y grows upwards.
  rows.sort((a, b) => b.y - a.y)
  return rows.map((r) => {
    const sorted = r.pieces.sort((a, b) => a.x - b.x)
    let line = ''
    let end = -Infinity
    for (const p of sorted) {
      const gap = p.x - end
      if (line) line += gap > NEW_CELL ? ' | ' : gap > 1 ? ' ' : ''
      line += p.str.trim()
      end = p.x + p.width
    }
    return line.replace(/\s+/g, ' ').trim()
  })
}
