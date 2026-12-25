import { Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Chip, ErrorNote, Field, FormButtons } from '../../components/ui/controls'
import { MoneyField } from '../../components/ui/MoneyField'
import { CardSwatch, Sheet } from '../../components/ui/Sheet'
import { categoryStyle, customRef, type CategoryRef } from '../../lib/categories'
import { atDayTime, baht, dateInput, longDate, shortDate, timeOf, toNumber } from '../../lib/format'
import { accountLabel, cardLabel, deletedCardName, GONE_NAME } from '../../lib/deletedLabel'
import { isLoanExtra } from '../../lib/loans'
import { walletColor, walletLabel, walletOf } from '../../lib/wallets'
import { addTransaction, deleteTransaction, editPayment, editTransaction, payBillFromSlip, useCardViews, useData } from '../../store/data'
import { closeSheet, openSheet, showToast } from '../../store/ui'
import { EXPENSE_CATEGORIES, INCOME_CATEGORY, type CustomCategory, type Transaction } from '../../types/database'
import type { Slip } from '../qr-slip-scanner/readSlip'
import { PayFromChips } from '../wallets/PayFromChips'
import { deletedWallet, methodInput, pickCard, pickedWalletId, pickWallet, resolveMethod, startMethod, walletChoices } from './payMethod'

const builtIn = (category: CategoryRef['category']): CategoryRef => ({ category, category_id: null })
const choices = (custom: CustomCategory[]): CategoryRef[] => [
  ...EXPENSE_CATEGORIES.map(builtIn),
  ...custom.filter((c) => c.kind === 'out').map(customRef),
  builtIn(INCOME_CATEGORY),
  ...custom.filter((c) => c.kind === 'in').map(customRef),
]

