import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AttachSheet } from './AttachSheet'

const html = renderToStaticMarkup(<AttachSheet />)
const receipt = html.slice(html.indexOf('aria-disabled="true"'))

describe('AttachSheet receipt tile', () => {
  it('shows a disabled receipt tile with a coming-soon badge', () => {
    expect(receipt).toContain('ใบเสร็จ')
    expect(receipt).toContain('ยังใช้งานไม่ได้')
    expect(receipt).toContain('เร็วๆ นี้')
    expect(receipt).toContain('border-dashed')
  })

  it('keeps the receipt tile free of file inputs', () => {
    expect(html.match(/<input/g)).toHaveLength(1)
    expect(receipt).not.toContain('<input')
  })

  it('places slip and receipt side by side', () => {
    const grid = html.slice(html.indexOf('grid-cols-2'))
    expect(grid.indexOf('สลิปจากธนาคาร')).toBeLessThan(grid.indexOf('ใบเสร็จ'))
  })

  it('keeps the statement import button and slip input', () => {
    expect(html).toContain('นำเข้า Statement บัตรเครดิต')
    expect(html).toContain('aria-label="แนบสลิปจากธนาคาร เลือกรูปจากแกลเลอรี"')
  })
})
