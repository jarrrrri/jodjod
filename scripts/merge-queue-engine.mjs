// Side-effecting half of scripts/merge-queue.mjs. `io` holds every outside call so tests can fake them:
//   sh(cmd, args) -> stdout, throws on failure · sleep(ms) · now() · log(line)
//   onAttempt(m) · onRefused(m) · onMerged(m) · onCleaned(m): what to remember about a merge
//   readBoard() · appendBoard(text) · load() / save(state) · stopped() -> boolean
import { evaluate, isCode, parseBoard, pickNext } from './merge-queue-lib.mjs'

const FIELDS = 'number,title,headRefName,headRefOid,isDraft,mergeable,baseRefName,isCrossRepository,createdAt,body,additions,deletions,statusCheckRollup'
const MIN = 60_000
const UNKNOWN = '(unknown merge result)' // counts as code: needs a look
const short = (sha) => sha.slice(0, 7)

export class Stop extends Error {}
/** Something that ends work on one PR; the rest of the queue goes on. */
export class PrProblem extends Error {}
/** GitHub never said whether a merge happened. Nothing may be merged until settle() knows. */
export class Unconfirmed extends Error {}

export function createQueue(io) {
  const git = (...a) => io.sh('git', a)
  const gh = (...a) => io.sh('gh', a)
  const ok = (...a) => { try { git(...a); return true } catch { return false } }
  const rows = (s) => s.split('\n').filter(Boolean)
  const checkStop = () => { if (io.stopped()) throw new Stop('stopped') }
  const pause = async (ms) => { checkStop(); await io.sleep(ms); checkStop() }

  /** Files where a merge commit differs from what git produces by itself, i.e. was resolved by hand. */
  function handEdits(sha) {
    const [, p1, p2, more] = git('rev-list', '--parents', '-n1', sha).trim().split(' ')
    if (more) return [UNKNOWN]
    let tree
    let conflicts = []
    // Exit 1 lists the conflicted files. Those always count: git's tree may already hold one side of them.
    try { tree = git('merge-tree', '--write-tree', p1, p2).split('\n')[0] } catch {
      try { git('merge-tree', '--write-tree', '--name-only', '--no-messages', p1, p2) } catch (e) { [tree, ...conflicts] = rows(String(e.stdout ?? '')) }
      if (!conflicts.length) return [UNKNOWN]
    }
    if (!/^[0-9a-f]{40}$/.test(tree)) return [UNKNOWN]
    return [...new Set([...conflicts, ...rows(git('diff', '--name-only', '--no-renames', tree, sha))])]
  }

  function commitsOf(head) {
    return rows(git('log', '--topo-order', '--format=%H %ct %P', `origin/main..${head}`)).map((l) => {
      const [sha, ct, ...parents] = l.split(' ')
      const files = parents.length > 1 ? handEdits(sha) : rows(git('diff-tree', '--no-commit-id', '--name-only', '--no-renames', '--root', '-r', sha))
      return { sha, at: Number(ct) * 1000, code: files.some((f) => isCode(f) || f === UNKNOWN) }
    })
  }

  /** True if head is the approved commit, or only adds clean merges of main on top of it. */
  function covers(approved, head) {
    let at = head
    for (let i = 0; i < 20; i++) {
      if (at.startsWith(approved)) return true
      const [, p1, p2, more] = git('rev-list', '--parents', '-n1', at).trim().split(' ')
      if (!p2 || more || !ok('merge-base', '--is-ancestor', p2, 'origin/main') || handEdits(at).length) return false
      at = p1
    }
    return false
  }

  function worktrees() {
    const map = new Map()
    let path = ''
    for (const l of git('worktree', 'list', '--porcelain').split('\n')) {
      if (l.startsWith('worktree ')) path = l.slice(9)
      else if (l.startsWith('branch refs/heads/')) map.set(l.slice(18), path)
    }
    return map
  }

  /** Everything the rules need about the open PRs, read fresh. */
  function gather() {
    git('fetch', '-q', '--prune', 'origin')
    const prs = JSON.parse(gh('pr', 'list', '--state', 'open', '--limit', '100', '--json', FIELDS))
    const wts = worktrees()
    for (const p of prs) {
      p.changes = []; p.commits = []
      if (!ok('cat-file', '-e', `${p.headRefOid}^{commit}`)) { p.mergeable = 'UNKNOWN'; continue }
      p.changes = rows(git('diff', '--name-status', '--no-renames', `origin/main...${p.headRefOid}`)).map((l) => { const [status, path] = l.split('\t'); return { status, path } })
      p.commits = commitsOf(p.headRefOid)
      const wt = wts.get(p.headRefName)
      if (wt) {
        p.dirty = git('-C', wt, 'status', '--porcelain').trim() !== ''
        p.unpushed = Number(git('rev-list', '--count', `${p.headRefOid}..refs/heads/${p.headRefName}`)) > 0
      }
    }
    const state = io.load()
    const isOk = (kind, p) => state.oks.some((o) => o.kind === kind && o.n === p.number && covers(o.sha, p.headRefOid))
    const ctx = {
      entries: parseBoard(io.readBoard()), open: prs, isOk,
      mainMigrations: rows(git('ls-tree', '-r', '--name-only', 'origin/main', 'supabase/migrations')),
    }
    for (const p of prs) Object.assign(p, evaluate(p, ctx))
    return prs
  }

  const view = (n, fields) => JSON.parse(gh('pr', 'view', String(n), '--json', fields))

  async function until(what, ms, every, fn) {
    const end = io.now() + ms
    for (;;) {
      const v = await fn()
      if (v) return v
      if (io.now() >= end) throw new PrProblem(`timed out waiting for ${what}`)
      await pause(every)
    }
  }

  /** Merge main into the branch on GitHub and wait for the checks on the new commit. */
  async function update(p) {
    io.log(`#${p.number}: updating from main`)
    try { gh('pr', 'update-branch', String(p.number)) } catch (e) { throw new PrProblem(`cannot update from main: ${String(e.stderr ?? e.message).trim().split('\n')[0]}`) }
    const head = await until('the updated commit', 2 * MIN, 5_000, () => {
      const h = view(p.number, 'headRefOid').headRefOid
      return h !== p.headRefOid && h
    })
    git('fetch', '-q', 'origin')
    if (!covers(p.headRefOid, head)) throw new PrProblem('new commits were pushed during the update')
    await until('checks', 30 * MIN, 20_000, () => {
      const v = view(p.number, 'headRefOid,statusCheckRollup')
      if (v.headRefOid !== head) return true // gather() looks at the new commit
      const c = v.statusCheckRollup ?? []
      return c.length > 0 && c.every((x) => x.state ? x.state !== 'PENDING' && x.state !== 'EXPECTED' : x.status === 'COMPLETED')
    })
  }

  /** Did m really merge? Asks GitHub, then looks for the commit in main, a few times. Throws Unconfirmed if neither tells. */
  async function isMerged(m) {
    let open = 0
    for (let left = 3; ; left--) {
      try {
        const { state } = view(m.number, 'state')
        if (state === 'MERGED') return true
        // GitHub may still be finishing the merge: only a second look, after a pause, proves it did not happen.
        if (state && ++open > 1) return false
      } catch { /* no answer */ }
      // Main only proves a merge; not finding it there proves nothing.
      if (ok('fetch', '-q', 'origin') && ok('merge-base', '--is-ancestor', m.sha, 'origin/main')) return true
      if (!left) throw new Unconfirmed(`#${m.number}: no answer from GitHub, merge unconfirmed`)
      await pause(10_000)
    }
  }

  function landed(m) {
    io.onMerged?.(m) // saved before anything else can fail
    io.log(`#${m.number}: merged at ${m.head}`)
    let out = ''
    try { out = io.sh('scripts/cleanup-merged.sh', [m.branch]) } catch (e) { out = String(e.stdout ?? '') || 'SKIP cleanup failed' }
    m.skipped = rows(out).filter((l) => l.startsWith('SKIP'))
    io.onCleaned?.(m)
  }

  /** Finish a merge whose result is not known: record it as merged, or forget it. Returns whether it merged. */
  async function settle(m) {
    const yes = await isMerged(m)
    if (yes) landed(m)
    else io.onRefused?.(m)
    return yes
  }

  async function merge(m) {
    checkStop()
    io.onAttempt?.(m) // so a lost reply or a killed run can't hide a merge
    try { gh('pr', 'merge', String(m.number), '--merge', '--match-head-commit', m.sha) } catch (e) {
      if (!await settle(m)) throw new PrProblem(`merge refused: ${String(e.stderr ?? e.message).trim().split('\n')[0]}`)
      return
    }
    landed(m)
  }

  /** Deploy result for the newest commit on main. A newer push cancels older runs, so follow main. */
  async function deploy() {
    const end = io.now() + 30 * MIN
    let sha = '', run = null
    for (;;) {
      try {
        git('fetch', '-q', 'origin')
        sha = git('rev-parse', 'origin/main').trim()
        run = JSON.parse(gh('run', 'list', '--workflow', 'deploy.yml', '--branch', 'main', '--limit', '10', '--json', 'databaseId,headSha,status,conclusion')).find((r) => r.headSha === sha)
      } catch { run = null } // network trouble: try again until the time is up
      if (run?.status === 'completed') return { ok: run.conclusion === 'success', id: run.databaseId, sha, result: run.conclusion }
      if (io.now() >= end) return { ok: false, id: run?.databaseId ?? null, sha, result: 'timed out' }
      await pause(20_000)
    }
  }

  /**
   * Merge everything ready, one at a time. approved: null = standing approval, else [{n, sha}].
   * Every merge directly follows a full fresh check of that PR.
   */
  async function round({ approved = null } = {}) {
    const merged = [], failed = new Map()
    let computing = 0
    let sticky = null, prs = [], updates = new Map()
    const allowed = (p) => !approved || approved.some((a) => a.n === p.number && covers(a.sha, p.headRefOid))
    const result = () => ({ merged, prs: prs.map((p) => failed.has(p.number) ? { ...p, state: 'problem', reasons: [failed.get(p.number)] } : p) })
    try {
      for (;;) {
        checkStop()
        prs = gather()
        const p = pickNext(prs.filter((x) => x.state === 'ready' && !failed.has(x.number) && allowed(x)), sticky)
        if (!p) {
          // Right after a merge GitHub recomputes the others; give it a moment.
          if (prs.some((x) => x.state === 'wait' && x.reasons.length === 1 && /computing/.test(x.reasons[0]) && allowed(x)) && computing++ < 8) { await pause(5_000); continue }
          return result()
        }
        computing = 0
        sticky = p.number
        try {
          if (!p.docsOnly && !ok('merge-base', '--is-ancestor', 'origin/main', p.headRefOid)) {
            const n = (updates.get(p.number) ?? 0) + 1
            updates.set(p.number, n)
            if (n > 3) throw new PrProblem('main keeps moving, gave up after 3 updates')
            await update(p)
            continue
          }
          const m = { number: p.number, title: p.title, head: short(p.headRefOid), sha: p.headRefOid, branch: p.headRefName, docsOnly: p.docsOnly }
          await merge(m)
          merged.push(m)
        } catch (e) {
          if (!(e instanceof PrProblem)) throw e
          failed.set(p.number, e.message)
          io.log(`#${p.number}: ${e.message}`)
        }
        sticky = null
      }
    } catch (e) {
      e.partial = result() // merges that already happened must still be reported
      throw e
    }
  }

  return { gather, round, deploy, covers, settle }
}
