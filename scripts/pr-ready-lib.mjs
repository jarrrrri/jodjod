// Logic of scripts/pr-ready.sh: wait for a PR's checks, then write the "PR #n ready" board line
// when CLAUDE.md's definition of ready holds. Never merges, approves or edits the PR.
// All I/O comes in through `io` so tests can fake `gh`.
import { isDocsOnly, parseBoard, relayedVerdict, reviewState, verdictOf } from './merge-queue-lib.mjs'

export class Unexpected extends Error {}
const bad = (what) => new Unexpected(`pr-ready: unexpected gh output (${what})`)

const json = (r, what) => {
  try { return JSON.parse(r.stdout) } catch { throw bad(`${what}: ${(r.stderr || r.stdout || 'empty').trim().split('\n')[0].slice(0, 120)}`) }
}

/** `gh pr checks --json name,state,bucket,link` rows -> { state: pass|fail|pending|none, failing: rows }. */
export function judge(rows) {
  if (!Array.isArray(rows)) throw bad('checks is not a list')
  for (const c of rows) if (!c || typeof c.name !== 'string' || typeof c.bucket !== 'string') throw bad('check without name/bucket')
  if (!rows.length) return { state: 'none', failing: [] }
  const failing = rows.filter((c) => c.bucket === 'fail' || c.bucket === 'cancel')
  if (failing.length) return { state: 'fail', failing }
  if (rows.some((c) => c.bucket === 'pending')) return { state: 'pending', failing: [] }
  if (rows.some((c) => !['pass', 'skipping'].includes(c.bucket))) throw bad(`bucket ${rows.find((c) => !['pass', 'skipping'].includes(c.bucket)).bucket}`)
  // Skipped jobs never count as a pass: the project's own job must have really passed.
  return rows.some((c) => c.name === 'checks' && c.bucket === 'pass') ? { state: 'pass', failing: [] } : { state: 'none', failing: [] }
}

const runId = (link) => link?.match(/\/runs\/(\d+)/)?.[1]
const tail = (s, n) => s.trimEnd().split('\n').slice(-n).join('\n')

/**
 * io: gh(args) -> { stdout, stderr, status }, sleep(ms), now(), readBoard(), appendBoard(text)
 * opts: pr, migration (flag or null), depends (default 'none'), pollMs, timeoutMs, noChecksMs
 * Returns { code, out: string[] }. 0 ready · 1 failed / unexpected · 2 withheld · 3 timeout.
 */
export async function prReady(io, opts) {
  const { pr, pollMs = 20_000, timeoutMs = 20 * 60_000, noChecksMs = 60_000 } = opts
  const out = []
  try {
    const view = () => {
      const r = io.gh(['pr', 'view', String(pr), '--json', 'number,headRefName,headRefOid,isDraft,isCrossRepository,state,files,commits'])
      if (r.status !== 0) throw bad(`pr view: ${(r.stderr || '').trim().split('\n')[0].slice(0, 120)}`)
      const v = json(r, 'pr view')
      if (!v || typeof v.headRefOid !== 'string' || typeof v.headRefName !== 'string' || !Array.isArray(v.files) || !Array.isArray(v.commits)) throw bad('pr view shape')
      return v
    }
    const v = view()
    if (v.state !== 'OPEN') return { code: 2, out: [`pr-ready: PR #${pr} is ${v.state}, nothing written`] }
    if (v.isDraft) return { code: 2, out: [`pr-ready: PR #${pr} is a draft, nothing written`] }
    const sha7 = v.headRefOid.slice(0, 7)

    const start = io.now()
    let seen = false, res
    for (;;) {
      const r = io.gh(['pr', 'checks', String(pr), '--json', 'name,state,bucket,link'])
      if (/no checks reported/i.test(r.stderr ?? '') && !r.stdout.trim()) res = { state: 'none', failing: [] }
      else if (!r.stdout.trim()) throw bad(`pr checks: ${(r.stderr || 'empty').trim().split('\n')[0].slice(0, 120)}`)
      else res = judge(json(r, 'pr checks'))
      if (res.state === 'none' && io.now() - start >= noChecksMs) throw bad('no checks reported')
      if (res.state === 'pass' || res.state === 'fail') break
      if (res.state === 'pending') seen = true
      if (io.now() - start >= timeoutMs) return { code: 3, out: [`pr-ready: timeout after ${Math.round(timeoutMs / 60000)} min, checks still ${seen ? 'pending' : 'missing'} on PR #${pr}`] }
      await io.sleep(pollMs)
    }

    if (res.state === 'fail') {
      out.push(`PR #${pr} checks FAIL ${sha7}: ${res.failing.map((c) => c.name).join(', ')}`)
      const ids = [...new Set(res.failing.map((c) => runId(c.link)).filter(Boolean))].slice(0, 2)
      for (const id of ids) {
        const l = io.gh(['run', 'view', id, '--log-failed'])
        out.push(`--- run ${id} (last 30 lines)`, l.status === 0 && l.stdout.trim() ? tail(l.stdout, 30) : '(no log available)')
      }
      return { code: 1, out }
    }

    out.push(`PR #${pr} checks pass ${sha7}`)
    if (view().headRefOid !== v.headRefOid) return { code: 2, out: [...out, 'pr-ready: head moved while checking, run again, nothing written'] }

    const files = v.files.map((f) => f.path)
    const entries = parseBoard(io.readBoard())
    const own = entries.filter((e) => e.branch === v.headRefName)
    let why = null
    if (v.isCrossRepository || !v.headRefName) why = 'branch is not a plain branch of this repo'
    else if (!isDocsOnly(files)) {
      // Reuse the merge queue's rule; per-commit file lists are not in `gh pr view`, so every commit counts as code.
      const commits = v.commits.map((c) => ({ sha: c.oid, at: new Date(c.committedDate).getTime(), code: true })).sort((a, b) => b.at - a.at)
      if (!own.length) why = `no board entry for ${v.headRefName}`
      else {
        const s = reviewState(entries, v.headRefName, commits)
        if (!s.ok) why = s.why
        else if (!own.some((e) => verdictOf(e) === 'ready' || relayedVerdict(e))) why = 'no reviewer "ready to merge" on the board'
      }
    }
    if (why) return { code: 2, out: [...out, `pr-ready: ready line withheld: ${why}`] }

    const mig = files.filter((f) => /^supabase\/migrations\/[^/]+\.sql$/.test(f)).map((f) => f.split('/').pop())
    const migration = mig.length ? mig.join(',') : opts.migration || 'none'
    const line = `PR #${pr} ready · ${v.headRefName} · migration: ${migration} · depends on: ${opts.depends || 'none'}`
    io.appendBoard(`\n## ${io.stamp()} · pr-ready · ${v.headRefName}\nStatus: done\n${line}\n`)
    out.push(isDocsOnly(files) ? 'docs-only PR' : 'reviewer verdict on board', line)
    return { code: 0, out }
  } catch (e) {
    if (e instanceof Unexpected) return { code: 1, out: [e.message] }
    throw e
  }
}
