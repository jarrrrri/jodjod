import { describe, expect, it } from 'vitest'
import { briefProblems, parseBrief, score, shortcuts } from './junior-brief.mjs'

const brief = (over = {}) => Object.entries({
  Edit: 'src/lib/dates.test.ts', Read: 'src/lib/dates.ts:1-40',
  Do: 'Create vitest tests for addDays(date, n): (1 Jan, 1) -> 2 Jan; (31 Jan, 1) -> 1 Feb; (1 Jan, 0) -> 1 Jan',
  "Don't": 'change dates.ts', 'Done when': '3 tests pass', ...over,
}).filter(([, v]) => v !== null).map(([k, v]) => `${k}: ${v}`).join('\n')
const run = (over, model) => briefProblems(brief(over), model, (p) => p !== 'src/lib/nope.ts').join('\n')

describe('briefProblems', () => {
  it('accepts a complete brief, on haiku or the sonnet retry', () => {
    expect(run()).toBe('')
    expect(run({}, 'sonnet')).toBe('')
  })
  it.each([
    ['a missing part', { "Don't": null }, 'missing part: "Don\'t:"'],
    ['a forbidden file', { Edit: 'src/lib/calculators.ts' }, 'calculators.ts'],
    ['money code', { Edit: 'src/lib/loans.ts' }, 'money or store code'],
    ['a forbidden file behind ./', { Edit: './package.json' }, 'package.json'],
    ['money code behind ./', { Edit: './src/lib/loans.ts' }, 'money or store code'],
    ['money code with // and a line range', { Edit: 'src//lib/loans.ts:1-5' }, 'money or store code'],
    ['money code in another case', { Edit: 'src/lib/BillingCycle.ts' }, 'money or store code'],
    ['the code under test behind ./', { Edit: 'src/lib/dates.test.ts, ./src/lib/dates.ts' }, 'move it to Read'],
    ['the code under test as an edit file', { Edit: 'src/lib/dates.test.ts, src/lib/dates.ts' }, 'move it to Read'],
    ['a Read file that is not there', { Read: 'src/lib/nope.ts' }, 'Read file not found'],
    ['tests without expected values', { Do: 'Create good vitest tests for every function in the dates file, covering the edge cases' }, 'at least 3 cases'],
    ['vague wording', { 'Done when': 'it works as discussed' }, 'vague wording'],
    ['a new file not called new', { Edit: 'src/lib/nope.ts', Do: 'Export a constant list named MONTHS holding the twelve Thai month names in order' }, 'does not exist'],
  ])('rejects %s', (_, over, message) => expect(run(over)).toContain(message))
  it('rejects opus', () => expect(run({}, 'opus')).toContain('leave model out'))
})

it('parseBrief keeps multi-line parts and tells Do, Don\'t and Done when apart', () => {
  expect(parseBrief("Do: a\nb\nDon’t: c\nDone when: d")).toEqual({ Do: 'a\nb', "Don't": 'c', 'Done when': 'd' })
})

it('shortcuts finds skipped tests, missing expects and disabled checks', () => {
  expect(shortcuts('a.test.ts', "it.skip('x', () => { expect(1).toBe(1) })")).toHaveLength(1)
  expect(shortcuts('a.test.ts', "it('x', () => {})")).toHaveLength(1)
  expect(shortcuts('a.ts', 'const x = y as any')).toHaveLength(1)
  expect(shortcuts('a.test.ts', "it('x', () => { expect(1).toBe(1) })")).toEqual([])
})

it('score counts each model on its own', () => {
  const c = (model, ok) => ({ event: 'check', model, ok })
  const rows = [{ event: 'start', model: 'haiku' }, c('haiku', true), c('haiku', false), c('sonnet', true), { event: 'start', model: 'qwen' }, c('qwen', true)]
  expect(score(rows)).toEqual({ sent: 1, checked: 2, passed: 1 })
  expect(score(rows, 'qwen')).toEqual({ sent: 1, checked: 1, passed: 1 })
})
