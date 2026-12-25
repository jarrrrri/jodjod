#!/usr/bin/env node
// Merge queue for the merge desk: checks, updates, merges, cleans up, waits for the deploy and
// writes the board in one command, so no model turn is spent on routine steps.
//   node scripts/merge-queue.mjs plan                                 read-only: every open PR and why
//   node scripts/merge-queue.mjs run --approve 12:<sha>,13:<sha>      merge these at these commits
//   node scripts/merge-queue.mjs auto [--hours 8] [--poll 120]        standing approval: merge what is
//        ready, keep watching, exit only when someone must look (run in the background)
//   node scripts/merge-queue.mjs stop                                 end a running queue
// The user's answers to holds, remembered for that commit: --migration-ok 12:<sha> (it ran on Supabase),
// --rules-ok 12:<sha> (.claude, CLAUDE.md, .github, merge scripts), --verdict-ok 12:<sha> (review waived).
// Exit: 0 done or stopped · 1 usage or tool error · 2 deploy failed · 3 someone must look.
import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { createQueue, Stop } from './merge-queue-engine.mjs'
import { parseApprovals, parseBoard } from './merge-queue-lib.mjs'

const [cmd, ...args] = process.argv.slice(2)
const opt = (name) => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args[i + 1] ?? '' }
const die = (m) => { console.error(m); process.exit(1) }
if (!['plan', 'run', 'auto', 'stop'].includes(cmd)) die('usage: merge-queue.mjs plan | run --approve <pr>:<sha>,... | auto | stop')

const gitDir = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim()
const repo = resolve(gitDir, '..')
const boardPath = join(repo, '.claude', 'team-board.md')
const dir = join(gitDir, 'merge-queue')
const [statePath, lockPath, stopPath] = ['state.json', 'lock', 'stop'].map((f) => join(dir, f))
mkdirSync(dir, { recursive: true })

const read = (f) => { try { return readFileSync(f, 'utf8').trim() } catch { return '' } }
const alive = (pid) => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }
const holder = () => { const pid = Number(read(lockPath)); return pid && alive(pid) ? pid : null }
const load = () => { try { return { oks: [], told: [], ...JSON.parse(read(statePath)) } } catch { return { oks: [], told: [] } } }
const save = (s) => { writeFileSync(`${statePath}.tmp`, JSON.stringify(s)); renameSync(`${statePath}.tmp`, statePath) }

if (cmd === 'stop') {
  const pid = holder()
  if (!pid) { console.log('no queue is running'); process.exit(0) }
  writeFileSync(stopPath, String(pid))
  console.log(`queue ${pid} stops before its next step`)
  process.exit(0)
}

const parent = process.ppid
const io = {
  sh: (c, a) => execFileSync(c.startsWith('scripts/') ? join(repo, c) : c, a, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000, maxBuffer: 64e6 }),
  sleep, now: Date.now, log: (l) => console.log(`${stamp().slice(11)} ${l}`),
  readBoard: () => readFileSync(boardPath, 'utf8'),
  appendBoard: (t) => appendFileSync(boardPath, t),
  load, save,
  // Also ends when the session that started it is gone: its standing approval ends with it.
  stopped: () => read(stopPath) === String(process.pid) || process.ppid !== parent,
}
function stamp() {
  const d = new Date(), p = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}
const board = (status, lines) => io.appendBoard(`\n## ${stamp()} · merge · main\nStatus: ${status}\n${lines.join('\n')}\n`)
const queue = createQueue(io)
const line = (p) => `#${p.number}:${p.headRefOid.slice(0, 10)} ${p.state.toUpperCase()} ${p.title}${p.reasons.length ? ` | ${p.reasons.join('; ')}` : ''}`

const given = []
for (const kind of ['migration', 'rules', 'verdict']) {
  const v = opt(`${kind}-ok`)
  if (v != null) try { given.push(...parseApprovals(v).map((a) => ({ kind, ...a }))) } catch (e) { die(e.message) }
}

if (cmd === 'plan') {
  const prs = queue.gather()
  for (const p of prs) {
    console.log(line(p))
    const paths = new Set(p.changes.map((c) => c.path))
    const clash = prs.filter((q) => q !== p && q.changes.some((c) => paths.has(c.path))).map((q) => `#${q.number}`)
    if (clash.length) console.log(`   shares files with ${clash.join(', ')}`)
  }
  if (!prs.length) console.log('no open PRs')
  process.exit(0)
}

let approved = null
if (cmd === 'run') {
  try { approved = parseApprovals(opt('approve') ?? '') } catch (e) { die(e.message) }
  if (!approved.length) die('run needs --approve <pr>:<head sha>,... (from `plan`, after the user said yes)')
}

