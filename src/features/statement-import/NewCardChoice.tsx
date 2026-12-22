import { Plus } from 'lucide-react'
import { ErrorNote } from '../../components/ui/controls'
import { CardSwatch } from '../../components/ui/Sheet'
import type { CardView } from '../../lib/calculators'
import { baht } from '../../lib/format'
import type { CardDraft } from '../../lib/statement/newCard'

export type CardChoice = 'new' | 'existing'

/**
 * A statement card no app card matches: add it as a new card from what the statement says
 * (picked to begin with), or save its rows to a card the app already has.
 */
export function NewCardChoice(p: { draft: CardDraft; cards: CardView[]; choice: CardChoice; onChoice: (c: CardChoice) => void; onAdd: () => void; onPick: (id: string) => void; pickError: boolean }) {
  const { draft } = p
  const choice = p.cards.length ? p.choice : 'new'
  const radio = (on: boolean) => (
    <span className={`grid size-[18px] shrink-0 place-items-center rounded-full border-2 ${on ? 'border-indigo-600' : 'border-slate-400'}`}>{on && <span className="size-2 rounded-full bg-indigo-600" />}</span>
  )
  const facts: [string, string][] = [
    ['ธนาคาร', draft.bank],
    ['วงเงิน', draft.limit ? baht(draft.limit) : '—'],
    ['ตัดรอบบิล', `ทุกวันที่ ${draft.statementDay}`],
    ['ครบกำหนดชำระ', draft.dueDay ? `ทุกวันที่ ${draft.dueDay}` : '—'],
  ]
  return (
    <div className="flex flex-col gap-2">
      <span className="rounded-xl bg-amber-50 px-3 py-2 text-xs leading-normal text-amber-900">ยังไม่มีบัตรนี้ในแอป เลือกว่าจะเพิ่มเป็นบัตรใหม่ หรือบันทึกลงบัตรที่มีอยู่แล้ว</span>
      <div role="radiogroup" aria-label="บันทึกบัตรใบนี้ลงที่ไหน" className="flex flex-col gap-2">
        <div className={`flex flex-col gap-2 rounded-xl border p-2.5 ${choice === 'new' ? 'border-indigo-500' : 'border-slate-200'}`}>
          <button type="button" role="radio" aria-checked={choice === 'new'} onClick={() => p.onChoice('new')} className="flex min-h-9 items-center gap-2.5 text-left">
            {radio(choice === 'new')}
            <span className="flex-1 text-sm font-semibold">เพิ่มเป็นบัตรใหม่</span>
            <span className="rounded-full bg-indigo-50 px-2 py-px text-[11px] font-bold text-indigo-700">แนะนำ</span>
          </button>
          {choice === 'new' && (
            <>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                {facts.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-muted">{k}</dt>
                    <dd className="text-right font-semibold text-slate-800">{v}</dd>
                  </div>
                ))}
              </dl>
              <span className="text-[11px] leading-normal text-muted">อ่านจาก Statement · ยอดเริ่มต้นของบัตร = ยอดใช้จ่ายรอบนี้ แก้ได้ทีหลังในหน้าบัตร</span>
              <button type="button" onClick={p.onAdd} className="flex h-10 items-center justify-center gap-1.5 rounded-[10px] bg-indigo-600 text-[13px] font-bold text-white">
                <Plus size={16} /> เพิ่มบัตรใหม่{draft.last4 && ` •••• ${draft.last4}`}
              </button>
            </>
          )}
        </div>
        {p.cards.length > 0 && (
          <div className={`flex flex-col gap-2 rounded-xl border p-2.5 ${choice === 'existing' ? 'border-indigo-500' : 'border-slate-200'}`}>
            <button type="button" role="radio" aria-checked={choice === 'existing'} onClick={() => p.onChoice('existing')} className="flex min-h-9 items-center gap-2.5 text-left">
              {radio(choice === 'existing')}
              <span className="text-sm font-semibold">เป็นบัตรที่มีอยู่แล้วในแอป</span>
            </button>
            {choice === 'existing' && (
              <div className="flex flex-wrap gap-1.5">
                {p.cards.map((c) => (
                  <button key={c.id} type="button" onClick={() => p.onPick(c.id)} className="flex h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold">
                    <CardSwatch color={c.card_color} /> {c.card_name}
                    {c.last_four_digits && ` •• ${c.last_four_digits.slice(-2)}`}
                  </button>
                ))}
              </div>
            )}
            {choice === 'existing' && p.pickError && <ErrorNote>เลือกบัตรที่จะบันทึกรายการลงไปก่อน</ErrorNote>}
          </div>
        )}
      </div>
    </div>
  )
}
