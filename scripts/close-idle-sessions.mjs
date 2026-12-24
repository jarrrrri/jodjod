#!/usr/bin/env node
// Lists idle Claude Code sessions of this repo and closes the ones you name.
//   node scripts/close-idle-sessions.mjs [--min-idle 30]       dry run: list candidates
//   node scripts/close-idle-sessions.mjs --kill <pid> [<pid>…]  SIGTERM those pids
//   node scripts/close-idle-sessions.mjs --auto [--dry]         close every candidate whose work is done
// --auto is what the launchd job runs (scripts/install-auto-close.sh). "Done" means:
// tree clean, HEAD already in origin/main (or the worktree is gone), and the branch's
// latest board entry is not started/handoff/blocked (board check skipped on main).
// Reads ~/.claude/sessions/<pid>.json (name, status, updatedAt, entrypoint, cwd).
// Never closes: this session (or its parents), busy sessions, sessions with a
// background Bash job still running (e.g. a dispatch worker), sessions outside
// this repo, sessions idle less than --min-idle minutes, "Merge desk*" sessions,
// Claude Desktop sessions (listed so the user closes them in the app).
// Closing loses nothing: files stay on disk and the transcript can be resumed.
import { appendFileSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const args = process.argv.slice(2)
const minIdle = Number(args[args.indexOf('--min-idle') + 1]) || 30
const killIdx = args.indexOf('--kill')
const killPids = killIdx >= 0 ? args.slice(killIdx + 1).map(Number).filter(Boolean) : null
const auto = args.includes('--auto')

const sh = (cmd, a, cwd) => {
  try { return execFileSync(cmd, a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return '' }
}
const alive = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }

// Repo root (main checkout) so sessions in any worktree count.
const common = sh('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'])
const repo = common ? resolve(common, '..') : process.cwd()
const boardPath = join(repo, '.claude', 'team-board.md')
if (auto) sh('git', ['fetch', '-q', 'origin', 'main'], repo)
// Archive old team-board entries (scripts/board-rotate.mjs, origin/main version like this script).
if (auto && !args.includes('--dry')) {
  const f = join(process.env.TMPDIR || '/tmp', 'board-rotate.mjs')
  try {
    writeFileSync(f, execFileSync('git', ['show', 'origin/main:scripts/board-rotate.mjs'], { cwd: repo }))
    console.log(sh('node', [f], repo))
  } catch {}
}

// A running Bash tool call (foreground or background) is a direct child shell
// sourcing a Claude shell snapshot. Closing the session would kill that job.
const ps = sh('ps', ['-Ao', 'ppid=,command='])
const hasJob = (pid) => ps.split('\n').some((l) => {
  const m = l.trim().match(/^(\d+)\s+(.*)$/)
  return m && Number(m[1]) === pid && /shell-snapshots\/snapshot-/.test(m[2])
})

// Latest Status: line of the branch's latest board entry ("## time · role · branch").
const boardStatus = (branch) => {
  let text = ''
  try { text = readFileSync(boardPath, 'utf8') } catch { return '' }
  const entries = text.split(/^## /m).filter((e) => {
    const head = e.split('\n')[0].split(' · ')
    return head[head.length - 1]?.trim() === branch
  })
  const last = entries[entries.length - 1] || ''
  const st = [...last.matchAll(/^Status:\s*(\S+)/gm)]
  return st.length ? st[st.length - 1][1].toLowerCase() : ''
}

// Why this session's work is not finished yet, or '' if it is done.
const notDone = (cwd) => {
  if (!existsSync(cwd)) return '' // worktree removed after merge
  const branch = sh('git', ['branch', '--show-current'], cwd)
  if (!branch) return 'no branch (detached?)'
  if (sh('git', ['status', '--short', '--untracked-files=no'], cwd)) return 'uncommitted changes'
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', 'HEAD', 'origin/main'], { cwd, stdio: 'ignore' })
  } catch { return 'commits not in origin/main' }
  if (branch !== 'main' && /^(started|handoff|blocked)/.test(boardStatus(branch))) return `board: ${boardStatus(branch)}`
  return ''
}

