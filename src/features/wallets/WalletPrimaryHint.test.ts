import { describe, expect, it } from 'vitest'
import { primaryHint } from './WalletFormModel'

const IS_DEFAULT = 'บัญชีนี้เป็นบัญชีหลักอยู่ ถ้าจะเปลี่ยน ให้ไปแก้ไขบัญชีอื่นแล้วติ๊กตั้งเป็นบัญชีหลักแทน'

describe('primaryHint (JJ-39)', () => {
  it('editing the default wallet, checked or not', () => {
    expect(primaryHint({ editingIsDefault: true, checked: true, defaultName: 'กสิกร' })).toBe(IS_DEFAULT)
    expect(primaryHint({ editingIsDefault: true, checked: false, defaultName: 'กสิกร' })).toBe(IS_DEFAULT)
  })
  it('checked, not saved yet', () => {
    expect(primaryHint({ editingIsDefault: false, checked: true, defaultName: 'เงินสด' })).toBe(
      'จะเปลี่ยนบัญชีหลักจาก “เงินสด” มาเป็นบัญชีนี้ ตอนจดในแชทจะเลือกบัญชีนี้ไว้ให้ก่อน',
    )
  })
  it('not checked', () => {
    expect(primaryHint({ editingIsDefault: false, checked: false, defaultName: 'เงินสด' })).toBe(
      'บัญชีหลักตอนนี้คือ “เงินสด” บัญชีหลักจะถูกเลือกไว้ก่อนตอนจดในแชท และขึ้นเป็นอันดับแรก',
    )
  })
})
