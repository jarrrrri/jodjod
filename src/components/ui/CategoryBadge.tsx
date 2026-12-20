import { categoryStyle, type CategoryRef } from '../../lib/categories'
import { useData } from '../../store/data'

export function CategoryBadge({ of }: { of: CategoryRef }) {
  const style = categoryStyle(of, useData((s) => s.categories))
  return (
    <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: style.fg, background: style.bg }}>
      {style.label}
    </span>
  )
}
