import { describe, expect, it } from 'vitest'
import { cleanName, initialOf, shownName } from './displayName'

describe('initialOf', () => {
  it.each([
    ['เจ', 'จ'], ['ไอซ์', 'อ'], ['แนน', 'น'], ['โอ๊ต', 'อ'], ['ใหม่', 'ห'], ['ส้ม', 'ส'],
    ['mint', 'M'], ['Bee', 'B'], ['7up', '7'], ['😀 ส้ม', 'ส'],
    ['😀', '?'], ['', '?'], ['  ', '?'], ['เ', '?'],
  ])('%s → %s', (name, letter) => expect(initialOf(name)).toBe(letter))
})

describe('cleanName', () => {
  it.each([null, undefined, '', '   ', 'null', 'NULL', ' Null '])('takes %j as no name', (name) => expect(cleanName(name)).toBeNull())
  it('trims, and keeps names that only contain "null"', () => {
    expect(cleanName('  ส้ม ')).toBe('ส้ม')
    expect(cleanName('Nullan')).toBe('Nullan')
  })
})

describe('shownName', () => {
  it('uses the name, or else the email up to the @', () => {
    expect(shownName('ส้ม', 'demo@example.com')).toBe('ส้ม')
    expect(shownName('NULL', 'demo@example.com')).toBe('demo')
    expect(shownName(null, undefined)).toBe('')
  })
})