// One queue at a time. A stopping queue gets a moment to leave.
for (let i = 0; holder() && read(stopPath) && i < 60; i++) await sleep(2_000)
if (holder()) die(`another queue is running (pid ${holder()})`)
rmSync(lockPath, { force: true })
try { writeFileSync(lockPath, String(process.pid), { flag: 'wx' }) } catch { die('another queue just started') }
rmSync(stopPath, { force: true })
process.on('exit', () => { if (read(lockPath) === String(process.pid)) rmSync(lockPath, { force: true }) })
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(0))

const last = parseBoard(io.readBoard()).filter((e) => e.author === 'merge').pop()
if (last?.status === 'started' && last.at && Date.now() - last.at < 3600e3) die('the board shows a merge by hand in progress (latest merge entry is "started", under an hour old)')

if (given.length) { const s = load(); s.oks.push(...given); save(s) }

const hours = Number(opt('hours')) || 8
const poll = (Number(opt('poll')) || 120) * 1000
const end = Date.now() + hours * 3600e3
const live = []
let errors = 0

const finish = (code, why, prs = []) => {
  console.log(`\n== ${why}`)
  console.log(live.length ? `merged: ${live.map((m) => `#${m.number} ${m.title}${m.skipped.length ? ` (cleanup: ${m.skipped.join('; ')})` : ''}`).join('\n        ')}` : 'merged: nothing')
  for (const p of prs) console.log(line(p))
  process.exit(code)
}

/** Deploy check and board entry for what a round merged. */
async function close(r) {
  live.push(...r.merged)
  if (!r.merged.length) return
  const list = r.merged.map((m) => `#${m.number} (${m.head}${m.docsOnly ? ', docs' : ''})`).join(', ')
  let d = null, err = ''
  if (r.codeMerged) try { d = await queue.deploy() } catch (e) { err = e instanceof Stop ? 'not checked, queue stopped' : 'not checked, gh failed' }
  const skipped = r.merged.flatMap((m) => m.skipped)
  board(d && !d.ok ? 'blocked' : 'done', [
    `Task: merge-queue merged ${list}. Sessions on an updated branch: git pull first.`,
    `Deploy: ${d ? `${d.id} ${d.result} (${d.sha.slice(0, 7)})` : err || 'docs only, not checked'}`,
    ...(skipped.length ? [`Cleanup skipped: ${skipped.join('; ')}`] : []),
  ])
  if (d && !d.ok) finish(2, `DEPLOY ${d.result}: run ${d.id}, main ${d.sha.slice(0, 7)}. Merge nothing more until the user answers.`)
  if (err) finish(1, `deploy ${err}`)
}

for (;;) {
  let r
  try {
    r = await queue.round({ approved })
    errors = 0
  } catch (e) {
    if (e.partial?.merged.length) await close(e.partial)
    if (e instanceof Stop) finish(0, 'stopped')
    const msg = String(e.stderr || e.message).trim().split('\n')[0]
    if (cmd === 'run' || ++errors >= 10) finish(1, `failed: ${msg}`)
    io.log(`error ${errors}/10, will retry: ${msg}`)
  }
  if (r) {
    await close(r)
    const s = load()
    const open = new Set(r.prs.map((p) => p.number))
    s.oks = s.oks.filter((o) => open.has(o.n))
    const key = (p) => `${p.number}:${p.headRefOid}:${p.reasons.join(';')}`
    const fresh = r.prs.filter((p) => p.reasons.length && !s.told.includes(key(p)))
    const look = fresh.filter((p) => p.state === 'hold' || p.state === 'problem')
    // Tell the board once per commit and reason; waiting for running checks is not news.
    const news = fresh.filter((p) => !p.reasons.every((x) => /checks are running|computing|no checks on/.test(x)))
    if (news.length) board('done', [`Task: merge-queue, not merged: ${news.map((p) => `#${p.number} @${p.headRefOid.slice(0, 7)} ${p.reasons.join('; ')}`).join(' | ')}`])
    s.told = [...s.told.filter((k) => open.has(Number(k.split(':')[0]))), ...news.map(key)]
    save(s)
    if (cmd === 'run') {
      const left = r.prs.filter((p) => approved.some((a) => a.n === p.number))
      finish(left.length ? 3 : 0, left.length ? 'not all approved PRs merged (new commits after approval, or see reasons)' : 'all approved PRs merged', left)
    }
    if (look.length) finish(3, 'someone must look', look)
  }
  if (Date.now() >= end) finish(0, `${hours}h are up, start again to go on`)
  try {
    // Short naps so `stop` works within seconds.
    for (let t = 0; t < poll; t += 5_000) { if (io.stopped()) finish(0, 'stopped'); await sleep(5_000) }
  } catch { finish(0, 'stopped') }
}
