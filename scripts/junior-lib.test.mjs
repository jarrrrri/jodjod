import { describe, expect, it } from 'vitest'
import {
  applyEdit, buildPrompt, checkPaths, checkRefs, exportsOf, findWarnings, lostTests, parseEdits, parseEnv, parseWholeFile, retryAfterSecs,
  reviewText, sliceLines, stripThink, tail, tscErrorsFor,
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
    'docs/BACKLOG.md',
    'docs/BACKLOG-DONE.md',
    '.git',
    '.git/config',
    '.git/hooks/pre-commit',
    './.git/hooks/pre-commit',
    '.GIT/config',
    // other spellings of a protected file
    './package.json',
    '././package.json',
    './/package.json',
    'package.json/',
    './package.json:1-5',
    './supabase/x.sql',
    'supabase//x.sql',
    './.claude/settings.local.json',
    '.claude/./settings.json',
    'src/./store//data.ts',
    './docs/BACKLOG.md',
    'docs/./BACKLOG-DONE.md',
    // macOS file names ignore case
    'Package.json',
    'SUPABASE/x.sql',
    '.Claude/settings.json',
    'src/lib/Calculators.ts',
    'src/lib/multiPARSER.ts',
    '.ENV.local',
    'docs/backlog.md',
    'pac\u212Aage.json',
    '\u017Fupabase/x.sql',
  ])('refuses %s', (p) => {
    expect(checkPaths([p])).toMatch(/ห้ามส่ง junior/)
  })
  it.each(['./src/features/wallets/WalletList.tsx', 'src//features/./wallets/WalletList.tsx:3-9', 'docs/JUNIOR.md', 'docs/BACKLOG-notes.md', '.gitignore', '.gitattributes'])('accepts %s', (p) => {
    expect(checkPaths([p])).toBeNull()
  })
  it('refuses no files, too many files and paths outside the project', () => {
    expect(checkPaths([])).toMatch(/อย่างน้อย/)
    expect(checkPaths(['a.ts', 'b.ts', 'c.ts', 'd.ts'])).toMatch(/ไม่เกิน/)
    expect(checkPaths(['../x.ts'])).toMatch(/relative/)
    expect(checkPaths(['/etc/x.ts'])).toMatch(/relative/)
    expect(checkPaths(['//etc/x.ts'])).toMatch(/relative/)
    expect(checkPaths(['src/./../../x.ts'])).toMatch(/relative/)
    expect(checkPaths(['./'])).toMatch(/relative/)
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
  it('refuses text after a copied format example when no check would catch prose', () => {
    expect(parseWholeFile('=== FILE: docs/a.md\nevery line of the file\n=== END\nSorry, I cannot do this.', 'docs/a.md')).toBeNull()
  })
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
    ['copied format example, then bare code', `=== FILE: ${p}\nevery line of the file\n=== END\n\n${code}`],
    ['copied format example, then a normal answer', `=== FILE: ${p}\nevery line of the file\n=== END\n=== FILE: ${p}\n${code}\n=== END`],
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
    ['a format example in the middle of the file', `${code}\n=== FILE: ${p}\nevery line of the file\n=== END\n`],
    ['only the copied format example', `=== FILE: ${p}\nevery line of the file\n=== END\n`],
  ])('refuses %s', (_, reply) => {
    expect(parseWholeFile(reply, p)).toBeNull()
  })
})

