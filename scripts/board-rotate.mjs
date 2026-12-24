#!/usr/bin/env node
// Keeps .claude/team-board.md small: moves old entries to .claude/board-archive/<YYYY-MM-DD>.md.
// Kept: entries from the last 12 hours (--hours), and every entry of a branch still in play
// (open PR or existing worktree), so merge desk and auto-close still see reviewer verdicts
// and latest statuses. If the board is still over --max-lines, the oldest of the remaining
// entries (active branches excepted) move too. Runs from close-idle-sessions.mjs --auto (launchd, every 10 min).
//   node scripts/board-rotate.mjs [--hours 12] [--max-lines 800] [--dry]
// Aborts without changes if gh fails or the board changes while it works.
import { appendFileSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'

const args = process.argv.slice(2)
const hours = Number(args[args.indexOf('--hours') + 1]) || 12
const maxLines = Number(args[args.indexOf('--max-lines') + 1]) || 800
const dry = args.includes('--dry')

const sh = (cmd, a) => execFileSync(cmd, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
const repo = resolve(sh('git', ['rev-parse', '--path-format=absolute', '--git-common-dir']), '..')
const boardPath = join(repo, '.claude', 'team-board.md')
const archiveDir = join(repo, '.claude', 'board-archive')

let active
try {
  const prs = JSON.parse(sh('gh', ['pr', 'list', '--state', 'open', '--limit', '200', '--json', 'headRefName']))
  const wts = sh('git', ['-C', repo, 'worktree', 'list', '--porcelain'])
    .split('\n').filter((l) => l.startsWith('branch refs/heads/')).map((l) => l.slice(18))
  active = new Set([...prs.map((p) => p.headRefName), ...wts].filter((b) => b !== 'main'))
} catch { console.log('board-rotate: gh or git failed, skipped'); process.exit(0) }

const p2 = (n) => String(n).padStart(2, '0')
const d = new Date(Date.now() - hours * 3600e3)
const cutoff = `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}`

const text = readFileSync(boardPath, 'utf8')
const first = text.search(/^## /m)
if (first < 0) process.exit(0)
const header = text.slice(0, first)
const entries = text.slice(first).split(/^(?=## )/m)

const keep = [], moved = new Map()
for (const e of entries) {
  const head = e.split('\n')[0]
  const stamp = head.match(/^## (\d{4}-\d{2}-\d{2} \d{2}:\d{2})/)?.[1]
  const date = stamp?.slice(0, 10)
  const branch = head.split(' · ').pop().trim()
  if (!stamp || stamp >= cutoff || active.has(branch)) keep.push(e)
  else moved.set(date, (moved.get(date) || '') + e)
}
const lines = (s) => s.split('\n').length - 1
let total = lines(header) + keep.reduce((n, e) => n + lines(e), 0)
for (let i = 0; i < keep.length && total > maxLines; i++) {
  const head = keep[i].split('\n')[0]
  const date = head.match(/^## (\d{4}-\d{2}-\d{2}) /)?.[1]
  if (!date || active.has(head.split(' · ').pop().trim())) continue
  total -= lines(keep[i])
  moved.set(date, (moved.get(date) || '') + keep[i])
  keep.splice(i--, 1)
}
const count = [...moved.values()].reduce((n, s) => n + s.split(/^## /m).length - 1, 0)
if (!count) { console.log('board-rotate: nothing to move'); process.exit(0) }
if (dry) { console.log(`board-rotate: would move ${count} entries (${[...moved.keys()].join(', ')}), keep ${keep.length}`); process.exit(0) }

// Entries appended while we worked are kept; anything else changing means abort.
const now = readFileSync(boardPath, 'utf8')
if (!now.startsWith(text)) { console.log('board-rotate: board changed, skipped'); process.exit(0) }
const tmp = `${boardPath}.rotate-tmp`
writeFileSync(tmp, header + keep.join('').replace(/\n*$/, '\n') + now.slice(text.length))
mkdirSync(archiveDir, { recursive: true })
for (const [date, s] of moved) appendFileSync(join(archiveDir, `${date}.md`), s.replace(/\n*$/, '\n\n'))
renameSync(tmp, boardPath)
console.log(`board-rotate: moved ${count} entries to .claude/board-archive/, kept ${keep.length}`)
