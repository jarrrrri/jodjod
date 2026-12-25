// Pure rules for scripts/merge-queue.mjs. See .claude/skills/merge/SKILL.md.

const RULES = /^(\.claude\/|\.github\/|CLAUDE\.md$|scripts\/(merge-queue|cleanup-merged|forget-merge-desk))/
const CODE = /^(src|supabase)\//
const MIGRATION = /^supabase\/migrations\/(\d+)[^/]*\.sql$/

export const isRules = (f) => RULES.test(f)
export const isCode = (f) => CODE.test(f)
export const isDocsOnly = (files) => files.length > 0 && files.every((f) => f.endsWith('.md') && !CODE.test(f) && !RULES.test(f))
export const migrationNo = (f) => { const m = f.match(MIGRATION); return m ? Number(m[1]) : null }

/** Board text -> entries in file order. `at` is ms, or null when the heading has no time. */
export function parseBoard(text) {
  return text.split(/^(?=## )/m).filter((e) => e.startsWith('## ')).map((body) => {
    const parts = body.split('\n')[0].slice(3).split(' · ').map((s) => s.trim())
    const at = parts[0].match(/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})$/)
    return {
      at: at ? new Date(`${at[1]}T${at[2]}:00`).getTime() : null,
      author: parts.length > 2 ? parts[1] : '',
      branch: parts.length > 1 ? parts[parts.length - 1] : '',
      status: body.match(/^Status:\s*(\w+)/m)?.[1]?.toLowerCase() ?? '',
      body,
    }
  })
}

const CONDITION = /\b(after|once|if|when|but|only|pending|provided|except|until|unless|not)\b/i
const openMustFix = (t) => /must[- ]?fix/i.test(t.replace(/\b(no|zero|0) must[- ]?fix\w*/gi, '').replace(/must[- ]?fix\w*( items?)?:?\s*(none|no\b|0\b)/gi, ''))

