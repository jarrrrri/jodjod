import { describe, expect, it } from 'vitest'
import {
  applyEdit, buildPrompt, checkPaths, lostTests, parseEdits, parseEnv, parseWholeFile, retryAfterSecs, stripThink, tail,
  wantsWholeFile,
} from './junior-lib.mjs'

describe('checkPaths', () => {
  it('accepts small UI files', () => {
    expect(checkPaths(['src/features/wallets/WalletList.tsx'])).toBeNull()
  })
  it.each([
    'supabase/migrations/0011_x.sql',
    'src/lib/calculators.ts',
    'src/lib/statement/cardx.ts',
    'src/lib/multiParser.ts',
    'src/store/data.ts',
    'src/features/auth/Account.tsx',
    '.env.local',
    'package.json',
  ])('refuses %s', (p) => {
    expect(checkPaths([p])).toMatch(/ห้ามส่ง junior/)
  })
  it('refuses no files, too many files and paths outside the project', () => {
    expect(checkPaths([])).toMatch(/อย่างน้อย/)
    expect(checkPaths(['a.ts', 'b.ts', 'c.ts', 'd.ts'])).toMatch(/ไม่เกิน/)
    expect(checkPaths(['../x.ts'])).toMatch(/relative/)
    expect(checkPaths(['/etc/x.ts'])).toMatch(/relative/)
  })
})

describe('parseEdits', () => {
  it('reads several blocks across files and ignores code fences', () => {
    const text = [
      '```',
      '=== FILE: src/a.tsx',
      '<<<<<<< SEARCH',
      'const a = 1',
      '=======',
      'const a = 2',
      '>>>>>>> REPLACE',
      '=== FILE: `src/b.ts`',
      '<<<<<<< SEARCH',
      '=======',
      'export const b = 1',
      '>>>>>>> REPLACE',
      '```',
    ].join('\n')
    expect(parseEdits(text)).toEqual([
      { path: 'src/a.tsx', search: 'const a = 1', replace: 'const a = 2' },
      { path: 'src/b.ts', search: '', replace: 'export const b = 1' },
    ])
  })
  it('returns nothing for prose', () => {
    expect(parseEdits('Sure! Here is the change.')).toEqual([])
  })
})

describe('parseWholeFile', () => {
  const p = 'src/a.test.ts'
  const code = "import { it } from 'vitest'\n\nit('a', () => {})"
  it.each([
    ['header and END', `=== FILE: ${p}\n${code}\n=== END`],
    ['header only', `=== FILE: ${p}\n${code}`],
    ['header and fence', `=== FILE: ${p}\n\`\`\`typescript\n${code}\n\`\`\``],
    ['fence around everything', `\`\`\`\n=== FILE: ${p}\n${code}\n=== END\n\`\`\``],
    ['prose and one fence', `Here it is:\n\`\`\`ts\n${code}\n\`\`\`\nDone.`],
    ['empty SEARCH block', `=== FILE: ${p}\n<<<<<<< SEARCH\n=======\n${code}\n>>>>>>> REPLACE`],
    ['prose after END', `=== FILE: ${p}\n${code}\n=== END\nHope this helps`],
  ])('reads %s', (_, reply) => {
    expect(parseWholeFile(reply, p)).toBe(code + '\n')
  })
  it.each([
    ['prose', 'Sure! Here is the change.'],
    ['another file', `=== FILE: src/b.ts\n${code}`],
    ['two files', `=== FILE: ${p}\n${code}\n=== FILE: src/b.ts\n${code}`],
    ['a partial edit', `=== FILE: ${p}\n<<<<<<< SEARCH\na\n=======\nb\n>>>>>>> REPLACE`],
    ['a block that was cut off', `=== FILE: ${p}\n<<<<<<< SEARCH\n=======\n${code}`],
    ['an empty file', `=== FILE: ${p}\n=== END`],
  ])('refuses %s', (_, reply) => {
    expect(parseWholeFile(reply, p)).toBeNull()
  })
})

describe('whole-file rules', () => {
  it('allows new, empty and test files but not existing source files', () => {
    expect(wantsWholeFile('src/a.ts', null)).toBe(true)
    expect(wantsWholeFile('src/a.ts', '\n')).toBe(true)
    expect(wantsWholeFile('src/a.test.tsx', 'x')).toBe(true)
    expect(wantsWholeFile('src/a.ts', 'x')).toBe(false)
  })
  it('refuses an answer that drops existing tests', () => {
    const two = "it('a', f)\n  it.each([])('b', f)\n"
    expect(lostTests('a.test.ts', two, "it('a', f)\n")).toMatch(/เดิม 2 เหลือ 1/)
    expect(lostTests('a.test.ts', two, two + "test('c', f)\n")).toBeNull()
    expect(lostTests('a.test.ts', null, "it('a', f)\n")).toBeNull()
  })
  it('marks whole files and adds the vitest rules only for test files', () => {
    const test = buildPrompt('t', [{ path: 'a.test.ts', content: null, whole: true }], [], null)
    expect(test).toContain('EDITABLE (WHOLE FILE) (new file, does not exist yet): a.test.ts')
    expect(test).toContain('TEST FILE RULES')
    expect(buildPrompt('t', [{ path: 'a.ts', content: 'A' }], [], null)).not.toContain('TEST FILE RULES')
  })
})

