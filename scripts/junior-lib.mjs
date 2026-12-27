// Pure helpers for scripts/junior.mjs: path rules, prompt building, parsing and applying edits.

// Files junior must never touch: money math, parsers, data store, auth, migrations, config, backlog.
// Test with matchesPath, never re.test: it also catches other spellings of the same file.
export const FORBIDDEN = [
  /^supabase\//,
  /^src\/lib\/calculators/,
  /^src\/lib\/statement\//,
  /parser/,
  /^src\/store\/data/,
  /^src\/features\/auth\//,
  /^src\/lib\/supabase/,
  /(^|\/)\.env/,
  /^package(-lock)?\.json$/,
  /^\.claude\//,
  /^\.github\//,
  /^\.git(\/|$)/, // a hook written here runs on the next commit; in a worktree .git is a file
  /^docs\/backlog(-done)?\.md$/,
]

// macOS opens package.json for "Package.json" and even for "pac\u212Aage.json" (Kelvin sign), so fold both away.
export const matchesPath = (patterns, p) => {
  const folded = p.normalize('NFKC').toLowerCase()
  return patterns.some((re) => re.test(folded))
}

// "./a//b/./c" -> "a/b/c". A leading "/" and any ".." stay, so the checks below can refuse them.
const normalizePath = (p) => (p.startsWith('/') ? '/' : '') + p.split('/').filter((s) => s && s !== '.').join('/')

export const MAX_EDIT_FILES = 3
export const MAX_CONTEXT_CHARS = 60_000
// A 7b model cannot find its place in a long file: above this, the caller must give a line range.
export const MAX_WHOLE_FILE_LINES = 150
export const RANGE_CONTEXT_LINES = 12

// "src/a.tsx:120-140" -> { path, start: 120, end: 140 }; "src/a.tsx" -> { path }. The path comes back normalized.
export function parseTarget(arg) {
  const m = arg.match(/^(.+):(\d+)-(\d+)$/)
  if (!m) return { path: normalizePath(arg) }
  const start = Number(m[2]), end = Number(m[3])
  return { path: normalizePath(m[1]), start, end }
}

export function checkPaths(paths) {
  if (paths.length === 0) return 'ต้องระบุไฟล์ที่ให้แก้อย่างน้อย 1 ไฟล์'
  if (paths.length > MAX_EDIT_FILES) return `แก้ได้ไม่เกิน ${MAX_EDIT_FILES} ไฟล์ต่องาน งานนี้ใหญ่เกิน junior`
  for (const t of paths) {
    const { path: p, start, end } = parseTarget(t)
    if (start !== undefined && (start < 1 || end < start)) return `ช่วงบรรทัดไม่ถูกต้อง: ${t}`
    if (!p || p.startsWith('/') || p.includes('..')) return `ใช้ path แบบ relative ในโปรเจกต์เท่านั้น: ${t}`
    if (matchesPath(FORBIDDEN, p)) return `ไฟล์นี้ห้ามส่ง junior: ${p}`
  }
  return null
}

