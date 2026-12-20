import { describe, expect, it } from 'vitest'
import { buildRequest, readAnswer, type UserCategory } from './parse.ts'

const own: UserCategory[] = [
  { id: 'pet', label: 'สัตว์เลี้ยง', kind: 'out', keywords: ['แมว'] },
  { id: 'job', label: 'ฟรีแลนซ์', kind: 'in', keywords: [] },
]
const answer = (items: unknown) => JSON.stringify({ transcript: ' ข้าว 40 ', items })

describe('readAnswer', () => {
  it('maps the user’s categories to what the app stores', () => {
    const items = ['สัตว์เลี้ยง', 'ฟรีแลนซ์', 'อาหาร', 'ไม่มีจริง'].map((category) => ({ title: 'x', amount: 1, category }))
    expect(readAnswer(answer(items), own).items.map((i) => [i.category, i.category_id])).toEqual([
      ['อื่นๆ', 'pet'], ['รายรับ', 'job'], ['อาหาร', null], ['อื่นๆ', null],
    ])
  })
  it('drops amounts that could not be saved', () => {
    const items = [0, -5, 'x', null, 1e12, 40.005].map((amount) => ({ title: '', amount, category: 'อาหาร' }))
    expect(readAnswer(answer(items), [])).toEqual({ transcript: 'ข้าว 40', items: [{ title: 'รายการ', amount: 40.01, category: 'อาหาร', category_id: null }] })
  })
  it('throws on anything that is not the JSON asked for', () => {
    expect(() => readAnswer('', [])).toThrow()
    expect(() => readAnswer('{}', [])).toThrow()
  })
})

it('offers the user’s categories to the model', () => {
  const request = buildRequest({ text: 'ข้าว 40' }, own)
  expect(request.generationConfig.responseSchema.properties.items.items.properties.category.enum).toContain('สัตว์เลี้ยง')
  expect(request.systemInstruction.parts[0].text).toContain('แมว')
})
