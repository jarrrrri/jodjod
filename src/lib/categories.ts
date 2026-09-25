import type { Category, ColorKey, IconKey, Kind } from './types'

export const PALETTE: Record<ColorKey, { bg: string; fg: string; bar: string; label: string }> = {
  orange: { bg: '#F6E3D3', fg: '#7A3D12', bar: '#B8642A', label: 'สีส้ม' },
  blue: { bg: '#DCE7F3', fg: '#1F4670', bar: '#3A6EA5', label: 'สีฟ้า' },
  purple: { bg: '#EEDFF0', fg: '#6B3374', bar: '#8A4B95', label: 'สีม่วง' },
  yellow: { bg: '#F3EBCB', fg: '#5E4C08', bar: '#9C8212', label: 'สีเหลือง' },
  green: { bg: '#E3EEE8', fg: '#1E5E47', bar: '#1E5E47', label: 'สีเขียว' },
  gray: { bg: '#EAE5DA', fg: '#5F5B52', bar: '#A29D90', label: 'สีเทา' },
}

export const PICKABLE_COLORS: ColorKey[] = ['orange', 'blue', 'purple', 'yellow', 'green']

export const OTHER_EXPENSE_ID = 'expense-other'
export const OTHER_INCOME_ID = 'income-other'

export const DEFAULT_CATEGORIES: Category[] = [
  {
    id: 'food',
    name: 'อาหาร',
    kind: 'expense',
    keywords: ['ข้าว', 'ก๋วยเตี๋ยว', 'grab food', 'อาหาร', 'หมูกระทะ', 'ส้มตำ', 'บะหมี่', 'ไก่', 'หมู', 'ขนม', 'มื้อ', 'ชาบู', 'ปิ้งย่าง', 'lineman', 'foodpanda', 'สุกี้', 'พิซซ่า', 'เบอร์เกอร์', 'kfc', 'mk', 'ผลไม้', 'กับข้าว', 'กาแฟ', 'ลาเต้', 'ชานม', 'ชาไข่มุก', 'อเมริกาโน่', 'starbucks', 'cafe amazon', 'อเมซอน', 'เครื่องดื่ม'],
    color: 'orange',
    icon: 'food',
    isDefault: true,
  },
  {
    id: 'transport',
    name: 'เดินทาง',
    kind: 'expense',
    keywords: ['แท็กซี่', 'taxi', 'bts', 'mrt', 'น้ำมัน', 'ค่ารถ', 'รถเมล์', 'grab', 'bolt', 'วิน', 'มอไซค์', 'ทางด่วน', 'ที่จอดรถ', 'เรือ', 'รถไฟ', 'ตั๋ว', 'ค่าเดินทาง'],
    color: 'blue',
    icon: 'car',
    isDefault: true,
  },
  {
    id: 'shopping',
    name: 'ช้อปปิ้ง',
    kind: 'expense',
    keywords: ['เสื้อ', 'กางเกง', 'รองเท้า', 'ของใช้', 'ออนไลน์', 'shopee', 'lazada', 'ช้อป', 'กระเป๋า', 'เซเว่น', '7-11', 'ห้าง', 'ซุปเปอร์', 'สบู่', 'แชมพู'],
    color: 'purple',
    icon: 'bag',
    isDefault: true,
  },
  {
    id: 'bills',
    name: 'บิล/ค่าน้ำไฟ',
    kind: 'expense',
    keywords: ['ค่าไฟ', 'ค่าน้ำ', 'ค่าเน็ต', 'ค่าโทรศัพท์', 'เน็ต', 'ค่าเช่า', 'ค่าห้อง', 'บิล', 'netflix', 'spotify', 'youtube', 'ประกัน', 'ผ่อน'],
    color: 'yellow',
    icon: 'bolt',
    isDefault: true,
  },
  {
    id: OTHER_EXPENSE_ID,
    name: 'อื่นๆ',
    kind: 'expense',
    keywords: [],
    color: 'gray',
    icon: 'tag',
    isDefault: true,
  },
  {
    id: 'salary',
    name: 'เงินเดือน',
    kind: 'income',
    keywords: ['เงินเดือน', 'salary', 'ค่าจ้าง', 'โบนัส'],
    color: 'green',
    icon: 'wallet',
    isDefault: true,
  },
  {
    id: 'side',
    name: 'รายได้เสริม',
    kind: 'income',
    keywords: ['ขายของ', 'ขาย', 'ฟรีแลนซ์', 'freelance', 'ค่าคอม', 'ทิป', 'ปันผล', 'ดอกเบี้ย'],
    color: 'blue',
    icon: 'coins',
    isDefault: true,
  },
  {
    id: 'refund',
    name: 'เงินคืน',
    kind: 'income',
    keywords: ['คืน', 'เงินคืน', 'cashback', 'refund', 'ทอน'],
    color: 'yellow',
    icon: 'refund',
    isDefault: true,
  },
  {
    id: OTHER_INCOME_ID,
    name: 'อื่นๆ',
    kind: 'income',
    keywords: [],
    color: 'gray',
    icon: 'tag',
    isDefault: true,
  },
]

export function otherCategoryId(kind: Kind) {
  return kind === 'expense' ? OTHER_EXPENSE_ID : OTHER_INCOME_ID
}

/** Picks an icon for a user-made category from its name. */
export function iconForName(name: string): IconKey {
  const n = name.toLowerCase()
  if (/คาเฟ่|กาแฟ|ชา|ลาเต้|coffee|cafe/.test(n)) return 'cup'
  if (/สัตว์|แมว|หมา|สุนัข|pet/.test(n)) return 'paw'
  if (/สุขภาพ|หมอ|ยา|ฟิตเนส|ยิม|health/.test(n)) return 'heart'
  if (/บ้าน|ห้อง|คอนโด|home/.test(n)) return 'home'
  if (/อาหาร|กิน|ข้าว/.test(n)) return 'food'
  if (/รถ|เดินทาง|เที่ยว/.test(n)) return 'car'
  if (/ช้อป|ของ|เสื้อ/.test(n)) return 'bag'
  return 'tag'
}

export function findCategory(categories: Category[], id: string): Category {
  return (
    categories.find((c) => c.id === id) ??
    categories.find((c) => c.id === OTHER_EXPENSE_ID) ??
    DEFAULT_CATEGORIES[0]
  )
}
