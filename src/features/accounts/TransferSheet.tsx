import { useState, type FormEvent } from 'react'
import { ErrorNote } from '../../components/ui/controls'
import { MoneyField } from '../../components/ui/MoneyField'
import { Sheet } from '../../components/ui/Sheet'
import { accountBalance, accountStyle } from '../../lib/accounts'
import { round2 } from '../../lib/calculators'
import { baht, toNumber } from '../../lib/format'
import { transferEffect } from '../../lib/wallets'
import { useLeftToSpend } from '../chat-logger/billActions'
import { leftLabel } from '../chat-logger/billAsk'
import { recordTransfer, useData } from '../../store/data'
import { closeSheet } from '../../store/ui'
import type { Account } from '../../types/database'

const QUICK = [1000, 5000, 10000]

/** Records a deposit into (or purchase for) `account`, or a withdrawal (or sale) from it. */
export function TransferSheet({ account, direction }: { account: Account; direction: 'deposit' | 'withdraw' }) {
  const transactions = useData((s) => s.transactions)
  const accounts = useData((s) => s.accounts)
  const left = useLeftToSpend().value
  const [amountText, setAmount] = useState('')
  const [tried, setTried] = useState(false)
  const invest = account.kind === 'invest'
  const deposit = direction === 'deposit'
  const amount = toNumber(amountText) || 0
  const balance = accountBalance(account, transactions)
  const tooMuch = !deposit && amount > balance
  const valid = amount > 0 && !tooMuch
  const style = accountStyle(account.type)
  // JJ-130: "เหลือใช้ได้" as in the chat header, before → after this transfer.
  const leftAfter = round2(left + transferEffect(accounts, account, direction, amount))

  function save(e: FormEvent) {
    e.preventDefault()
    if (!valid) return setTried(true)
    closeSheet()
    void recordTransfer(account, direction, amount)
  }

  const title = deposit ? (invest ? 'ซื้อเพิ่ม' : 'ฝากเงิน') : invest ? 'ขาย / ถอนออก' : 'ถอนเงิน'
  return (
    <Sheet
      title={title}
      subtitle={
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="grid size-5 shrink-0 place-items-center rounded-md text-[11px] font-bold" style={{ color: style.fg, background: style.bg }}>
            {[...account.name][0]}
          </span>
          <span className="font-semibold text-slate-700">
            {account.name} · {account.type}
          </span>
        </span>
      }
    >
      <form noValidate onSubmit={save} className="flex flex-col gap-3.5">
        <MoneyField label="จำนวนเงิน (บาท)" autoFocus placeholder="0" value={amountText} onValue={setAmount} />
        <div className="flex gap-2">
          {QUICK.map((q) => (
            <button key={q} type="button" onClick={() => setAmount(String(q))} className="h-10 flex-1 rounded-xl border border-slate-200 bg-white text-[13px] font-semibold text-slate-700">
              {baht(q)}
            </button>
          ))}
        </div>
        {tried && !valid && <ErrorNote>{tooMuch ? `ถอนได้ไม่เกินยอดที่มี ${baht(balance)}` : 'ใส่จำนวนเงินมากกว่า 0'}</ErrorNote>}
        <div className="flex flex-col gap-2 rounded-[14px] border border-slate-200 px-3.5 py-3 text-[13px]">
          <div className="flex justify-between gap-3">
            <span className="text-muted">{invest ? 'มูลค่าพอร์ต' : 'ยอดในบัญชี'}</span>
            <span>
              {baht(balance)} → <b>{baht(Math.max(0, round2(balance + (deposit ? amount : -amount))))}</b>
            </span>
          </div>
          <div className="flex justify-between gap-3">
            <span className="text-muted">เหลือใช้ได้</span>
            <span>
              {leftLabel(left)} → <b className={leftAfter < 0 ? 'text-rose-700' : ''}>{leftLabel(leftAfter)}</b>
            </span>
          </div>
        </div>
        <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-xs leading-relaxed text-slate-600">
          {deposit
            ? invest
              ? 'บันทึกเป็นเงินต้นที่ลงเพิ่ม ไม่นับเป็นรายจ่าย แอปไม่คำนวณกำไร/ขาดทุน'
              : 'ไม่นับเป็นรายจ่าย เพราะเป็นเงินเก็บของคุณ แต่ทำให้เหลือใช้ได้ลดลง'
            : 'ไม่นับเป็นรายรับ เพราะเป็นเงินของคุณเอง แต่ทำให้เหลือใช้ได้เพิ่มขึ้น'}{' '}
          · แอปแค่บันทึก ไม่ได้โอนเงินจริง
        </p>
        <button type="submit" className={`h-[50px] rounded-[14px] text-[15px] font-semibold text-white ${deposit ? 'bg-teal-700' : 'bg-slate-700'}`}>
          {deposit ? (invest ? 'บันทึกการซื้อ' : 'บันทึกการฝาก') : invest ? 'บันทึกการขาย' : 'บันทึกการถอน'}
          {amount > 0 && ` ${baht(amount)}`}
        </button>
      </form>
    </Sheet>
  )
}