// Reference files leave the machine too: refuse secrets, real statement data and paths outside the project.
const PRIVATE_REFS = [/(^|\/)\.env/, /^statement/, /^example data\//, /^\.claude\//, /\.pdf$/]

export function checkRefs(refs) {
  for (const r of refs) {
    const { path: p, start, end } = parseTarget(r ?? '')
    if (!p) return '--ref ต้องตามด้วยชื่อไฟล์'
    if (start !== undefined && (start < 1 || end < start)) return `ช่วงบรรทัดไม่ถูกต้อง: ${r}`
    if (p.startsWith('/') || p.split('/').includes('..')) return `ใช้ path แบบ relative ในโปรเจกต์เท่านั้น: ${p}`
    if (matchesPath(PRIVATE_REFS, p)) return `ไฟล์นี้ห้ามส่งเป็น --ref: ${p}`
  }
  return null
}

// Lines start..end (1-based, inclusive), or everything when there is no range.
export const sliceLines = (content, { start, end }) =>
  start === undefined ? content : content.split('\n').slice(start - 1, end).join('\n')

// Names a TS/JS file exports. Sent with a line range, which otherwise hides where a name is imported from.
export const exportsOf = (content) =>
  [...content.matchAll(/^export\s+(?:default\s+)?(?:async\s+)?(?:const|let|function|class|interface|type|enum)\s+(\w+)/gm)].map((m) => m[1])

export const SYSTEM_PROMPT = `You are a careful junior developer on a React + TypeScript + Tailwind + Zustand app (Vite, vitest + @testing-library/react).
UI text is Thai. Keep the existing code style, imports and naming. Make the smallest change that does the task. Do not refactor, rename or reformat unrelated code. Do not add dependencies. Import types with: import type { X } from '...' (tsc rejects a plain import of a type).

Reply ONLY with edit blocks, no explanation. Format, repeated as needed:

=== FILE: path/to/file.tsx
<<<<<<< SEARCH
exact lines copied from the current file
=======
replacement lines
>>>>>>> REPLACE

Rules:
- SEARCH must copy the current file exactly, including indentation, and match only one place. Keep it short: just the lines that change plus 1-2 lines around them.
- Only edit the files listed as editable.

For a file marked WHOLE FILE, do not use SEARCH/REPLACE. Reply with the complete file, keeping everything already in it that the task does not change:

=== FILE: path/to/file.test.ts
every line of the file
=== END

For an EDITABLE RANGE, do not use SEARCH/REPLACE. Reply with the whole new text of that range:

=== RANGE: path/to/file.tsx:START-END
every line of the range, changed where needed
=== END

Lines shown as CONTEXT are for reading only and must not be repeated in the range.`

// Added only when a test file is being written: the mistakes small models kept making in real runs.
export const TEST_RULES = `TEST FILE RULES:
- Import everything you use from 'vitest' (describe, it, expect, vi, ...). There are no globals.
- Import every type and function you use from the file that exports it (see "exports" of each reference), and nothing else: tsc fails on unused imports. Do not import React.
- Do not use @testing-library/jest-dom or its matchers (toBeInTheDocument, ...).
- Types must pass strict tsc.
Example:
import { describe, expect, it } from 'vitest'
import { double } from './double'

describe('double', () => {
  it.each([[1, 2], [0, 0]])('double(%s) is %s', (n, want) => {
    expect(double(n)).toBe(want)
  })
})
`

export const isTestFile = (path) => /\.test\.[mc]?[jt]sx?$/.test(path)

// New files and test files are answered as a whole file; other existing files only through SEARCH/REPLACE,
// so a weak model cannot drop code by leaving lines out.
export const wantsWholeFile = (path, original) => !original?.trim() || isTestFile(path)

const countTests = (text) => (text.match(/^\s*(it|test)\b[.(]/gm) ?? []).length

// Read a whole-file answer: "=== FILE:" + code, a fenced block, or one block with an empty SEARCH.
// Returns the file text, or null when the answer is something else (prose, a partial edit, cut off).
export function parseWholeFile(answer, path) {
  // qwen3.5 sometimes copies the format example from the prompt first, then writes the real file with no header.
  const text = answer.replace(/^\s*=== FILE:.*\nevery line of the file\n=== END[ \t]*\n/, '')
  if (text !== answer && !/^(=== FILE:|<<<<<<< SEARCH|```)/m.test(text)) {
    // Only code files: tsc and lint catch prose there, nothing would in .md or .json.
    if (!/\.m?[jt]sx?$/.test(path)) return null
    const code = text.replace(/^=== END[ \t]*$[\s\S]*/m, '').trim()
    return code === '' ? null : code + '\n'
  }
  const edits = parseEdits(text)
  if (edits.length > 0) {
    return edits.length === 1 && edits[0].path === path && edits[0].search.trim() === '' ? edits[0].replace + '\n' : null
  }
  if (/^(<<<<<<< SEARCH|>>>>>>> REPLACE)/m.test(text)) return null
  const heads = [...text.matchAll(/^=== FILE:\s*(.+?)\s*$/gm)]
  if (heads.length > 1 || (heads[0] && heads[0][1].replace(/^`|`$/g, '') !== path)) return null
  const body = heads[0] ? text.slice(heads[0].index + heads[0][0].length) : text
  const fences = [...body.matchAll(/^```\w*[ \t]*\n([\s\S]*?)^```[ \t]*$/gm)]
  if (fences.length > 1 || (!heads[0] && fences.length === 0)) return null
  const code = (fences[0]?.[1] ?? body.replace(/^```.*$/gm, '').replace(/^=== END[ \t]*$[\s\S]*/m, ''))
    .replace(/^=== END[ \t]*$/gm, '').trim()
  return code === '' || code === 'every line of the file' ? null : code + '\n'
}

// Error message when a whole-file answer would lose tests the file had before the run, else null.
export function lostTests(path, original, next) {
  const before = countTests(original ?? ''), after = countTests(next)
  return after < before ? `${path}: เทสต์เดิมหายไป (เดิม ${before} เหลือ ${after}) ต้องเก็บเทสต์เดิมไว้ครบ` : null
}

const SUSPECT = [
  [/@ts-(ignore|expect-error|nocheck)/, 'ปิดการตรวจ type'],
  [/\bas (any|never)\b|as unknown as/, 'บังคับ type'],
  [/\b(it|test|describe)\.(skip|only|todo|fails)\b/, 'ข้ามเทสต์หรือรันบางตัว'],
  [/(eslint|oxlint)-disable/, 'ปิด lint'],
]

// Things lint, tsc and vitest let through but a reviewer should look at. Only lines junior added are reported.
export function findWarnings(path, original, next) {
  const old = new Set((original ?? '').split('\n').map((l) => l.trim()))
  const lines = next.split('\n')
  const out = []
  lines.forEach((l, i) => {
    if (old.has(l.trim())) return
    for (const [re, why] of SUSPECT) if (re.test(l)) out.push(`${path}:${i + 1} ${why}: ${l.trim().slice(0, 100)}`)
  })
  if (isTestFile(path)) {
    const starts = lines.flatMap((l, i) => (/^\s*(it|test)\b[.(]/.test(l) ? [i] : []))
    starts.forEach((s, k) => {
      if (old.has(lines[s].trim()) || /\.todo\b/.test(lines[s])) return
      if (!/\bexpect\b/.test(lines.slice(s, starts[k + 1]).join('\n'))) out.push(`${path}:${s + 1} เทสต์ไม่มี expect: ${lines[s].trim().slice(0, 100)}`)
    })
  }
  return out
}

// What a reviewer needs from a new file: for tests, only the cases (imports and helpers are counted, not shown).
export function reviewText(path, content, max = 8000) {
  let lines = content.trimEnd().split('\n')
  let note = ''
  if (isTestFile(path)) {
    const first = lines.findIndex((l) => /^(describe|it|test)\b[.(]/.test(l))
    if (first > 0) {
      note = `(ไม่แสดงบรรทัด 1-${first}: import และ helper)\n`
      lines = lines.slice(first)
    }
    lines = lines.filter((l) => !/^\s*(\}\)?;?)?\s*$/.test(l))
  }
  const text = lines.join('\n')
  return note + (text.length <= max ? text : `${text.slice(0, max)}\n... ยาวเกิน อ่านที่เหลือใน ${path}`)
}

export function buildPrompt(task, editFiles, refFiles, feedback) {
  const parts = [`TASK:\n${task}\n`]
  if (editFiles.some((f) => isTestFile(f.path))) parts.push(TEST_RULES)
  for (const f of refFiles) parts.push(`--- REFERENCE (read only): ${f.path}\n${f.exports?.length ? `(${f.path.replace(/:\d+-\d+$/, '')} exports: ${f.exports.join(', ')})\n` : ''}${f.content}\n`)
  for (const f of editFiles) {
    if (f.start !== undefined) {
      const lines = f.content.split('\n')
      const from = Math.max(1, f.start - RANGE_CONTEXT_LINES)
      const to = Math.min(lines.length, f.end + RANGE_CONTEXT_LINES)
      parts.push(`--- CONTEXT before (read only): ${f.path}:${from}-${f.start - 1}\n${lines.slice(from - 1, f.start - 1).join('\n')}\n`)
      parts.push(`--- EDITABLE RANGE: ${f.path}:${f.start}-${f.end}\n${lines.slice(f.start - 1, f.end).join('\n')}\n`)
      parts.push(`--- CONTEXT after (read only): ${f.path}:${f.end + 1}-${to}\n${lines.slice(f.end, to).join('\n')}\n`)
      continue
    }
    const how = f.whole ? ' (WHOLE FILE)' : ''
    parts.push(f.content === null
      ? `--- EDITABLE${how} (new file, does not exist yet): ${f.path}\n`
      : `--- EDITABLE${how}: ${f.path}\n${f.content}\n`)
  }
  if (feedback) parts.push(`YOUR LAST ATTEMPT FAILED. The files above are the current state after your last edits. Fix this:\n${feedback}\n`)
  return parts.join('\n')
}

// Parse "=== FILE:" sections containing SEARCH/REPLACE blocks.
export function parseEdits(text) {
  const clean = text.replace(/^```[a-z]*\s*$/gim, '')
  const edits = []
  const fileRe = /^=== FILE:\s*(.+?)\s*$/gm
  const heads = [...clean.matchAll(fileRe)]
  heads.forEach((h, i) => {
    const body = clean.slice(h.index + h[0].length, i + 1 < heads.length ? heads[i + 1].index : undefined)
    const blockRe = /<<<<<<< SEARCH\n([\s\S]*?)\n?=======\n([\s\S]*?)\n?>>>>>>> REPLACE/g
    for (const m of body.matchAll(blockRe)) {
      edits.push({ path: h[1].replace(/^`|`$/g, ''), search: m[1], replace: m[2] })
    }
  })
  return edits
}

// Parse "=== RANGE: path:a-b" blocks: the whole new text of that line range.
export function parseRanges(text) {
  const clean = text.replace(/^```[a-z]*\s*$/gim, '')
  const out = []
  for (const m of clean.matchAll(/^=== RANGE:\s*`?(.+?):(\d+)-(\d+)`?\s*\n([\s\S]*?)^=== END\s*$/gm)) {
    out.push({ path: m[1], start: Number(m[2]), end: Number(m[3]), text: m[4].replace(/\n$/, '') })
  }
  return out
}

// Replace lines start..end (1-based, inclusive) with text. Returns the new content and range end.
export function applyRange(content, start, end, text) {
  const lines = content.split('\n')
  const next = text === '' ? [] : text.split('\n')
  lines.splice(start - 1, end - start + 1, ...next)
  return { content: lines.join('\n'), end: start + next.length - 1 }
}

// Apply one edit to content. Exact match first, then a match that ignores trailing spaces and
// indentation per line. Returns { content } or { error }.
export function applyEdit(content, edit) {
  if (content === null) {
    if (edit.search.trim() !== '') return { error: `${edit.path}: ไฟล์ยังไม่มี SEARCH ต้องว่าง` }
    return { content: edit.replace.endsWith('\n') ? edit.replace : edit.replace + '\n' }
  }
  if (edit.search.trim() === '') return { error: `${edit.path}: SEARCH ว่าง แต่ไฟล์มีอยู่แล้ว` }
  const exact = content.split(edit.search).length - 1
  if (exact === 1) return { content: content.replace(edit.search, () => edit.replace) }
  if (exact > 1) return { error: `${edit.path}: SEARCH ตรงหลายที่ (${exact}) ใส่บรรทัดรอบ ๆ เพิ่ม:\n${edit.search}` }

  const lines = content.split('\n')
  const want = edit.search.split('\n').map((l) => l.trim())
  const hits = []
  for (let i = 0; i + want.length <= lines.length; i++) {
    if (want.every((w, j) => lines[i + j].trim() === w)) hits.push(i)
  }
  if (hits.length !== 1) {
    return { error: `${edit.path}: หา SEARCH ไม่เจอ${hits.length > 1 ? 'แบบเดียว' : ''} ต้องคัดลอกจากไฟล์ตรงทุกตัวอักษร:\n${edit.search}` }
  }
  const i = hits[0]
  // Re-indent replacement by the difference between the file's and the model's first line.
  const fileIndent = lines[i].match(/^\s*/)[0]
  const modelIndent = edit.search.split('\n')[0].match(/^\s*/)[0]
  const replaced = edit.replace.split('\n').map((l) =>
    l.startsWith(modelIndent) ? fileIndent + l.slice(modelIndent.length) : l)
  lines.splice(i, want.length, ...replaced)
  return { content: lines.join('\n') }
}

// Keep the tail of long tool output so feedback and reports stay short.
export function tail(text, max = 3000) {
  const t = text.trim()
  return t.length <= max ? t : '...\n' + t.slice(-max)
}

// Read KEY=value lines from an env file's text. Ignores comments, blank lines and surrounding quotes.
export function parseEnv(text) {
  const out = {}
  for (const line of (text ?? '').split('\n')) {
    const m = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!m) continue
    out[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2')
  }
  return out
}

// Seconds from a Retry-After header, or null when missing or not a number.
export function retryAfterSecs(header) {
  const n = Number(header)
  return header != null && header !== '' && Number.isFinite(n) && n >= 0 ? n : null
}

// Reasoning models may wrap their thinking in <think>...</think> before the answer.
export function stripThink(text) {
  return text.replace(/<think>[\s\S]*?<\/think>\s*/g, '')
}

// From tsc output, keep only the errors in the given files (with their indented continuation lines).
// Returns the kept text, or null when no error is in those files.
export function tscErrorsFor(output, paths) {
  const want = new Set(paths.map((p) => p.replace(/^\.\//, '')))
  const kept = []
  let keep = false
  for (const line of (output ?? '').split('\n')) {
    const m = line.match(/^(.+?)\(\d+,\d+\): error /)
    if (m) keep = want.has(m[1].replace(/^\.\//, ''))
    else if (!/^\s/.test(line)) keep = false
    if (keep) kept.push(line)
  }
  return kept.length ? kept.join('\n') : null
}