describe('checkRefs and sliceLines', () => {
  it('accepts source, forbidden-to-edit files and ticket ranges', () => {
    expect(checkRefs(['src/lib/calculators.ts', 'docs/BACKLOG.md:10-20'])).toBeNull()
  })
  it.each(['.env.local', './.env.local', '.claude/team-board.md', 'statement/a.txt', 'example data/x.csv', 'docs/x.pdf',
    './/.env.local', '.claude//team-board.md', './statement/a.txt', '.ENV.local', 'Statement/a.txt', 'Example Data/x.csv', 'docs/x.PDF'])('refuses private %s', (r) => {
    expect(checkRefs([r])).toMatch(/ห้ามส่ง/)
  })
  it('refuses bad ranges, a missing name and paths outside the project', () => {
    expect(checkRefs(['a.md:9-3'])).toMatch(/ช่วงบรรทัด/)
    expect(checkRefs([undefined])).toMatch(/ชื่อไฟล์/)
    expect(checkRefs(['../x.ts'])).toMatch(/relative/)
    expect(checkRefs(['src/../../x.ts'])).toMatch(/relative/)
  })
  it('lists exports and shows them with a ranged reference', () => {
    const names = exportsOf('export type A = 1\ninterface B {}\nexport interface C {}\nexport async function d() {}\nexport const e = 1\n')
    expect(names).toEqual(['A', 'C', 'd', 'e'])
    const p = buildPrompt('t', [], [{ path: 'src/x.ts:3-4', content: 'L3', exports: names }], null)
    expect(p).toContain('REFERENCE (read only): src/x.ts:3-4\n(src/x.ts exports: A, C, d, e)\nL3\n')
  })
  it('cuts the range', () => {
    expect(sliceLines('a\nb\nc', { start: 2, end: 3 })).toBe('b\nc')
    expect(sliceLines('a\nb', {})).toBe('a\nb')
  })
})

describe('findWarnings', () => {
  it('reports only what junior added', () => {
    const old = '// @ts-ignore\nit.skip("old", f)'
    const next = `${old}\nconst a = b as any\nit.only('x', () => { expect(a).toBe(1) })`
    const w = findWarnings('a.test.ts', old, next)
    expect(w).toHaveLength(2)
    expect(w[0]).toMatch(/a\.test\.ts:3 บังคับ type/)
    expect(w[1]).toMatch(/:4 ข้ามเทสต์/)
  })
  it('reports tests without expect, in test files only', () => {
    const text = "it('a', () => {\n  run()\n})\nit.each([[1]])('b', (n) => {\n  expect(n).toBe(1)\n})\n"
    expect(findWarnings('a.test.ts', null, text)).toEqual([expect.stringMatching(/a\.test\.ts:1 เทสต์ไม่มี expect/)])
    expect(findWarnings('a.ts', null, text)).toEqual([])
  })
})

describe('reviewText', () => {
  const file = "import { it } from 'vitest'\nconst help = 1\n\ndescribe('d', () => {\n  it('a', () => {\n    expect(help).toBe(1)\n  })\n})\n"
  it('shows only the cases of a test file and says what is hidden', () => {
    expect(reviewText('a.test.ts', file)).toBe("(ไม่แสดงบรรทัด 1-3: import และ helper)\ndescribe('d', () => {\n  it('a', () => {\n    expect(help).toBe(1)")
  })
  it('shows other files in full, up to the limit', () => {
    expect(reviewText('a.ts', 'x\n\ny\n')).toBe('x\n\ny')
    expect(reviewText('a.ts', 'abcdef', 3)).toMatch(/^abc\n.*a\.ts$/)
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
    expect(parseTarget('./src//b/./a.tsx:12-30')).toEqual({ path: 'src/b/a.tsx', start: 12, end: 30 })
    expect(parseTarget('/etc//x')).toEqual({ path: '/etc/x' })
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

describe('tscErrorsFor', () => {
  const out = [
    "src/features/x/CardsTab.tsx(7,49): error TS6133: 'timeOf' is declared but its value is never read.",
    'src/features/x/Pay.test.tsx(3,1): error TS2322: Type A is not assignable to type B.',
    "  Property 'id' is missing.",
    './src/lib/y.ts(1,1): error TS2304: Cannot find name z.',
    'Found 3 errors.',
  ].join('\n')
  it('keeps only errors in the target files, with continuation lines', () => {
    expect(tscErrorsFor(out, ['src/features/x/Pay.test.tsx'])).toBe(
      "src/features/x/Pay.test.tsx(3,1): error TS2322: Type A is not assignable to type B.\n  Property 'id' is missing.",
    )
  })
  it('matches paths with or without ./', () => {
    expect(tscErrorsFor(out, ['./src/lib/y.ts'])).toBe('./src/lib/y.ts(1,1): error TS2304: Cannot find name z.')
  })
  it('returns null when every error is in another file', () => {
    expect(tscErrorsFor(out, ['src/features/x/Other.tsx'])).toBeNull()
    expect(tscErrorsFor('', ['a.ts'])).toBeNull()
  })
})