describe('applyEdit', () => {
  const file = 'function f() {\n  const x = 1\n  return x\n}\n'
  it('replaces an exact match', () => {
    const r = applyEdit(file, { path: 'f.ts', search: '  const x = 1', replace: '  const x = 2' })
    expect(r.content).toBe('function f() {\n  const x = 2\n  return x\n}\n')
  })
  it('matches when only indentation differs and keeps the file indentation', () => {
    const r = applyEdit(file, { path: 'f.ts', search: 'const x = 1\nreturn x', replace: 'const x = 3\nreturn x + 1' })
    expect(r.content).toBe('function f() {\n  const x = 3\n  return x + 1\n}\n')
  })
  it('does not treat $ in the replacement as a pattern', () => {
    const r = applyEdit(file, { path: 'f.ts', search: '  const x = 1', replace: "  const x = '$&'" })
    expect(r.content).toContain("const x = '$&'")
  })
  it('reports a missing or repeated SEARCH', () => {
    expect(applyEdit(file, { path: 'f.ts', search: 'nope', replace: '' }).error).toMatch(/หา SEARCH ไม่เจอ/)
    expect(applyEdit('a\na\n', { path: 'f.ts', search: 'a', replace: 'b' }).error).toMatch(/หลายที่/)
  })
  it('creates a new file only from an empty SEARCH', () => {
    expect(applyEdit(null, { path: 'n.ts', search: '', replace: 'x' }).content).toBe('x\n')
    expect(applyEdit(null, { path: 'n.ts', search: 'x', replace: 'y' }).error).toBeTruthy()
    expect(applyEdit(file, { path: 'f.ts', search: '', replace: 'y' }).error).toBeTruthy()
  })
})

describe('buildPrompt and tail', () => {
  it('lists editable, new and reference files and the last failure', () => {
    const p = buildPrompt('do it', [{ path: 'a.ts', content: 'A' }, { path: 'n.ts', content: null }],
      [{ path: 'r.ts', content: 'R' }], 'lint failed')
    expect(p).toContain('EDITABLE: a.ts\nA')
    expect(p).toContain('new file, does not exist yet): n.ts')
    expect(p).toContain('REFERENCE (read only): r.ts\nR')
    expect(p).toContain('lint failed')
  })
  it('keeps the end of long output', () => {
    expect(tail('abcdefgh', 3)).toBe('...\nfgh')
    expect(tail('  short  ')).toBe('short')
  })
})

describe('line ranges', () => {
  it('parses a file with or without a range', async () => {
    const { parseTarget } = await import('./junior-lib.mjs')
    expect(parseTarget('src/a.tsx:12-30')).toEqual({ path: 'src/a.tsx', start: 12, end: 30 })
    expect(parseTarget('src/a.tsx')).toEqual({ path: 'src/a.tsx' })
    expect(checkPaths(['src/a.tsx:30-12'])).toMatch(/ช่วงบรรทัด/)
    expect(checkPaths(['src/store/data.ts:1-5'])).toMatch(/ห้ามส่ง/)
  })
  it('reads RANGE blocks and replaces only that range, even when the line count changes', async () => {
    const { parseRanges, applyRange } = await import('./junior-lib.mjs')
    const [r] = parseRanges('```\n=== RANGE: src/a.tsx:2-3\nB1\nB2\nB3\n=== END\n```')
    expect(r).toEqual({ path: 'src/a.tsx', start: 2, end: 3, text: 'B1\nB2\nB3' })
    expect(applyRange('a\nb\nc\nd\n', 2, 3, r.text)).toEqual({ content: 'a\nB1\nB2\nB3\nd\n', end: 4 })
    expect(applyRange('a\nb\nc\n', 2, 2, '')).toEqual({ content: 'a\nc\n', end: 1 })
  })
  it('shows the range as editable and the lines around it as context', () => {
    const content = Array.from({ length: 40 }, (_, i) => `L${i + 1}`).join('\n')
    const p = buildPrompt('t', [{ path: 'a.tsx', start: 20, end: 21, content }], [], null)
    expect(p).toContain('EDITABLE RANGE: a.tsx:20-21\nL20\nL21\n')
    expect(p).toContain('CONTEXT before (read only): a.tsx:8-19\nL8\n')
    expect(p).toContain('CONTEXT after (read only): a.tsx:22-33\nL22\n')
    expect(p).not.toContain('EDITABLE: a.tsx')
  })
})

describe('parseEnv', () => {
  it('reads keys, skips comments and strips quotes', () => {
    expect(parseEnv('# c\nGROQ_API_KEY=abc\n\nexport GROQ_MODEL="m/x"\nBAD LINE\nA=\'q\'')).toEqual({
      GROQ_API_KEY: 'abc', GROQ_MODEL: 'm/x', A: 'q',
    })
  })
  it('handles missing text', () => {
    expect(parseEnv(null)).toEqual({})
  })
})

describe('retryAfterSecs', () => {
  it('parses seconds', () => {
    expect(retryAfterSecs('7')).toBe(7)
    expect(retryAfterSecs('0.5')).toBe(0.5)
  })
  it.each([null, undefined, '', 'Wed, 21 Oct 2026 07:28:00 GMT', '-1'])('returns null for %s', (h) => {
    expect(retryAfterSecs(h)).toBeNull()
  })
})

describe('stripThink', () => {
  it('removes think blocks', () => {
    expect(stripThink('<think>hmm\nok</think>\n=== FILE: a')).toBe('=== FILE: a')
  })
  it('leaves plain answers alone', () => {
    expect(stripThink('=== FILE: a')).toBe('=== FILE: a')
  })
})
