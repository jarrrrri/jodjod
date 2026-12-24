/** JJ-100: the ticked rows of a list in select mode, as a set of ids. */

/** Ticks the row, or unticks it if it was ticked. */
export function toggleId(picked: ReadonlySet<string>, id: string) {
  const next = new Set(picked)
  if (!next.delete(id)) next.add(id)
  return next
}

/** True when every row of the list is ticked (and there is at least one). */
export const allPicked = (picked: ReadonlySet<string>, rows: { id: string }[]) => rows.length > 0 && rows.every((r) => picked.has(r.id))

/** "เลือกทั้งหมด" / "ไม่เลือกเลย": ticks every row, or none when all are ticked already. */
export const toggleAll = (picked: ReadonlySet<string>, rows: { id: string }[]) => (allPicked(picked, rows) ? new Set<string>() : new Set(rows.map((r) => r.id)))

/** The ticked rows still in the list, in list order; a row deleted or moved meanwhile drops out. */
export const pickedRows = <T extends { id: string }>(picked: ReadonlySet<string>, rows: T[]) => rows.filter((r) => picked.has(r.id))
