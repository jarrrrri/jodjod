import { PALETTE } from '../lib/categories'
import type { Category } from '../lib/types'

export function CategoryPill({ category }: { category: Category }) {
  const c = PALETTE[category.color]
  return (
    <span className="pill" style={{ background: c.bg, color: c.fg }}>
      {category.name}
    </span>
  )
}

export function CategoryChip({
  category,
  selected,
  onClick,
  large,
  suffix,
}: {
  category: Category
  selected: boolean
  onClick: () => void
  large?: boolean
  suffix?: string
}) {
  const c = PALETTE[category.color]
  return (
    <button
      type="button"
      className={`chip ${large ? 'chip--lg' : ''} ${selected ? 'chip--selected' : ''}`}
      style={selected ? { borderColor: c.fg, background: c.bg, color: c.fg } : undefined}
      aria-pressed={selected}
      onClick={onClick}
    >
      {category.name}
      {suffix}
    </button>
  )
}
