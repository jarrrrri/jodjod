#!/usr/bin/env node
// Status line: model · context size. Green < 100k, yellow < 150k, red from 150k.
// Red means: finish the task, then /clear or start a new session (CLAUDE.md "Token saving").
import { readFileSync, openSync, readSync, fstatSync, closeSync } from 'node:fs'

let input = {}
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}') } catch { /* empty */ }

function fromTranscript(path) {
  // Fallback for older Claude Code: last assistant usage in the transcript tail.
  try {
    const fd = openSync(path, 'r')
    const size = fstatSync(fd).size
    const len = Math.min(size, 512 * 1024)
    const buf = Buffer.alloc(len)
    readSync(fd, buf, 0, len, size - len)
    closeSync(fd)
    const lines = buf.toString('utf8').split('\n').reverse()
    for (const line of lines) {
      if (!line.includes('"usage"')) continue
      try {
        const u = JSON.parse(line)?.message?.usage
        if (u) return (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
      } catch { /* partial line */ }
    }
  } catch { /* no transcript yet */ }
  return null
}

const cw = input.context_window ?? {}
const u = cw.current_usage
let tokens = u ? (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0) : null
if (tokens == null && input.transcript_path) tokens = fromTranscript(input.transcript_path)

const model = input.model?.display_name ?? ''
if (tokens == null) {
  process.stdout.write(`${model} · ctx –`)
} else {
  const k = Math.round(tokens / 1000)
  const color = k >= 150 ? '\x1b[31m' : k >= 100 ? '\x1b[33m' : '\x1b[32m'
  const hint = k >= 150 ? ' · finish task, then /clear' : ''
  const pct = typeof cw.used_percentage === 'number' ? ` (${Math.round(cw.used_percentage)}%)` : ''
  process.stdout.write(`${model} · ${color}ctx ${k}k${pct}${hint}\x1b[0m`)
}