/** Adds a transaction on `date`, filled in from `slip` if there is one, or edits `tx`. Used from the chat, the calendar and the cards tab. */
export function TransactionForm({ tx, slip, date, cardId }: { tx?: Transaction; slip?: Slip; date: Date; cardId?: string }) {
  const cards = useCardViews()
  const custom = useData((s) => s.categories)
  const isPayment = tx?.type === 'CARD_BILL_PAYMENT'
  const isTransfer = tx?.type === 'TRANSFER'
  const loan = useData((s) => (tx?.metadata.loan_id ? (s.loans.find((l) => l.id === tx.metadata.loan_id) ?? null) : undefined))
  const isLoan = loan !== undefined
  const extra = !!tx && isLoanExtra(tx)
  const accounts = useData((s) => s.accounts)
  const deletedCards = useData((s) => s.deletedCards)
  const account = accounts.find((a) => a.id === tx?.account_id)
  // A move between wallets leaves `account_id`; deposits and withdrawals name only the one account.
  const move =
    tx && isTransfer && tx.metadata.transfer === 'wallet'
      ? { from: walletLabel(walletOf(tx, accounts)), to: walletLabel(accounts.find((a) => a.id === tx.to_account_id)) }
      : undefined
  const deletedCard = tx?.payment_method === 'CREDIT_CARD' && (!tx.card_id || !cards.some((c) => c.id === tx.card_id))
  const [title, setTitle] = useState(tx?.item_title ?? slip?.payee ?? '')
  const [amount, setAmount] = useState(String(tx?.amount ?? slip?.amount ?? ''))
  const [day, setDay] = useState(dateInput(date))
  const canPickDay = !!slip || !!tx
  const [time, setTime] = useState(timeOf(tx || slip ? date : new Date()))
  // A slip doesn't say what the money was for, so the user has to pick.
  const [picked, setPicked] = useState<CategoryRef | null>(tx ?? (slip ? null : builtIn('อาหาร')))
  // The category may be deleted from here, through "จัดการหมวด".
  const category = picked && { category: picked.category, category_id: custom.some((c) => c.id === picked.category_id) ? picked.category_id : null }
  const savedBefore = useData((s) => (slip?.ref ? s.transactions.find((t) => t.metadata.slip?.ref === slip.ref) : undefined))
  const unread = slip && [!slip.amount && 'จำนวนเงิน', !slip.date && 'วันที่', !slip.payee && 'ชื่อผู้รับ'].filter(Boolean)
  // The slip names the card by its last four digits; none means it was paid from a bank account.
  const byLastFour = (digits?: string) => (digits ? cards.find((c) => c.last_four_digits?.trim() === digits) : undefined)
  const payerCard = byLastFour(slip?.payerCard)
  const billCard = byLastFour(slip?.billCard)
  // Paying one's own card bill moves debt, it isn't spending.
  const [asPayment, setAsPayment] = useState(!!billCard)
  const paying = asPayment && billCard
  const [chosen, setMethod] = useState(() => startMethod(tx, payerCard?.id ?? cardId))
  const [tried, setTried] = useState(false)

  // A wallet or card deleted from another device while this form is open.
  const method = resolveMethod(chosen, tx, accounts, cards, payerCard?.id ?? cardId)
  const income = category?.category === INCOME_CATEGORY
  const wallets = walletChoices(accounts)
  const goneWallet = deletedWallet(tx, accounts)
  const walletId = income || method.cardId === null ? pickedWalletId(method, tx, accounts) : undefined

  // A bill is paid from a wallet, never by card.
  const payFrom = pickedWalletId(method, tx, accounts)

  const value = toNumber(amount)
  const valid = (title.trim() !== '' || !!(asPayment && billCard)) && value > 0 && day !== ''

  function save(e: FormEvent) {
    e.preventDefault()
    if (!valid || (!category && !paying)) return setTried(true)
    const when = atDayTime(date, day, time)
    // The row leaves the day it was opened from, so say where it went.
    const moved = (saved: boolean) => {
      if (saved && dateInput(when) !== dateInput(date)) showToast(`ย้ายไปวันที่ ${shortDate(when)} แล้ว`)
    }
    closeSheet()
    if (slip && paying) {
      void payBillFromSlip(billCard, value, when, slip.ref, payFrom).then((saved) => {
        if (saved) showToast(`บันทึกการชำระบัตร ${billCard.card_name} ${baht(value)} แล้ว`)
      })
      return
    }
    if (!category) return
    const input = { title: title.trim(), amount: value, ...category, date: when, ...methodInput(method, tx, accounts) }
    if (slip) {
      void addTransaction(input, { slip: { ref: slip.ref } }).then((saved) => {
        // An older slip lands further up the chat, out of view.
        if (saved) showToast(`บันทึก ${baht(value)} ลงวันที่ ${shortDate(when)} แล้ว`)
      })
    } else if (!tx) void addTransaction(input)
    else if (isPayment) void editPayment(tx.id, input).then(moved)
    // A transfer's wallets are not picked here, so they are left as they are.
    else if (isTransfer) void editPayment(tx.id, { ...input, walletId: undefined }).then(moved)
    // A loan payment keeps its loan and kind (JJ-142); an untouched wallet is left out of `input`.
    else if (isLoan) void editPayment(tx.id, input).then(moved)
    else void editTransaction(tx.id, input).then(moved)
  }

  const remove =
    tx &&
    (() =>
      openSheet({
        kind: 'confirm',
        title: isPayment ? 'ยกเลิกการชำระนี้?' : `ลบรายการ “${tx.item_title}”?`,
        body: isPayment
          ? `ยอด ${baht(tx.amount)} จะกลับไปเป็นยอดที่ต้องชำระ และเงินสดคงเหลือจะเพิ่มคืน`
          : isLoan
            ? extra
              ? `ยอดโปะนี้จะถูกลบ และเงินต้นคงเหลือของสินเชื่อจะคำนวณใหม่ ลบแล้วกู้คืนไม่ได้`
              : `ค่างวดนี้จะกลับไปเป็น “ยังไม่จ่าย” และเงินต้นคงเหลือของสินเชื่อจะคำนวณใหม่ ลบแล้วกู้คืนไม่ได้`
            : move
            ? `ยอดของ ${move.from} และ ${move.to} จะกลับไปเหมือนก่อนโอน ลบแล้วกู้คืนไม่ได้`
            : isTransfer
            ? `ยอดในบัญชีและเงินสดคงเหลือจะกลับไปเหมือนก่อน${tx.metadata.transfer === 'withdraw' ? 'ถอน' : 'ฝาก'} ลบแล้วกู้คืนไม่ได้`
            : `ยอด ${baht(tx.amount)} จะถูกลบออกจากสรุปรายเดือนและยอดบัตร ลบแล้วกู้คืนไม่ได้`,
        yes: 'ลบเลย',
        closes: 1,
        onYes: () => void deleteTransaction(tx.id),
      }))

  return (
    <Sheet title={tx ? 'แก้ไขรายการ' : slip ? 'เพิ่มจากสลิป' : 'เพิ่มรายการ'} subtitle={slip ? 'ตรวจให้ถูกต้องก่อนบันทึก' : longDate(date)}>
      <form noValidate onSubmit={save} className="flex flex-col gap-3.5">
        {savedBefore && (
          <ErrorNote>
            สลิปนี้บันทึกไปแล้ว: {savedBefore.item_title} {baht(savedBefore.amount)} วันที่ {shortDate(new Date(savedBefore.tx_date))}
          </ErrorNote>
        )}
        {unread && unread.length > 0 && (
          <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] leading-relaxed text-amber-800">อ่าน{unread.join(' ')}จากรูปไม่ได้ กรุณากรอกเอง</p>
        )}
        {slip?.payerCard && !payerCard && (
          <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] leading-relaxed text-amber-800">
            สลิปนี้จ่ายด้วยบัตรลงท้าย {slip.payerCard} ที่ยังไม่มีในแอป เลือกบัตรเองด้านล่าง หรือใส่เลข 4 ตัวท้ายในหน้าบัตรเพื่อให้เลือกให้อัตโนมัติ
          </p>
        )}
        {slip?.billCard && !billCard && (
          <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-[13px] leading-relaxed text-amber-800">
            สลิปนี้ชำระบัตรลงท้าย {slip.billCard} ที่ยังไม่มีในแอป ถ้าเป็นบัตรของคุณ ใส่เลข 4 ตัวท้ายในหน้าบัตรแล้วอ่านสลิปใหม่ จะบันทึกเป็นการชำระบัตรให้
          </p>
        )}
        {!paying && <Field label="ชื่อรายการ" placeholder="เช่น ข้าวมันไก่" value={title} onValue={setTitle} />}
        <div className="grid grid-cols-2 gap-3">
          <MoneyField label="จำนวนเงิน (บาท)" placeholder="0" value={amount} onValue={setAmount} />
          {canPickDay && <Field label="วันที่" type="date" value={day} onValue={setDay} />}
          <Field label="เวลา" type="time" value={time} onValue={setTime} />
        </div>
        {billCard && (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-semibold text-slate-700">บันทึกเป็น</span>
            <div className="flex flex-wrap gap-2">
              <Chip active={asPayment} onClick={() => setAsPayment(true)}>
                <CardSwatch color={billCard.card_color} /> ชำระบัตร {billCard.card_name}
              </Chip>
              <Chip active={!asPayment} onClick={() => setAsPayment(false)}>
                รายจ่าย
              </Chip>
            </div>
          </div>
        )}
        {paying ? (
          <>
            {/* A wallet hidden from the list may have been picked under "รายจ่าย": keep it in sight. */}
            <PayFromChips accounts={accounts} walletId={payFrom} onPick={(id) => setMethod(pickWallet(id))} savedId={payFrom} />
            <p className="rounded-xl bg-indigo-50 px-3 py-2.5 text-[13px] leading-relaxed text-indigo-800">
              โอนจากบัญชีไปชำระบัตร {billCard.card_name} ยอดค้างของบัตรจะลดลง และไม่นับเป็นรายจ่ายซ้ำ
            </p>
          </>
        ) : isPayment ? (
          <>
            <PayFromChips accounts={accounts} walletId={payFrom} onPick={(id) => setMethod(pickWallet(id))} savedId={tx.account_id} />
            <p className="rounded-xl bg-indigo-50 px-3 py-2.5 text-[13px] leading-relaxed text-indigo-800">
              ชำระบัตร {cardLabel(tx, cards, deletedCards)} แก้ยอด วันที่ หรือกระเป๋าที่จ่ายแล้ว ยอดค้างของบัตร งวดผ่อน และยอดในกระเป๋าจะคำนวณใหม่ให้
            </p>
          </>
        ) : isLoan ? (
          <>
            <PayFromChips accounts={accounts} walletId={payFrom} onPick={(id) => setMethod(pickWallet(id))} savedId={tx?.account_id} />
            <p className="rounded-xl bg-orange-50 px-3 py-2.5 text-[13px] leading-relaxed text-orange-900">
              {extra ? 'โปะ' : 'ค่างวด'} {loan?.name ?? 'สินเชื่อที่ลบแล้ว'} · นับเป็นการจ่ายหนี้ (“จ่ายหนี้ + เก็บ”){extra ? ' ไม่นับเป็นงวด' : ''} แก้ยอดหรือกระเป๋าที่จ่ายแล้ว เงินต้นคงเหลือและยอดในกระเป๋าจะคำนวณใหม่ให้
            </p>
          </>
        ) : move ? (
          <p className="rounded-xl bg-teal-50 px-3 py-2.5 text-[13px] leading-relaxed break-words text-teal-800">
            โอนจาก {move.from} ไป {move.to} · ไม่นับเป็นรายรับ/รายจ่าย แก้ยอดแล้วยอดของทั้งสองกระเป๋าจะคำนวณใหม่ให้
          </p>
        ) : isTransfer ? (
          <p className="rounded-xl bg-teal-50 px-3 py-2.5 text-[13px] leading-relaxed text-teal-800">
            {tx.metadata.transfer === 'withdraw' ? 'ถอนจาก' : 'ฝากเข้า'} {accountLabel(account)} · ไม่นับเป็นรายจ่าย/รายรับ แก้ยอดแล้วยอดในบัญชีและเงินสดคงเหลือจะคำนวณใหม่ให้
          </p>
        ) : (
          <>
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[13px] font-semibold text-slate-700">หมวด</span>
                <button type="button" onClick={() => openSheet({ kind: 'categories' })} className="-my-1.5 h-8 px-1 text-xs font-bold text-indigo-700">
                  จัดการหมวด
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {choices(custom).map((c) => {
                  const style = categoryStyle(c, custom)
                  return (
                    <Chip key={c.category_id ?? c.category} active={category?.category === c.category && category.category_id === c.category_id} colors={style} onClick={() => setPicked(c)}>
                      {style.label}
                    </Chip>
                  )
                })}
                <button
                  type="button"
                  onClick={() => {
                    const type = income ? 'in' : 'out'
                    openSheet({
                      kind: 'categoryForm',
                      type,
                      onCreated: (id) => {
                        const made = useData.getState().categories.find((c) => c.id === id)
                        if (made) setPicked(customRef(made))
                      },
                    })
                  }}
                  className="flex h-[38px] items-center gap-1 rounded-full border-[1.5px] border-dashed border-slate-400 px-3 text-[13px] font-semibold text-slate-700"
                >
                  <Plus size={14} /> หมวดใหม่
                </button>
              </div>
            </div>
            <div role="group" aria-label={income ? 'เข้ากระเป๋า' : 'จ่ายด้วย'} className="flex flex-col gap-2">
              <span className="text-[13px] font-semibold text-slate-700">{income ? 'เข้ากระเป๋า' : 'จ่ายด้วย'}</span>
              <div className="flex flex-wrap gap-2">
                {wallets.map((w) => (
                  <Chip key={w.id} active={walletId === w.id} onClick={() => setMethod(pickWallet(w.id))}>
                    <WalletDot color={walletColor(w).fg} />
                    <span className="min-w-0 truncate">{w.name}</span>
                  </Chip>
                ))}
                {!wallets.length && (
                  // Wallets not loaded: the default wallet, as in the chat.
                  <Chip active={walletId === null} onClick={() => setMethod(pickCard(null))}>
                    <WalletDot color="#10B981" /> โอน/เงินสด
                  </Chip>
                )}
                {goneWallet && (
                  <Chip active={walletId === goneWallet.id} onClick={() => setMethod(pickWallet(goneWallet.id))}>
                    <WalletDot color="#94A3B8" />
                    <span className="min-w-0 truncate">{goneWallet.account?.name ?? walletLabel(undefined)}</span>
                    {goneWallet.account && <span className="shrink-0"> (ลบแล้ว)</span>}
                  </Chip>
                )}
                {!income &&
                  cards.map((c) => (
                    <Chip key={c.id} active={method.cardId === c.id} onClick={() => setMethod(pickCard(c.id))}>
                      <CardSwatch color={c.card_color} /> <span className="min-w-0 truncate">{c.card_name}</span>
                    </Chip>
                  ))}
                {/* JJ-82: the deleted card shows only as the current value; once switched away it is not offered again. */}
                {!income && deletedCard && method.cardId === undefined && (
                  <Chip active onClick={() => setMethod(pickCard(undefined))}>
                    <CardSwatch color="#94A3B8" />{' '}
                    {deletedCardName(tx, deletedCards) ? (
                      <>
                        <span className="min-w-0 truncate">{deletedCardName(tx, deletedCards)}</span> <span className="shrink-0">(ลบแล้ว)</span>
                      </>
                    ) : (
                      <span className="min-w-0 truncate">{GONE_NAME.card}</span>
                    )}
                  </Chip>
                )}
              </div>
            </div>
          </>
        )}
        {tried && !valid && <ErrorNote>กรุณากรอกชื่อรายการ{canPickDay ? ' จำนวนเงิน และวันที่' : 'และจำนวนเงิน'}</ErrorNote>}
        {tried && valid && !category && !paying && <ErrorNote>กรุณาเลือกหมวด</ErrorNote>}
        <FormButtons saveLabel={tx ? 'บันทึกการแก้ไข' : paying ? 'บันทึกการชำระ' : 'เพิ่มรายการ'} onDelete={remove} />
      </form>
    </Sheet>
  )
}

const WalletDot = ({ color }: { color: string }) => <span className="size-[9px] shrink-0 rounded-full" style={{ backgroundColor: color }} />
