/** One "เรียงอัตโนมัติ" choice in a sort sheet. `selected` marks the one the list is in now. */
export function PresetChip({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      aria-pressed={selected}
      onClick={onClick}
      className={`h-[38px] rounded-full border-[1.5px] px-3 text-[13px] font-semibold active:bg-indigo-100 ${selected ? 'border-indigo-600 bg-indigo-50 text-indigo-700' : 'border-slate-200 text-slate-700'}`}
    >
      {label}
    </button>
  )
}
