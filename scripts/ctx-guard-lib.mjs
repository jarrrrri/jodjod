// Pure logic for scripts/ctx-guard.mjs (hooks). See docs/TOKENS.md "ctx-guard".
import { isAbsolute, resolve } from 'node:path'

export const LIMITS = { warn: 120_000, block: 150_000, ticket: 100_000, lines: 300 }

/** Context size of the last assistant turn in a transcript tail (JSONL text), or null. */
export function ctxFromTranscript(text) {
  const lines = text.split('\n')
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]
    if (!line.includes('"usage"')) continue
    try {
      const u = JSON.parse(line)?.message?.usage
      if (u) return (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
    } catch { /* partial first line of the tail */ }
  }
  return null
}

// Commands still allowed past the block limit: wrap up, write the board, open the PR.
const WRAP_UP = /^((git|gh|cd|date|echo|printf|tail|head|wc|ls|pwd|true|npm (test|run (lint|build|tokens)))\b|B(OARD)?=)/

/** Drop heredoc bodies so their lines are not taken for commands; the `<<` line stays. */
export function stripHeredocs(command) {
  const out = []
  let end = null
  for (const line of command.split('\n')) {
    if (end != null) { if (line.trim() === end) end = null; continue }
    out.push(line)
    const m = line.match(/<<-?\s*["']?(\w+)["']?/)
    if (m) end = m[1]
  }
  return out.join('\n')
}

/**
 * Split a shell command at top-level separators (newline ; && || and, with pipes, |),
 * never inside quotes or $( ... ). Heredoc bodies are dropped first.
 */
export function splitTop(command, pipes = false) {
  const src = stripHeredocs(command)
  const out = []
  let cur = ''
  let quote = null
  let depth = 0
  const push = () => { if (cur.trim()) out.push(cur.trim()); cur = '' }
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    const two = src.slice(i, i + 2)
    if (quote === "'") { if (c === "'") quote = null; cur += c; continue }
    if (c === '\\') { cur += two; i++; continue }
    if (two === '$(') { depth++; cur += two; i++; continue }
    if (quote === '"') { if (c === '"' && depth === 0) quote = null; else if (c === ')' && depth > 0) depth--; cur += c; continue }
    if (c === "'" || c === '"') { quote = c; cur += c; continue }
    if (depth > 0) { if (c === ')') depth--; cur += c; continue }
    if (two === '&&' || two === '||') { push(); i++; continue }
    if (c === '\n' || c === ';' || (pipes && c === '|')) { push(); continue }
    cur += c
  }
  push()
  return out
}

function segments(command) {
  return splitTop(command)
}

/** True if a Bash command only wraps up: git, gh, board appends, test/lint/build. */
export function isWrapUp(command) {
  return segments(command).every((seg) => {
    for (const part of splitTop(seg, true)) {
      if (/^cat\s+>>\s*"?\$\{?B(OARD)?\}?"?/.test(part)) continue
      if (/team-board\.md/.test(part) && /^(cat\s+>>|tail|grep|sed -n)/.test(part)) continue
      if (!WRAP_UP.test(part)) return false
    }
    return true
  })
}

/** Should a tool call be blocked or warned about at this context size? */
export function ctxDecision(ctx, tool, input, limits = LIMITS) {
  if (ctx == null) return null
  const k = Math.round(ctx / 1000)
  if (ctx >= limits.block) {
    if (tool === 'Bash' && isWrapUp(input?.command ?? '')) return null
    return {
      block: true,
      message: `ctx-guard: context is ${k}k (limit ${limits.block / 1000}k). Do not start new work. ` +
        'Only git, gh, npm test/lint/build and appending to the team board are allowed now. ' +
        'Write your board entry (done/handoff + next step), then stop and tell the user to /clear or start a new session.',
    }
  }
  if (ctx >= limits.warn) {
    return {
      block: false,
      message: `ctx-guard: context is ${k}k. Finish the current step, write the board, open the PR, then stop. ` +
        `Tool calls are blocked from ${limits.block / 1000}k.`,
    }
  }
  return null
}

const BINARY = /\.(png|jpe?g|gif|webp|pdf|ipynb)$/i

function shellWords(s) {
  return (s.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((w) => w.replace(/^["']|["']$/g, ''))
}

/**
 * Whole-file reads over the line limit. countLines(absPath) returns the line count or null.
 * Returns a block message or null.
 */
export function readDecision(tool, input, cwd, countLines, limits = LIMITS) {
  const max = limits.lines
  const tip = `Use grep -n to find the spot, then Read with offset/limit (max ${max} lines) or sed -n A,Bp.`
  if (tool === 'Read') {
    const p = input?.file_path
    if (!p || BINARY.test(p) || input.pages) return null
    if (input.limit != null) {
      return input.limit > max ? `ctx-guard: Read limit ${input.limit} is over ${max} lines. ${tip}` : null
    }
    const n = countLines(p)
    return n != null && n > max ? `ctx-guard: ${p} has ${n} lines; reading it whole is not allowed. ${tip}` : null
  }
  if (tool !== 'Bash') return null

  let dir = cwd
  for (const seg of segments(input?.command ?? '')) {
    const cd = seg.match(/^cd\s+(\S+)$/)
    if (cd) { dir = resolve(dir, cd[1].replace(/^["']|["']$/g, '')); continue }
    if (seg.includes('|') || seg.includes('<<')) continue // filtered output or heredoc
    const abs = (f) => (isAbsolute(f) ? f : resolve(dir, f))

    const cat = seg.match(/^cat\s+(.*)$/)
    if (cat && !/[<>]/.test(cat[1])) {
      const files = shellWords(cat[1]).filter((w) => !w.startsWith('-') && !w.includes('$'))
      let total = 0
      for (const f of files) total += countLines(abs(f)) ?? 0
      if (total > max) return `ctx-guard: cat of ${files.join(' ')} is ${total} lines (max ${max}). ${tip}`
      continue
    }

    const sed = seg.match(/^sed\s+-n\s+["']?(\d+),(\d+)p["']?\s+(.+)$/)
    if (sed) {
      const span = Number(sed[2]) - Number(sed[1]) + 1
      if (span > max) {
        const n = countLines(abs(shellWords(sed[3])[0]))
        if (n == null || Math.min(n, Number(sed[2])) - Number(sed[1]) + 1 > max) {
          return `ctx-guard: sed -n ${sed[1]},${sed[2]}p is ${span} lines (max ${max}). ${tip}`
        }
      }
    }
  }
  return null
}

/** Reminder for a prompt that hands a new ticket to a session that is already big. */
export function promptDecision(ctx, prompt, limits = LIMITS) {
  if (ctx == null || ctx < limits.ticket || !/\bJJ-\d+/.test(prompt ?? '')) return null
  return `ctx-guard: this session is already at ${Math.round(ctx / 1000)}k context. ` +
    'Do not take a new ticket here: run it in a fresh worker (scripts/dispatch.sh JJ-xx <branch>), ' +
    'or tell the user to /clear first (CLAUDE.md "Token saving").'
}
