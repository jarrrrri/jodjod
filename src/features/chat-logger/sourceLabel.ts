import type { Transaction } from '../../types/database'

/** Why the items are in these categories, shown next to "บันทึกรายการแล้ว". */
export function sourceLabel(t: Pick<Transaction, 'type' | 'metadata'>) {
  if (t.type === 'CARD_BILL_PAYMENT') return 'จากการชำระบิล'
  if (t.type === 'TRANSFER') return 'ไม่นับเป็นรายจ่าย/รายรับ'
  if (t.metadata.loan_id) return 'บันทึกค่างวดสินเชื่อ'
  const { subscription_id, message_id, slip, ai, voice } = t.metadata
  if (subscription_id) return 'บันทึกอัตโนมัติจากรายการประจำ'
  // A slip saved from the attach sheet is a chat message too.
  if (slip) return 'จากสลิป'
  if (message_id) return voice ? 'จากเสียงพูด · AI จัดหมวด' : ai ? 'AI จัดหมวดให้' : 'จัดหมวดจากคำที่ระบบรู้จัก'
  return 'เพิ่มเอง'
}
