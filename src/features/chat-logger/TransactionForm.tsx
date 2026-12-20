import { useState, type FormEvent } from 'react'
import { Chip, ErrorNote, Field, FormButtons, moneyOnly } from '../../components/ui/controls'
import { CardSwatch, Sheet } from '../../components/ui/Sheet'
import { CATEGORY_STYLE } from '../../lib/categories'
import { baht, longDate, timeOf, toNumber } from '../../lib/format'
import { addTransaction, deleteTransaction, editPayment, editTransaction, useData } from '../../store/data'
import { closeSheet, openSheet } from '../../store/ui'
import { EXPENSE_CATEGORIES, INCOME_CATEGORY, type Category, type Transaction } from '../../types/database'

const CATEGORIES: Category[] = [...EXPENSE_CATEGORIES, INCOME_CATEGORY]

/** Adds a transaction on `date`, or edits `tx`. Used from the chat, the calendar and the cards tab. */
export function TransactionForm({ tx, date }: { tx?: Transaction; date: Date }) {
  const cards = useData((s) => s.cards)
  const isPayment = tx?.type === 'CARD_BILL_PAYMENT'
  const deletedCard = tx?.payment_method === 'CREDIT_CARD' && !tx.card_id
  const [title, setTitle] = useState(tx?.item_title ?? '')
  const [amount, setAmount] = useState(tx ? String(tx.amount) : '')
  const [time, setTime] = useState(timeOf(tx ? date : new Date()))
  const [category, setCategory] = useState<Category>(tx?.category ?? 'อาหาร')
  // undefined: keep paying with a card that was deleted.
  const [cardId, setCardId] = useState<string | null | undefined>(deletedCard ? undefined : (tx?.card_id ?? null))
  const [tried, setTried] = useState(false)

  const value = toNumber(amount)
  const valid = title.trim() !== '' && value > 0

  function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return setTried(true)
    const [h, m] = (time || '12:00').split(':').map(Number)
    const when = new Date(date)
    // Keep the seconds of an unchanged time, so chat order stays the same.
    if (h !== date.getHours() || m !== date.getMinutes()) when.setHours(h, m, 0, 0)
    const input = { title: title.trim(), amount: value, category, date: when, cardId }
    closeSheet()
    if (!tx) void addTransaction(input)
    else if (isPayment) void editPayment(tx.id, input)
    else void editTransaction(tx.id, input)
  }

  const remove =
    tx &&
    (() =>
      openSheet({
        kind: 'confirm',
        title: isPayment ? 'ยกเลิกการชำระนี้?' : `ลบรายการ “${tx.item_title}”?`,
        body: isPayment
          ? `ยอด ${baht(tx.amount)} จะกลับไปเป็นยอดที่ต้องชำระ และเงินสดคงเหลือจะเพิ่มคืน`
          : `ยอด ${baht(tx.amount)} จะถูกลบออกจากสรุปรายเดือนและยอดบัตร ลบแล้วกู้คืนไม่ได้`,
        yes: 'ลบเลย',
        closes: 1,
        onYes: () => void deleteTransaction(tx.id),
      }))

  return (
    <Sheet title={tx ? 'แก้ไขรายการ' : 'เพิ่มรายการ'} subtitle={longDate(date)}>
      <form noValidate onSubmit={save} className="flex flex-col gap-3.5">
        <Field label="ชื่อรายการ" placeholder="เช่น ข้าวมันไก่" value={title} onValue={setTitle} />
        <div className="grid grid-cols-2 gap-3">
          <Field label="จำนวนเงิน (บาท)" inputMode="decimal" placeholder="0" value={amount} onValue={(v) => setAmount(moneyOnly(v))} />
          <Field label="เวลา" type="time" value={time} onValue={setTime} />
        </div>
        {isPayment ? (
          <p className="rounded-xl bg-indigo-50 px-3 py-2.5 text-[13px] leading-relaxed text-indigo-800">
            ชำระบัตร {tx.card_name_snapshot} ด้วยโอน/เงินสด แก้ยอดแล้วยอดค้างของบัตรจะคำนวณใหม่ให้
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-slate-700">หมวด</span>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((c) => (
                  <Chip key={c} active={category === c} colors={CATEGORY_STYLE[c]} onClick={() => setCategory(c)}>
                    {CATEGORY_STYLE[c].label}
                  </Chip>
                ))}
              </div>
            </div>
            {category !== INCOME_CATEGORY && (
              <div className="flex flex-col gap-2">
                <span className="text-[13px] font-semibold text-slate-700">จ่ายด้วย</span>
                <div className="flex flex-wrap gap-2">
                  <Chip active={cardId === null} onClick={() => setCardId(null)}>
                    <CardSwatch color="#10B981" /> โอน/เงินสด
                  </Chip>
                  {cards.map((c) => (
                    <Chip key={c.id} active={cardId === c.id} onClick={() => setCardId(c.id)}>
                      <CardSwatch color={c.card_color} /> {c.card_name}
                    </Chip>
                  ))}
                  {deletedCard && (
                    <Chip active={cardId === undefined} onClick={() => setCardId(undefined)}>
                      <CardSwatch color="#94A3B8" /> {tx.card_name_snapshot} (ลบแล้ว)
                    </Chip>
                  )}
                </div>
              </div>
            )}
          </>
        )}
        {tried && !valid && <ErrorNote>กรุณากรอกชื่อรายการและจำนวนเงิน</ErrorNote>}
        <FormButtons saveLabel={tx ? 'บันทึกการแก้ไข' : 'เพิ่มรายการ'} onDelete={remove} />
      </form>
    </Sheet>
  )
}
