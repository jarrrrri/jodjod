#!/usr/bin/env node
// Claude Code hook. `ctx-guard.mjs pre` (PreToolUse) and `ctx-guard.mjs prompt` (UserPromptSubmit).
// Blocks whole-file reads over 300 lines, warns at 170k context, blocks new work at 200k.
// Works the same on every model, unlike CLAUDE_AUTOCOMPACT_PCT_OVERRIDE (a % of the model's window).
// Off switch: CTX_GUARD_OFF=1 in .claude/settings.local.json "env". See docs/TOKENS.md.
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ctxDecision, ctxFromTranscript, LIMITS, promptDecision, readDecision } from './ctx-guard-lib.mjs'

if (process.env.CTX_GUARD_OFF === '1') process.exit(0)

let input = {}
try { input = JSON.parse(readFileSync(0, 'utf8') || '{}') } catch { process.exit(0) }

function tail(path, bytes = 512 * 1024) {
  try {
    const fd = openSync(path, 'r')
    const size = fstatSync(fd).size
    const len = Math.min(size, bytes)
    const buf = Buffer.alloc(len)
    readSync(fd, buf, 0, len, size - len)
    closeSync(fd)
    return buf.toString('utf8')
  } catch { return '' }
}

function countLines(path) {
  try {
    if (!statSync(path).isFile() || statSync(path).size > 20 * 1024 * 1024) return null
    const s = readFileSync(path, 'utf8')
    return s.split('\n').length - (s.endsWith('\n') ? 1 : 0)
  } catch { return null }
}

const limits = {
  ...LIMITS,
  ...(process.env.CTX_GUARD_WARN ? { warn: Number(process.env.CTX_GUARD_WARN) } : {}),
  ...(process.env.CTX_GUARD_BLOCK ? { block: Number(process.env.CTX_GUARD_BLOCK) } : {}),
}
const ctx = input.transcript_path ? ctxFromTranscript(tail(input.transcript_path)) : null
const mode = process.argv[2]

if (mode === 'prompt') {
  const msg = promptDecision(ctx, input.prompt, limits)
  if (msg) process.stdout.write(msg + '\n') // UserPromptSubmit: stdout is added as context
  process.exit(0)
}

if (mode === 'pre') {
  const tool = input.tool_name
  const ti = input.tool_input ?? {}
  const readMsg = readDecision(tool, ti, input.cwd ?? process.cwd(), countLines, limits)
  if (readMsg) { process.stderr.write(readMsg + '\n'); process.exit(2) } // exit 2: block, stderr goes to Claude

  const d = ctxDecision(ctx, tool, ti, limits)
  if (d?.block) { process.stderr.write(d.message + '\n'); process.exit(2) }
  if (d) {
    // Warn once per session, not on every tool call.
    const mark = join(tmpdir(), `ctx-guard-warned-${String(input.session_id ?? 'x').replace(/[^\w-]/g, '')}`)
    if (!existsSync(mark)) {
      try { writeFileSync(mark, '') } catch { /* ignore */ }
      process.stdout.write(JSON.stringify({
        hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: d.message },
      }))
    }
  }
}
process.exit(0)
