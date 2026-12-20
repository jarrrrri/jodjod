import { CATEGORY_STYLE } from '../../lib/categories'
import type { Category } from '../../types/database'

export function CategoryBadge({ category }: { category: Category }) {
  const style = CATEGORY_STYLE[category] ?? CATEGORY_STYLE['อื่นๆ']
  return (
    <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold" style={{ color: style.fg, background: style.bg }}>
      {style.label}
    </span>
  )
}
