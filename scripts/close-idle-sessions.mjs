#!/usr/bin/env node
// Lists idle Claude Code sessions of this repo and closes the ones you name.
//   node scripts/close-idle-sessions.mjs [--min-idle 30]       dry run: list candidates
//   node scripts/close-idle-sessions.mjs --kill <pid> [<pid>…]  SIGTERM those pids
// Reads ~/.claude/sessions/<pid>.json (name, status, updatedAt, entrypoint, cwd).
// Never closes: this session (or its parents), busy sessions, sessions outside
// this repo, sessions idle less than --min-idle minutes, "Merge desk*" sessions,
// Claude Desktop sessions (listed so the user closes them in the app).
// Closing loses nothing: files stay on disk and the transcript can be resumed.
import { readdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'

const args = process.argv.slice(2)
const minIdle = Number(args[args.indexOf('--min-idle') + 1]) || 30
const killIdx = args.indexOf('--kill')
const killPids = killIdx >= 0 ? args.slice(killIdx + 1).map(Number).filter(Boolean) : null

const sh = (cmd, a, cwd) => {
  try { return execFileSync(cmd, a, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return '' }
}
const alive = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }

// Repo root (main checkout) so sessions in any worktree count.
const common = sh('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'])
const repo = common ? resolve(common, '..') : process.cwd()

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
  const branch = sh('git', ['branch', '--show-current'], s.cwd)
  const dirty = sh('git', ['status', '--short', '--untracked-files=no'], s.cwd) ? 'dirty' : 'clean'
  rows.push({ pid: s.pid, name: s.name || '(unnamed)', idleMin, entry: s.entrypoint, branch, dirty, skip })
}
rows.sort((a, b) => b.idleMin - a.idleMin)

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
