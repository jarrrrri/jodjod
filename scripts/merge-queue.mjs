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
// --deploy-ok <main sha>: the user said to go on after a failed deploy, e.g. to merge the fix.
// Exit: 0 done or stopped · 1 usage or tool error · 2 deploy failed · 3 someone must look.
import { execFileSync } from 'node:child_process'
import { appendFileSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { createQueue, Stop } from './merge-queue-engine.mjs'
import { checksState, parseApprovals, parseBoard } from './merge-queue-lib.mjs'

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
const EMPTY = { oks: [], told: [], unreported: [], pending: [], deploy: null }
const load = () => { try { return { ...EMPTY, ...JSON.parse(read(statePath)) } } catch { return { ...EMPTY } } }
const save = (s) => { writeFileSync(`${statePath}.tmp`, JSON.stringify(s)); renameSync(`${statePath}.tmp`, statePath) }

if (cmd === 'stop') {
  const pid = holder()
  if (!pid) { console.log('no queue is running'); process.exit(0) }
  writeFileSync(stopPath, String(pid))
  console.log(`queue ${pid} stops before its next step`)
  process.exit(0)
}

const without = (list, m) => list.filter((x) => x.number !== m.number)
const parent = process.ppid
let signalled = false
const io = {
  sh: (c, a) => execFileSync(c.startsWith('scripts/') ? join(repo, c) : c, a, { cwd: repo, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000, maxBuffer: 64e6 }),
  sleep, now: Date.now, log: (l) => console.log(`${stamp().slice(11)} ${l}`),
  readBoard: () => readFileSync(boardPath, 'utf8'),
  appendBoard: (t) => appendFileSync(boardPath, t),
  load, save,
  // Saved twice: at once, so a killed run still gets reported, then again with what cleanup skipped.
  // `pending` holds a merge from just before it is asked for until its result is known.
  onAttempt: (m) => { const s = load(); save({ ...s, pending: [...without(s.pending, m), m] }) },
  onRefused: (m) => { const s = load(); save({ ...s, pending: without(s.pending, m) }) },
  onMerged: (m) => { const s = load(); save({ ...s, pending: without(s.pending, m), unreported: [...s.unreported, m] }) },
  onCleaned: (m) => { const s = load(); save({ ...s, unreported: s.unreported.map((u) => u.number === m.number ? m : u) }) },
  // Also ends when the session that started it is gone: its standing approval ends with it.
  stopped: () => signalled || read(stopPath) === String(process.pid) || process.ppid !== parent,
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
    console.log(`   checks: ${checksState(p.statusCheckRollup)}${p.isDraft ? ' (draft)' : ''}`)
    const paths = new Set(p.changes.map((c) => c.path))
    const clash = prs.filter((q) => q !== p && q.changes.some((c) => paths.has(c.path))).map((q) => `#${q.number}`)
    if (clash.length) console.log(`   shares files with ${clash.join(', ')}`)
  }
  if (!prs.length) console.log('no open PRs')
  try {
    const r = JSON.parse(io.sh('gh', ['run', 'list', '--workflow', 'deploy.yml', '--branch', 'main', '--limit', '1', '--json', 'headSha,status,conclusion']))[0]
    console.log(r ? `deploy: ${r.headSha.slice(0, 7)} ${r.status === 'completed' ? r.conclusion : r.status}` : 'deploy: no runs')
  } catch { console.log('deploy: unknown') }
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
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { signalled = true }) // stop like `stop` does, so merges get reported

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
  const lost = load().pending
  for (const m of lost) console.log(`UNCONFIRMED: ${unconfirmed(m)}`)
  for (const p of prs) console.log(line(p))
  process.exit(lost.length && code !== 2 ? 3 : code)
}
const unconfirmed = (m) => `#${m.number} (${m.head}) ${m.title}: GitHub did not say whether it merged; the next start finds out first`
/** Put merges with an unknown result on the board, before anything slow or failing follows. */
const tellUnconfirmed = () => {
  const lost = load().pending
  if (lost.length) board('blocked', [`Task: merge-queue UNCONFIRMED: ${lost.map(unconfirmed).join(' | ')}`])
}

const patch = (o) => save({ ...load(), ...o })

/** Deploy check and board entry for what was merged; also picks up what a killed run left unreported. */
async function close() {
  const merged = load().unreported
  if (!merged.length) return
  live.push(...merged.map((m) => ({ ...m, skipped: m.skipped ?? [] }))) // none if killed before cleanup
  const list = merged.map((m) => `#${m.number} (${m.head}${m.docsOnly ? ', docs' : ''})`).join(', ')
  const code = merged.some((m) => !m.docsOnly)
  if (code) patch({ deploy: 'unverified' })
  let d = null
  if (code) try { d = await queue.deploy() } catch (e) { if (!(e instanceof Stop)) throw e }
  const skipped = merged.flatMap((m) => m.skipped ?? [])
  board(code && !d?.ok ? 'blocked' : 'done', [
    `Task: merge-queue merged ${list}. Sessions on an updated branch: git pull first.`,
    `Deploy: ${d ? `${d.id} ${d.result} (${d.sha.slice(0, 7)})` : code ? 'NOT VERIFIED, queue stopped; the next start checks it first' : 'docs only, not checked'}`,
    ...(skipped.length ? [`Cleanup skipped: ${skipped.join('; ')}`] : []),
  ])
  patch({ unreported: [], ...(d?.ok ? { deploy: null } : {}) })
  if (d && !d.ok) badDeploy(d)
  if (code && !d) finish(0, 'stopped, last deploy not verified')
}
const badDeploy = (d) => finish(2, `DEPLOY ${d.result}: run ${d.id}, main ${d.sha.slice(0, 10)}. Merge nothing more until the user answers.`)

// Never merge onto a deploy that failed or was never verified, unless the user said so for this main commit.
// A merge whose result was lost comes first: it may be the one that needs the deploy check.
try {
  for (const m of load().pending) await queue.settle(m)
  await close()
  if (load().deploy) {
    const d = await queue.deploy()
    if (d.ok) patch({ deploy: null })
    else if (!opt('deploy-ok') || opt('deploy-ok').length < 7 || !d.sha.startsWith(opt('deploy-ok'))) badDeploy(d)
  }
} catch (e) { tellUnconfirmed(); finish(e instanceof Stop ? 0 : 1, e instanceof Stop ? 'stopped' : `failed: ${e.message}`) }

for (;;) {
  let r
  try {
    r = await queue.round({ approved })
    errors = 0
  } catch (e) {
    tellUnconfirmed()
    await close()
    if (load().pending.length) finish(3, 'a merge is unconfirmed, nothing more is merged until it is settled')
    if (e instanceof Stop) finish(0, 'stopped')
    const msg = String(e.stderr || e.message).trim().split('\n')[0]
    if (cmd === 'run' || ++errors >= 10) finish(1, `failed: ${msg}`)
    io.log(`error ${errors}/10, will retry: ${msg}`)
  }
  if (r) {
    await close()
    const s = load()
    const open = new Set(r.prs.map((p) => p.number))
    s.oks = s.oks.filter((o) => open.has(o.n))
    const key = (p) => `${p.number}:${p.headRefOid}:${p.state}:${p.reasons.join(';')}`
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
