/**
 * The wallet row open after tapping `id` when `open` is: tapping the open row closes it, any other
 * row opens in its place, so at most one is open.
 */
export const toggleRow = (open: string | null, id: string) => (open === id ? null : id)