/** 'ready' only for an unconditional verdict with no open must-fix; any other verdict is 'other'; null = none written. */
export function verdictOf(entry) {
  const v = entry.body.match(/\bverdict:\s*(.*)/i)?.[1]
  if (v == null) return null
  const m = v.match(/^[*"'\s]*ready to merge\b([^.\n]*)/i)
  const mustFix = openMustFix(v) || entry.body.split('\n').some((l) => /^\W*must[- ]?fix\w*:/i.test(l) && openMustFix(l))
  return m && !CONDITION.test(m[1]) && !mustFix ? 'ready' : 'other'
}

// Labels that may stand right before a relayed verdict, and ones that say it is still to come.
const PLAIN_LABEL = /^\s*(task|tests?|checks?|ci|lint|build|notes?|reviews?|results?|status|done):/i
const OPEN = '(next|needs?|needed|wait\\w*|await\\w*|pending|blocked|hold|todo|missing|requires?|required)\\b'
const OPEN_LABEL = new RegExp(`^\\W*${OPEN}|(^|[.;,|])[^\\w.;,|]*([\\w-]+ )*${OPEN}[^:.;,|]*:`, 'i')

/**
 * Workers often pass on their reviewer's verdict in their own entry ("lint ok; reviewer (opus): ready to merge").
 * Accept it only as a plain statement: nothing but a plain label or ticket before it in its clause (so not
 * "needs reviewer: ready to merge"), no "Needs:" or "Waiting:" label earlier in the line, no condition, and no fix made after the review.
 */
export function relayedVerdict(entry) {
  if (/\bafter (the )?review|\b(must|should)[- ]?fix\w*\b.*\b(fixed|applied|done|addressed)\b|\bminors?\b.*\bfixed\b/i.test(entry.body)) return false
  return entry.body.split('\n').some((l) => {
    if (/^\W*next\b/i.test(l)) return false
    const m = l.match(/\breviewer(?: \([\w .-]+\)| opus| sonnet)?(?: verdict)?:? ready to merge\b([^.;\n]*)/i)
    if (!m || OPEN_LABEL.test(l.slice(0, m.index))) return false
    const before = l.slice(0, m.index).split(/[.;,|]/).pop().replace(PLAIN_LABEL, '')
    return /^(\s|JJ-\d+|#\d+|PR|CI|checks?|pass(es)?|and|worker|[+&·])*$/i.test(before)
      && !CONDITION.test(m[1]) && !/\b(fix(ed|es)?|applied|addressed|must-fix|should-fix)\b/i.test(l.slice(m.index))
  })
}

/**
 * Does the newest reviewer verdict cover the last code commit?
 * commits: newest first, { sha, at, code }. A verdict naming a commit of the branch must name
 * the last code commit or a later one; every verdict must also be newer than that commit.
 */
export function reviewState(entries, branch, commits) {
  const last = commits.findIndex((c) => c.code)
  if (last < 0) return { ok: true }
  const own = entries.filter((e) => e.branch === branch)
  const byReviewer = own.filter((e) => e.author.toLowerCase().startsWith('reviewer') && e.status !== 'started').pop()
  const e = byReviewer ?? own.filter(relayedVerdict).pop()
  const at = commits[last].sha.slice(0, 7)
  const newest = Math.max(...commits.filter((c) => c.code).map((c) => c.at)) // a merged side branch may hold a newer one
  if (!e) return { ok: false, why: `no reviewer verdict for code commit ${at}` }
  if (byReviewer && verdictOf(e) !== 'ready') return { ok: false, why: 'latest reviewer verdict is not an unconditional "ready to merge"' }
  if (e.at == null || e.at + 59_999 < newest) return { ok: false, why: `reviewer verdict is older than code commit ${at}` }
  const named = (e.body.match(/\b[0-9a-f]{7,40}\b/g) ?? []).map((h) => commits.findIndex((c) => c.sha.startsWith(h))).filter((i) => i >= 0)
  if (named.length && Math.min(...named) > last) return { ok: false, why: `reviewer verdict names a commit before ${at}` }
  return { ok: true }
}

export function checksState(rollup) {
  if (!rollup?.length) return 'none'
  const one = (c) => {
    if (c.state) return c.state === 'SUCCESS' ? 'pass' : c.state === 'PENDING' || c.state === 'EXPECTED' ? 'pending' : 'fail'
    if (c.status !== 'COMPLETED') return 'pending'
    return ['SUCCESS', 'NEUTRAL', 'SKIPPED'].includes(c.conclusion) ? 'pass' : 'fail'
  }
  const all = rollup.map(one)
  if (all.includes('fail')) return 'fail'
  if (all.includes('pending')) return 'pending'
  // The project's own job must have really run, not been skipped.
  return rollup.some((c) => c.name === 'checks' && c.conclusion === 'SUCCESS') ? 'pass' : 'none'
}

const lines = (entries, n) => entries.flatMap((e) => e.body.split('\n')).filter((l) => new RegExp(`\\bPR #${n} ready\\b`).test(l) && !/\bnot ready\b/i.test(l))

/** PR numbers this PR says it depends on (board ready line and PR body). */
export function dependsOn(entries, pr) {
  const out = new Set()
  for (const t of [...lines(entries, pr.number), pr.body ?? '']) {
    for (const m of t.matchAll(/depends on:?\**\s*((?:(?:PR )?#\d+(?:\s*(?:,|and|\+)\s*)?)+)/gi)) {
      for (const n of m[1].matchAll(/#(\d+)/g)) if (Number(n[1]) !== pr.number) out.add(Number(n[1]))
    }
  }
  return [...out]
}

/**
 * pr: gh fields plus { changes: [{status, path}], commits, dirty, unpushed }
 * ctx: { entries, open: [prs], mainMigrations: [paths], isOk(kind, pr) }
 * state: ready | hold (user must decide) | problem (someone must look) | wait (nothing to do yet)
 */
export function evaluate(pr, ctx) {
  const files = pr.changes.map((c) => c.path)
  const holds = [], problems = [], waits = []
  const announced = lines(ctx.entries, pr.number).length > 0

  if (pr.isCrossRepository) problems.push('comes from a fork')
  if (pr.baseRefName !== 'main') waits.push(`base is ${pr.baseRefName}, not main`)
  if (!files.length) problems.push('changes no files')
  if (pr.isDraft) waits.push('draft')
  const own = ctx.entries.filter((e) => e.branch === pr.headRefName)
  const latest = own[own.length - 1]
  if (latest && ['started', 'blocked'].includes(latest.status)) waits.push(`latest board entry is ${latest.status}`)
  if (pr.dirty) waits.push('worktree has uncommitted files')
  if (pr.unpushed) waits.push('worktree has unpushed commits')

  if (pr.mergeable === 'CONFLICTING') problems.push('conflicts with main')
  else if (pr.mergeable !== 'MERGEABLE') waits.push('GitHub is still computing mergeability')
  const checks = checksState(pr.statusCheckRollup)
  if (checks === 'fail') problems.push('checks failed')
  else if (checks !== 'pass') waits.push(checks === 'pending' ? 'checks are running' : 'no checks on the latest commit')

  for (const n of dependsOn(ctx.entries, pr)) if (ctx.open.some((p) => p.number === n)) waits.push(`depends on open #${n}`)

  const migrations = pr.changes.filter((c) => c.path.startsWith('supabase/migrations/'))
  for (const m of migrations) {
    if (m.status !== 'A') { problems.push(`edits a migration already on main: ${m.path}`); continue }
    const no = migrationNo(m.path)
    if (no == null) continue
    if (ctx.mainMigrations.some((p) => migrationNo(p) === no)) problems.push(`migration number ${no} is already on main`)
    const twin = ctx.open.find((p) => p.number !== pr.number && p.changes.some((c) => c.status === 'A' && migrationNo(c.path) === no))
    if (twin) problems.push(`migration number ${no} is also in #${twin.number}`)
  }
  if (migrations.length && !ctx.isOk('migration', pr)) holds.push('has a migration: user must confirm it ran on Supabase')
  if (files.some(isRules) && !ctx.isOk('rules', pr)) holds.push('changes the rules or tools the merge desk works under: user must approve')

  if (files.some(isCode) && !ctx.isOk('verdict', pr)) {
    const r = reviewState(ctx.entries, pr.headRefName, pr.commits)
    if (!r.ok) (announced ? problems : waits).push(r.why)
  }
  // Unfinished work comes first: don't bother anyone about a PR its owner is still changing.
  const state = waits.length ? 'wait' : problems.length ? 'problem' : holds.length ? 'hold' : 'ready'
  return { state, reasons: [...waits, ...problems, ...holds], docsOnly: isDocsOnly(files) }
}

/** Next PR to merge: migrations lowest first, then code, docs last; oldest first, but the smaller of two that share files. */
export function pickNext(ready, sticky = null) {
  const stay = ready.find((p) => p.number === sticky)
  if (stay) return stay
  const mig = (p) => Math.min(...p.changes.map((c) => migrationNo(c.path) ?? Infinity))
  const rank = (p) => (mig(p) < Infinity ? 0 : isDocsOnly(p.changes.map((c) => c.path)) ? 2 : 1)
  const size = (p) => p.additions + p.deletions
  const sorted = [...ready].sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? mig(a) - mig(b) : 0) || a.createdAt.localeCompare(b.createdAt))
  const first = sorted[0]
  if (!first || rank(first) === 0) return first ?? null
  const mine = new Set(first.changes.map((c) => c.path))
  return sorted.filter((p) => rank(p) === rank(first) && (p === first || p.changes.some((c) => mine.has(c.path)))).sort((a, b) => size(a) - size(b))[0]
}

/** "12:abc1234,13:def5678" -> [{ n, sha }]. Throws on anything else, so an approval always names a commit. */
export function parseApprovals(s) {
  return s.split(',').filter(Boolean).map((x) => {
    const m = x.trim().match(/^#?(\d+):([0-9a-f]{7,40})$/)
    if (!m) throw new Error(`expected <pr>:<head sha>, got "${x}"`)
    return { n: Number(m[1]), sha: m[2] }
  })
}
