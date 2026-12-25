import type { Data } from '../store/data'
import type { Account, CreditCard, Transaction } from '../types/database'
import { LOAN_TYPES } from './loans'
import { WALLET_KIND_LABEL } from './wallets'
import { makeZip } from './zip'

type Cell = string | number | boolean | null | undefined

/** One CSV field: quoted when needed, formula-injection guarded, booleans in Thai. */
function cell(v: Cell): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'boolean') return v ? 'ใช่' : 'ไม่ใช่'
  let s = String(v)
  if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = `'${s}`
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function buildCsv(headers: string[], rows: Cell[][]): string {
  return '﻿' + [headers, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n'
}

const pad = (n: number) => String(n).padStart(2, '0')
/** Bangkok has no DST: UTC+7 all year. Gregorian year. */
export function bkkDateTime(iso: string | null | undefined): string {
  if (!iso) return ''
  const t = new Date(iso).getTime()
  if (Number.isNaN(t)) return ''
  const d = new Date(t + 7 * 3600_000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}
export const bkkDate = (iso: string | null | undefined) => bkkDateTime(iso).slice(0, 10)
const dateOnly = (s: string | null | undefined) => (s ? s.slice(0, 10) : '')

const TYPE_LABEL: Record<string, string> = { INCOME: 'รายรับ', EXPENSE: 'รายจ่าย', CARD_BILL_PAYMENT: 'ชำระบัตรเครดิต', TRANSFER: 'โอนย้าย' }
const PAY_LABEL: Record<string, string> = { CASH_TRANSFER: 'เงินสด/โอน', CREDIT_CARD: 'บัตรเครดิต' }
const DIR = { in: 'รายรับ', out: 'รายจ่าย' }
const GOAL_STATUS: Record<string, string> = { active: 'กำลังทำ', done: 'สำเร็จ', ended: 'สิ้นสุด' }

function source(tx: Transaction): string {
  const m = tx.metadata ?? {}
  if (m.statement) return 'สเตทเมนต์'
  if (m.slip) return 'สลิป'
  if (m.voice) return 'เสียง'
  if (m.ai) return 'AI'
  if (m.subscription_id) return 'รายจ่ายประจำ'
  return 'บันทึกเอง'
}

export interface CsvFile {
  name: string
  headers: string[]
  rows: Cell[][]
}

export function buildExportFiles(d: Data): CsvFile[] {
  const allCards: CreditCard[] = [...d.cards, ...d.deletedCards]
  const cardName = (id: string | null | undefined) => allCards.find((c) => c.id === id)?.card_name ?? ''
  const walletName = (id: string | null | undefined) => d.accounts.find((a: Account) => a.id === id)?.name ?? ''
  const catName = (id: string | null | undefined, fallback?: string | null) => d.categories.find((c) => c.id === id)?.label ?? fallback ?? ''
  const groupNames = (c: CreditCard) =>
    c.limit_group ? allCards.filter((o) => o.limit_group === c.limit_group).map((o) => o.card_name).join('; ') : ''

  return [
    {
      name: 'รายการ.csv',
      headers: ['วันที่เวลา', 'ประเภท', 'หมวด', 'ชื่อรายการ', 'จำนวนเงิน', 'วิธีจ่าย', 'บัตร', 'กระเป๋า', 'กระเป๋าปลายทาง', 'แก้ไขแล้ว', 'ข้อความที่พิมพ์', 'ที่มา'],
      rows: d.transactions.map((t) => [
        bkkDateTime(t.tx_date),
        TYPE_LABEL[t.type] ?? t.type,
        catName(t.category_id, t.category),
        t.item_title,
        t.amount,
        PAY_LABEL[t.payment_method] ?? t.payment_method,
        cardName(t.card_id) || t.card_name_snapshot,
        walletName(t.account_id),
        walletName(t.to_account_id),
        t.is_edited,
        t.metadata?.message_text,
        source(t),
      ]),
    },
    {
      name: 'กระเป๋าเงิน.csv',
      headers: ['ชื่อ', 'ชนิด', 'ประเภท', 'สถาบัน', 'ยอดตั้งต้น', 'ยอดอัปเดตล่าสุด', 'บัญชีหลัก', 'แสดงในแชต', '4 ตัวท้ายบัญชี', 'เก็บถาวรเมื่อ'],
      rows: d.accounts.map((a) => [
        a.name,
        (WALLET_KIND_LABEL as Record<string, string>)[a.kind] ?? a.kind,
        a.type,
        a.institution,
        a.base_amount,
        bkkDateTime(a.value_updated_at),
        a.is_default,
        a.show_in_chat,
        a.account_last4,
        bkkDateTime(a.archived_at),
      ]),
    },
    {
      name: 'บัตรเครดิต.csv',
      headers: ['ธนาคาร', 'ชื่อบัตร', '4 ตัวท้าย', 'วงเงิน', 'ยอดยกมา', 'ดอกเบี้ย %', 'วันตัดรอบ', 'วันครบกำหนด', 'กลุ่มวงเงินร่วม', 'ยอดบิลล่าสุด', 'ขั้นต่ำ', 'วันที่บิล', 'ลบเมื่อ'],
      rows: allCards.map((c) => [
        c.bank_name, c.card_name, c.last_four_digits, c.credit_limit, c.initial_balance, c.interest_rate, c.statement_day, c.due_day,
        groupNames(c), c.bill_total, c.bill_minimum, dateOnly(c.bill_date), bkkDateTime(c.deleted_at),
      ]),
    },
    {
      name: 'ผ่อนชำระ.csv',
      headers: ['บัตร', 'ชื่อรายการ', 'ยอดรวม', 'ต่อเดือน', 'จำนวนงวด', 'ชำระแล้ว (งวด)'],
      rows: d.installments.map((i) => [cardName(i.card_id), i.item_name, i.total_amount, i.monthly_amount, i.total_months, i.paid_months]),
    },
    {
      name: 'สินเชื่อ.csv',
      headers: ['ชื่อ', 'ประเภท', 'ผู้ให้กู้', 'ยอดคงเหลือตั้งต้น', 'ต่อเดือน', 'วันครบกำหนด', 'ดอกเบี้ย %', 'จำนวนงวด', 'ชำระแล้ว (งวด)'],
      rows: d.loans.map((l) => [l.name, LOAN_TYPES.find((t) => t.id === l.type)?.label ?? l.type, l.lender, l.base_balance, l.monthly_amount, l.due_day, l.interest_rate, l.total_months, l.paid_months]),
    },
    {
      name: 'รายการประจำ.csv',
      headers: ['ชนิด', 'ชื่อ', 'จำนวนเงินต่อรอบ', 'วันที่เรียกเก็บ', 'ทุกกี่เดือน', 'บัตร', 'กระเป๋า', 'หมวด', 'บันทึกอัตโนมัติ', 'เปิดใช้งาน'],
      rows: d.subscriptions.map((s) => [DIR[s.kind], s.service_name, s.monthly_amount, s.billing_day, s.cycle_months, cardName(s.card_id), walletName(s.account_id), catName(s.category_id, s.category), s.auto_record, s.is_active]),
    },
    {
      name: 'เป้าหมาย.csv',
      headers: ['ชนิด', 'ชื่อ', 'ยอดเป้าหมาย', 'เดือนเป้าหมาย', 'กระเป๋า', 'วันเริ่ม', 'ยอดตอนเริ่ม', 'ต่อเดือน', 'สถานะ', 'สำเร็จเมื่อ'],
      rows: d.goals.map((g) => [g.kind === 'debt' ? 'ปลดหนี้' : 'ออม', g.name, g.target_amount, dateOnly(g.target_month), walletName(g.account_id), dateOnly(g.start_date), g.start_amount, g.monthly_amount, GOAL_STATUS[g.status] ?? g.status, bkkDateTime(g.completed_at)]),
    },
    {
      name: 'หมวดหมู่.csv',
      headers: ['ชื่อ', 'ชนิด', 'คำที่จัดเข้าหมวด'],
      rows: d.categories.map((c) => [c.label, DIR[c.kind], c.keywords.join('; ')]),
    },
    {
      name: 'โปรไฟล์.csv',
      headers: ['ชื่อที่แสดง', 'รายได้ต่อเดือน'],
      rows: [[d.profile?.display_name, d.profile?.monthly_income]],
    },
  ]
}

export const exportFileName = (now = new Date()) => `jodjai-export-${bkkDate(now.toISOString())}.zip`

export function buildExportZip(d: Data, now = new Date()): Uint8Array {
  const enc = new TextEncoder()
  return makeZip(buildExportFiles(d).map((f) => ({ name: f.name, data: enc.encode(buildCsv(f.headers, f.rows)) })), now)
}

export function downloadExport(d: Data) {
  const now = new Date()
  const blob = new Blob([buildExportZip(d, now) as BlobPart], { type: 'application/zip' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = exportFileName(now)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
