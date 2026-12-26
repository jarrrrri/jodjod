#!/usr/bin/env node
// CLI of scripts/pr-ready.sh. See pr-ready-lib.mjs.
import { execFileSync, spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { prReady } from './pr-ready-lib.mjs'

const a = process.argv.slice(2)
const pr = a[0]
const opt = (n) => { const i = a.indexOf(`--${n}`); return i < 0 ? null : a[i + 1] ?? null }
if (!/^\d+$/.test(pr ?? '')) { console.error('usage: pr-ready.sh <pr> [--board <file>] [--migration <file|none>] [--depends <none|#n>]'); process.exit(1) }

const g = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim()
const realBoard = join(g, '..', '.claude', 'team-board.md')
// --board redirects only the write; verdicts are still read from the real board too (the reviewer writes there).
const boardPath = opt('board') || realBoard
const readIf = (f) => (existsSync(f) ? readFileSync(f, 'utf8') : '')
const p = (n) => String(n).padStart(2, '0')
const io = {
  gh: (args) => { const r = spawnSync('gh', args, { encoding: 'utf8', maxBuffer: 64e6 }); return { stdout: r.stdout ?? '', stderr: r.error ? String(r.error) : r.stderr ?? '', status: r.status ?? 1 } },
  sleep, now: Date.now,
  readBoard: () => (boardPath === realBoard ? readIf(realBoard) : `${readIf(realBoard)}\n${readIf(boardPath)}`),
  appendBoard: (t) => appendFileSync(boardPath, t),
  stamp: () => { const d = new Date(); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}` },
}
const { code, out } = await prReady(io, { pr: Number(pr), migration: opt('migration'), depends: opt('depends') })
console.log(out.join('\n'))
process.exit(code)
