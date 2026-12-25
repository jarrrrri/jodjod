import { MoneyInput } from '../../components/ui/MoneyField'

export interface PayOption<T extends string> {
  type: T
  label: string
  sub: string
  amount: string
  disabled?: boolean
}

interface Props<T extends string> {
  options: PayOption<T>[]
  value: T
  onPick: (type: T) => void
  /** The option that takes a typed amount, shown in a field while it is picked. */
  customType: T
  custom: string
  onCustom: (value: string) => void
}

/** "เลือกยอดที่จะชำระ": the amount choices of the card bill and loan pay sheets. */
export function PayOptions<T extends string>({ options, value, onPick, customType, custom, onCustom }: Props<T>) {
  return (
    <div role="radiogroup" aria-label="เลือกยอดที่จะชำระ" className="flex flex-col gap-2">
      {options.map((o) => {
        const on = value === o.type
        const typing = on && o.type === customType
        return (
          <div key={o.type} className={`flex items-center rounded-[14px] border-[1.5px] ${on ? 'border-indigo-500 bg-indigo-50' : 'border-slate-200'} ${o.disabled ? 'bg-slate-50' : ''}`}>
            <button
              type="button"
              role="radio"
              aria-checked={on}
              disabled={o.disabled}
              onClick={() => onPick(o.type)}
              className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 text-left disabled:text-slate-400"
            >
              <span className={`grid size-5 shrink-0 place-items-center rounded-full border-2 ${on ? 'border-indigo-600' : 'border-slate-300'}`}>{on && <span className="size-2.5 rounded-full bg-indigo-600" />}</span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-[15px] font-semibold">{o.label}</span>
                <span className={`text-xs ${o.disabled ? '' : 'text-muted'}`}>{o.sub}</span>
              </span>
              {!typing && <span className="shrink-0 font-bold">{o.amount}</span>}
            </button>
            {typing && (
              <label className="mr-3 flex h-11 w-[148px] shrink-0 items-center gap-1 rounded-[10px] border-[1.5px] border-indigo-500 bg-white px-2.5 font-bold">
                <span aria-hidden="true" className="text-slate-600">฿</span>
                <MoneyInput autoFocus aria-label="ยอดที่จะชำระ (บาท)" placeholder="0" value={custom} onValue={onCustom} className="w-full min-w-0 bg-transparent text-right text-base outline-none placeholder:text-slate-400" />
              </label>
            )}
          </div>
        )
      })}
    </div>
  )
}
