import { Check, Sparkles, X } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { aiConsent } from '../../lib/consent'
import { shortDate, timeOf } from '../../lib/format'
import { answerAiConsent, useData } from '../../store/data'
import { closeSheet, openSheet } from '../../store/ui'

/** Asks to use the external AI, or shows the consent given and lets the user withdraw it. `first`: must be answered. */
export function ConsentSheet({ first = false }: { first?: boolean }) {
  const profile = useData((s) => s.profile)
  const [checked, setChecked] = useState(false)
  const on = aiConsent(profile) === 'yes'
  const at = profile?.ai_consent_at ? new Date(profile.ai_consent_at) : null

  function answer(yes: boolean) {
    if (!first) closeSheet()
    void answerAiConsent(yes)
  }

  return (
    <div className="absolute inset-0 z-20">
      <div aria-hidden="true" className="absolute inset-0 bg-slate-900/50" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="consent-title"
        className="absolute inset-x-0 bottom-0 flex max-h-[96%] flex-col gap-3 overflow-y-auto rounded-t-3xl bg-white px-4 pt-4 pb-[max(18px,env(safe-area-inset-bottom))]"
      >
        <div className="flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-[14px] bg-indigo-50 text-indigo-600">
            <Sparkles size={22} />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <h2 id="consent-title" className="text-lg font-bold">{on ? 'การใช้ AI ช่วยจดรายการ' : 'ให้ AI ช่วยจดรายการไหม?'}</h2>
            <span className="text-xs leading-normal text-muted">
              {on ? 'ดูว่าข้อมูลอะไรถูกส่งออกไป หรือถอนความยินยอม' : 'เลือกได้ตามสะดวก ใช้งานจดรายจ่ายได้ทั้งสองแบบ เปลี่ยนใจได้ทุกเมื่อ'}
            </span>
          </div>
          {!first && (
            <button aria-label="ปิด" onClick={() => closeSheet()} className="grid size-10 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-700">
              <X size={18} />
            </button>
          )}
        </div>

        {on && at && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-[13px] font-semibold text-emerald-700">
            <span className="size-2 rounded-full bg-emerald-500" />
            เปิดใช้อยู่ · ยินยอมเมื่อ {shortDate(at)} {timeOf(at)}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1.5 rounded-[14px] border-[1.5px] border-indigo-200 bg-indigo-50/50 px-3 py-2.5">
            <span className="flex items-center gap-1.5 text-[13px] font-bold text-indigo-800">
              <Sparkles size={14} /> ใช้ AI
            </span>
            <Point icon={<Check size={13} className="text-indigo-600" />}>เข้าใจภาษาพูด จัดหมวดแม่นขึ้น</Point>
            <Point icon={<Check size={13} className="text-indigo-600" />}>กดค้างไมค์ พูดแทนพิมพ์ได้</Point>
          </div>
          <div className="flex flex-col gap-1.5 rounded-[14px] border border-slate-200 px-3 py-2.5">
            <span className="text-[13px] font-bold text-slate-700">โหมดพิมพ์</span>
            <Point icon={<Check size={13} className="text-emerald-700" />}>ไม่ส่งข้อมูลให้ AI</Point>
            <Point icon={<X size={13} className="text-slate-400" />}>แยกหมวดจากคำที่ตั้งไว้ ไม่มีไมค์</Point>
          </div>
        </div>

        <div className="flex flex-col gap-2 rounded-[14px] border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-700">
          <span className="text-[13px] font-bold text-slate-900">{on ? 'ข้อมูลอะไรถูกส่งออกไป' : 'ถ้ายอมรับ ข้อมูลอะไรจะถูกส่งออกไป'}</span>
          <span>
            <b>ส่งให้ Google (Gemini)</b> เสียงที่พูด ข้อความที่พิมพ์ (เฉพาะที่ระบบจับหมวดจากคำที่รู้จักเองไม่ได้) และชื่อกับคำจับหมวดที่คุณสร้างเอง
          </span>
          <span>
            <b>แอปไม่แนบ</b> ชื่อ อีเมล ข้อมูลบัตร และรูปสลิปของคุณไปด้วย
          </span>
          <span>
            Google อาจประมวลผลนอกประเทศไทย นำข้อมูลไปพัฒนาบริการ และ<b>อาจมีเจ้าหน้าที่อ่าน</b> จึงอย่าพิมพ์หรือพูดข้อมูลส่วนตัวหรือความลับ เช่น ชื่อคน เลขบัญชี เรื่องสุขภาพ
          </span>
          <span>
            ถอนความยินยอมได้ทุกเมื่อที่ปุ่ม <b className="text-indigo-700">AI</b> ในช่องพิมพ์ มีผลกับรายการถัดไปทันที
          </span>
          <button onClick={() => openSheet({ kind: 'privacy' })} className="self-start py-1 font-bold text-indigo-700 underline">
            อ่านนโยบายความเป็นส่วนตัวฉบับเต็ม
          </button>
        </div>

        {on ? (
          <>
            <button onClick={() => answer(false)} className="h-12 shrink-0 rounded-[14px] border border-rose-200 bg-rose-50 text-sm font-bold text-rose-700">
              ถอนความยินยอม · กลับไปโหมดพิมพ์
            </button>
            <button onClick={() => closeSheet()} className="h-[46px] shrink-0 rounded-[14px] border border-slate-300 text-sm font-semibold text-slate-700">
              ใช้ AI ต่อ
            </button>
          </>
        ) : (
          <>
            <button
              role="checkbox"
              aria-checked={checked}
              onClick={() => setChecked(!checked)}
              className={`flex items-start gap-2.5 rounded-xl border-[1.5px] px-3 py-2.5 text-left ${checked ? 'border-indigo-500 bg-indigo-50/50' : 'border-slate-300'}`}
            >
              <span className={`mt-px grid size-[22px] shrink-0 place-items-center rounded-md border-2 text-white ${checked ? 'border-indigo-600 bg-indigo-600' : 'border-slate-400'}`}>
                {checked && <Check size={14} strokeWidth={3.5} />}
              </span>
              <span className="text-[13px] leading-normal">ฉันอายุ 18 ปีขึ้นไป ได้อ่านและยินยอมให้ส่งข้อมูลข้างต้นไปประมวลผลกับ Google Gemini</span>
            </button>
            <button disabled={!checked} onClick={() => answer(true)} className="h-[50px] shrink-0 rounded-[14px] bg-indigo-600 text-[15px] font-bold text-white disabled:bg-slate-200 disabled:text-slate-500">
              ยอมรับและเปิดใช้ AI
            </button>
            <button onClick={() => (first ? answer(false) : closeSheet())} className="h-[46px] shrink-0 rounded-[14px] border border-slate-300 text-sm font-semibold text-slate-700">
              {first ? 'ไม่ยอมรับ · ใช้โหมดพิมพ์อย่างเดียว' : 'ยังไม่ตอนนี้'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function Point({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex gap-1.5 text-xs leading-snug text-slate-700">
      <span className="shrink-0 pt-px">{icon}</span>
      {children}
    </span>
  )
}
