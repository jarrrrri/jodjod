import type { Category } from '../types/database'

export const CATEGORY_STYLE: Record<Category, { label: string; fg: string; bg: string; pie: string }> = {
  อาหาร: { label: 'อาหาร', fg: '#B45309', bg: '#FEF3C7', pie: '#F59E0B' },
  เดินทาง: { label: 'เดินทาง', fg: '#0369A1', bg: '#E0F2FE', pie: '#0284C7' },
  ช้อปปิ้ง: { label: 'ช้อปปิ้ง', fg: '#BE185D', bg: '#FCE7F3', pie: '#DB2777' },
  บิล: { label: 'บิล/ค่าบริการ', fg: '#4338CA', bg: '#E0E7FF', pie: '#4338CA' },
  อื่นๆ: { label: 'อื่นๆ', fg: '#475569', bg: '#F1F5F9', pie: '#94A3B8' },
  รายรับ: { label: 'รายรับ', fg: '#047857', bg: '#ECFDF5', pie: '#10B981' },
  ชำระบัตรเครดิต: { label: 'ชำระบัตรเครดิต', fg: '#4338CA', bg: '#EEF2FF', pie: '#6366F1' },
}
