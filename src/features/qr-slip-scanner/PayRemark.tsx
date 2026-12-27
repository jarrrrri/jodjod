import { Info } from 'lucide-react'

/** The reminder to check the paying account on the slip summary. `many`: one note for a whole list. */
export function PayRemark({ card = false, many = false }: { card?: boolean; many?: boolean }) {
  const text = many ? 'เช็กอีกครั้งว่าแต่ละสลิปจ่ายถูกบัญชีหรือบัตรไหม แตะเพื่อเปลี่ยนได้' : `เช็กอีกครั้งว่าจ่ายจาก${card ? 'บัตร' : 'บัญชี'}นี้ใช่ไหม แตะเพื่อเปลี่ยนได้`
  return (
    <p role="note" className="flex items-start gap-2 rounded-xl bg-amber-50 p-2.5 text-xs leading-relaxed font-semibold text-amber-800">
      <Info size={15} aria-hidden="true" className="mt-px shrink-0" />
      <span className="min-w-0">{text}</span>
    </p>
  )
}