// This session and its parents: walk the ppid chain.
const mine = new Set()
for (let p = process.pid; p > 1 && !mine.has(p);) {
  mine.add(p)
  p = Number(sh('ps', ['-o', 'ppid=', '-p', String(p)])) || 0
}

const dir = join(homedir(), '.claude', 'sessions')
const now = Date.now()
const rows = []
for (const f of readdirSync(dir).filter((f) => /^\d+\.json$/.test(f))) {
  let s
  try { s = JSON.parse(readFileSync(join(dir, f), 'utf8')) } catch { continue }
  if (!s.pid || !alive(s.pid) || !s.cwd) continue
  if (!(s.cwd === repo || s.cwd.startsWith(repo + '/'))) continue
  const idleMin = Math.round((now - (s.statusUpdatedAt || s.updatedAt || now)) / 60000)
  let skip = ''
  if (mine.has(s.pid)) skip = 'this session'
  else if (s.status !== 'idle') skip = s.status || 'unknown status'
  else if (/^Merge desk/.test(s.name || '')) skip = 'merge desk'
  else if (idleMin < minIdle) skip = `idle ${idleMin}m < ${minIdle}m`
  else if (s.entrypoint === 'claude-desktop') skip = 'Desktop: close in app'
  else if (hasJob(s.pid)) skip = 'background job running'
  else if (auto) skip = notDone(s.cwd)
  const branch = sh('git', ['branch', '--show-current'], s.cwd)
  const dirty = sh('git', ['status', '--short', '--untracked-files=no'], s.cwd) ? 'dirty' : 'clean'
  rows.push({ pid: s.pid, name: s.name || '(unnamed)', idleMin, entry: s.entrypoint, branch, dirty, skip })
}
rows.sort((a, b) => b.idleMin - a.idleMin)

if (auto && args.includes('--dry')) {
  for (const r of rows) console.log(`  ${r.pid} · ${r.skip ? 'keep: ' + r.skip : 'WOULD CLOSE'} · ${r.idleMin}m · ${r.branch || '-'} · ${r.name}`)
  process.exit(0)
}

if (auto) {
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ')
  const closed = []
  for (const r of rows.filter((r) => !r.skip)) {
    try { process.kill(r.pid, 'SIGTERM'); closed.push(r) } catch {}
  }
  for (const r of closed) console.log(`${stamp} closed ${r.pid} · ${r.idleMin}m · ${r.branch || '-'} · ${r.name}`)
  if (closed.length) {
    try {
      appendFileSync(boardPath, `\n## ${stamp} · auto-close · main\nStatus: done\nTask: closed ${closed.length} idle sessions whose work is done: ${closed.map((r) => `${r.pid} ${r.name}`).join('; ')}\n`)
    } catch {}
  }
  process.exit(0)
}

if (!killPids) {
  const cand = rows.filter((r) => !r.skip)
  console.log(`Candidates (${cand.length}): pid · idle · branch · tree · name`)
  for (const r of cand) console.log(`  ${r.pid} · ${r.idleMin}m · ${r.branch || '-'} · ${r.dirty} · ${r.name}`)
  console.log(`Kept (${rows.length - cand.length}):`)
  for (const r of rows.filter((r) => r.skip)) console.log(`  ${r.pid} · ${r.skip} · ${r.name}`)
  process.exit(0)
}

// Kill only pids that are still candidates right now.
const ok = new Map(rows.filter((r) => !r.skip).map((r) => [r.pid, r]))
for (const pid of killPids) {
  const r = ok.get(pid)
  if (!r) { console.log(`skip ${pid}: not a candidate now`); continue }
  try { process.kill(pid, 'SIGTERM'); console.log(`closed ${pid} · ${r.name}`) } catch (e) { console.log(`fail ${pid}: ${e.code}`) }
}
