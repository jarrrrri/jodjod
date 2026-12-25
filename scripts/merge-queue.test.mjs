import { execFileSync } from 'node:child_process'
import { mkdtempSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, dirname, join, resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createQueue, Stop, Unconfirmed } from './merge-queue-engine.mjs'
import { checksState, dependsOn, evaluate, isDocsOnly, parseApprovals, parseBoard, pickNext, relayedVerdict, reviewState, verdictOf } from './merge-queue-lib.mjs'

// The real binary: macOS's /usr/bin/git is a slow launcher, and these tests start git hundreds of times.
const GIT = join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), 'git')
const PASS = [{ name: 'checks', status: 'COMPLETED', conclusion: 'SUCCESS' }]
const entry = (time, author, branch, body) => `## 2026-12-25 ${time} · ${author} · ${branch}\nStatus: done\n${body}\n`
const at = (time) => new Date(`2026-12-25T${time}:00`).getTime()
const A = 'a'.repeat(40), B = 'b'.repeat(40)

const pr = (o = {}) => ({
  number: 1, title: 't', headRefName: 'feat/x', headRefOid: A, isDraft: false, mergeable: 'MERGEABLE', baseRefName: 'main', createdAt: '2026-12-25T01:00:00Z',
  body: '', additions: 5, deletions: 5, statusCheckRollup: PASS, changes: [{ status: 'M', path: 'src/a.ts' }], commits: [{ sha: A, at: at('10:00'), code: true }], ...o,
})
const VERDICT = entry('10:05', 'reviewer', 'feat/x', 'Verdict: ready to merge. No must-fix.')
const ctx = (board = VERDICT, o = {}) => ({ entries: parseBoard(board), open: [], mainMigrations: ['supabase/migrations/0007_a.sql'], isOk: () => false, ...o })

describe('verdicts', () => {
  it.each([
    ['Verdict: ready to merge. No must-fix.', 'ready'],
    ['Task: review at 5bd6c89. Verdict: ready to merge', 'ready'],
    ['Verdict: ready to merge, only after JJ-43 is in', 'other'],
    ['Verdict: ready to merge once committed.', 'other'],
    ['Verdict: not ready to merge', 'other'],
    ['Verdict: must fix first', 'other'],
    ['Verdict: ready to merge; once the rounding is fixed', 'other'],
    ['Verdict: ready to merge. Must fix first: x', 'other'],
    ['Verdict: ready to merge\nMust fix: src/a.ts', 'other'],
    ['Verdict: ready to merge\nMust fix: none', 'ready'],
    ['Files: read-only', null],
  ])('%s -> %s', (body, want) => expect(verdictOf({ body })).toBe(want))
  it.each([
    ['Tests: pass; reviewer (opus): ready to merge', true],
    ['reviewer (opus) ready to merge, minors 1+3 fixed', false],
    ['reviewer: ready to merge after the fix', false],
    ['reviewer: not ready to merge', false],
    ['CI pass, JJ-148 reviewer: ready to merge', true],
    ['Next: needs reviewer verdict "ready to merge" before merge', false],
    ['No reviewer verdict ready to merge yet', false],
    ['Task: waiting for reviewer: ready to merge', false],
    ['Next: reviewer: ready to merge', false],
    ['reviewer: ready to merge\nTask: should-fix 1 applied', false],
    ['Needs: reviewer verdict ready to merge', false],
    ['Waiting: reviewer verdict ready to merge', false],
    ['Blocked: reviewer ready to merge', false],
    ['Needs: CI pass, reviewer verdict ready to merge', false],
    ['Still waiting on: checks pass; reviewer: ready to merge', false],
    ['Tests: pass; next: reviewer ready to merge', false],
    ['Waiting on #12: CI pass, reviewer ready to merge', false],
    ['Tests: ok; needs (JJ-12): CI pass, reviewer ready to merge', false],
    ['- Needs CI pass, reviewer verdict ready to merge', false],
    ['Task: reviewer verdict: ready to merge', true],
    ['Tests: reviewer (opus): ready to merge', true],
    ['Note: checks pass, reviewer verdict ready to merge', true],
    ['Lint: ok; reviewer: ready to merge', true],
    ['Reviewer verdict: ready to merge', true],
  ])('relayed: %s -> %s', (body, want) => expect(relayedVerdict({ body })).toBe(want))

  const code = [{ sha: B, at: at('10:30'), code: false }, { sha: A, at: at('10:00'), code: true }]
  it('covers the last code commit, ignoring later non-code commits', () => {
    expect(reviewState(parseBoard(VERDICT), 'feat/x', code).ok).toBe(true)
  })
  it('refuses a verdict older than the code, for another branch, without a time or naming an older commit', () => {
    expect(reviewState(parseBoard(VERDICT.replace('10:05', '09:58')), 'feat/x', code).ok).toBe(false)
    expect(reviewState(parseBoard(VERDICT), 'feat/y', code).ok).toBe(false)
    expect(reviewState(parseBoard(VERDICT.replace(' 10:05', '')), 'feat/x', code).ok).toBe(false)
    const newer = [{ sha: B, at: at('10:01'), code: true }, { sha: A, at: at('10:00'), code: true }]
    expect(reviewState(parseBoard(VERDICT + `at ${A.slice(0, 7)}\n`), 'feat/x', newer).ok).toBe(false)
  })
  it('refuses when a side branch holds newer code, or the reviewer wrote no readable verdict last', () => {
    expect(reviewState(parseBoard(VERDICT), 'feat/x', [...code, { sha: 'c'.repeat(40), at: at('10:20'), code: true }]).ok).toBe(false)
    expect(reviewState(parseBoard(VERDICT + entry('10:07', 'reviewer', 'feat/x', 'Found a bug in x')), 'feat/x', code).ok).toBe(false)
  })
  it("never lets a relayed verdict overrule the reviewer's own", () => {
    const b = entry('10:05', 'reviewer', 'feat/x', 'Verdict: must fix first') + entry('10:20', 'dispatch', 'feat/x', 'Tests: ok; reviewer: ready to merge')
    expect(reviewState(parseBoard(b), 'feat/x', code).ok).toBe(false)
  })
})

describe('evaluate', () => {
  const state = (p, c = ctx()) => evaluate(p, c).state
  it('passes a clean reviewed PR', () => expect(evaluate(pr(), ctx())).toEqual({ state: 'ready', reasons: [], docsOnly: false }))
  it.each([
    ['draft', { isDraft: true }, 'wait'],
    ['dirty worktree', { dirty: true }, 'wait'],
    ['unpushed commits', { unpushed: true }, 'wait'],
    ['other base', { baseRefName: 'feat/y' }, 'wait'],
    ['running checks', { statusCheckRollup: [{ name: 'checks', status: 'IN_PROGRESS' }] }, 'wait'],
    ['no checks', { statusCheckRollup: [] }, 'wait'],
    ['failed checks', { statusCheckRollup: [{ name: 'checks', status: 'COMPLETED', conclusion: 'FAILURE' }] }, 'problem'],
    ['conflicts', { mergeable: 'CONFLICTING' }, 'problem'],
    ['a fork', { isCrossRepository: true }, 'problem'],
    ['new migration', { changes: [{ status: 'A', path: 'supabase/migrations/0008_b.sql' }] }, 'hold'],
    ['edited migration', { changes: [{ status: 'M', path: 'supabase/migrations/0007_a.sql' }] }, 'problem'],
    ['taken migration number', { changes: [{ status: 'A', path: 'supabase/migrations/0007_c.sql' }] }, 'problem'],
    ['rules, even as docs', { changes: [{ status: 'M', path: '.claude/skills/merge/SKILL.md' }] }, 'hold'],
    ['CLAUDE.md', { changes: [{ status: 'M', path: 'CLAUDE.md' }] }, 'hold'],
    ['its own script', { changes: [{ status: 'M', path: 'scripts/merge-queue-lib.mjs' }] }, 'hold'],
  ])('%s', (_, o, want) => expect(state(pr(o))).toBe(want))
  it('a missing verdict waits, and needs a look once the PR is announced ready', () => {
    expect(state(pr(), ctx(''))).toBe('wait')
    expect(state(pr(), ctx(entry('10:05', 'dispatch', 'feat/x', 'PR #1 ready · feat/x · migration: none · depends on: none')))).toBe('problem')
  })
  it('waits while the owner is working or a dependency is open', () => {
    expect(state(pr(), ctx(VERDICT + entry('10:09', 'main', 'feat/x', '').replace('done', 'started')))).toBe('wait')
    const dep = ctx(VERDICT + 'PR #1 ready · feat/x · migration: none · depends on: #9\n', { open: [pr({ number: 9, changes: [] })] })
    expect(state(pr(), dep)).toBe('wait')
  })
  it('spots one migration number in two PRs', () => {
    const m = { changes: [{ status: 'A', path: 'supabase/migrations/0008_b.sql' }] }
    expect(state(pr(m), ctx(VERDICT, { open: [pr(m), pr({ ...m, number: 2 })], isOk: () => true }))).toBe('problem')
  })
})

it('small helpers', () => {
  expect(isDocsOnly(['docs/a.md'])).toBe(true)
  expect(isDocsOnly(['docs/a.md', 'src/b.md'])).toBe(false)
  expect(isDocsOnly([])).toBe(false)
  expect(isDocsOnly(['CLAUDE.md'])).toBe(false)
  expect(checksState([{ name: 'checks', status: 'COMPLETED', conclusion: 'SKIPPED' }])).toBe('none')
  expect(dependsOn([], pr({ body: '**Depends on:** #3, #4 and fixes #5' }))).toEqual([3, 4])
  expect(parseApprovals('12:abc1234')).toEqual([{ n: 12, sha: 'abc1234' }])
  expect(() => parseApprovals('12')).toThrow()
})

it('pickNext: migration, then smaller of two sharing a file, docs last', () => {
  const docs = pr({ number: 1, changes: [{ path: 'docs/a.md' }], createdAt: '1' })
  const big = pr({ number: 2, additions: 500, createdAt: '2' }), small = pr({ number: 3, createdAt: '3' })
  const mig = pr({ number: 4, changes: [{ path: 'supabase/migrations/0009_x.sql' }], createdAt: '4' })
  expect(pickNext([docs, big, small, mig]).number).toBe(4)
  expect(pickNext([docs, big, small]).number).toBe(3)
  expect(pickNext([docs, big]).number).toBe(2)
  expect(pickNext([docs])).toBe(docs)
  expect(pickNext([])).toBeNull()
})

// A real git "GitHub" and clone in a temp folder; only gh is faked.
describe('queue with real git', { timeout: 30_000 }, () => {
  let root, origin, work, prs, stopped, oks, board, deployed, onMerge, naps, saved, pending, ghDown, cleaned
  const git = (cwd, ...a) => execFileSync(GIT, ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const head = (b) => git(origin, 'rev-parse', b).trim()
  const push = (b, file, text) => {
    git(work, 'checkout', '-q', '-B', b, git(work, 'ls-remote', 'origin', `refs/heads/${b}`) ? `origin/${b}` : 'origin/main')
    mkdirSync(dirname(join(work, file)), { recursive: true })
    writeFileSync(join(work, file), text)
    git(work, 'add', '-A'); git(work, 'commit', '-qm', file); git(work, 'push', '-q', 'origin', b); git(work, 'fetch', '-q')
    git(work, 'checkout', '-q', '--detach')
    git(work, 'branch', '-qD', b)
  }
  const mergeInto = (target, from) => {
    git(work, 'fetch', '-q'); git(work, 'checkout', '-q', '--detach', `origin/${target}`)
    git(work, 'merge', '-q', '--no-ff', '-m', 'merge', from); git(work, 'push', '-q', 'origin', `HEAD:refs/heads/${target}`)
  }
  const open = (number, branch) => prs.push({ number, branch, state: 'OPEN' })
  const verdict = (b) => { board += `## 2099-01-01 00:00 · reviewer · ${b}\nStatus: done\nVerdict: ready to merge.\n` }
  const gh = (a) => {
    if (ghDown(a)) throw new Error('connection lost')
    const p = prs.find((x) => String(x.number) === a[2])
    const info = (x) => ({ ...pr({ changes: undefined, commits: undefined }), number: x.number, headRefName: x.branch, headRefOid: head(x.branch), state: x.state, ...x.over })
    if (a[1] === 'list' && a[0] === 'pr') return JSON.stringify(prs.filter((x) => x.state === 'OPEN').map(info))
    if (a[0] === 'run') return JSON.stringify([{ databaseId: 7, headSha: head('main'), status: 'completed', conclusion: deployed }])
    if (a[1] === 'view') return JSON.stringify(info(p))
    if (a[1] === 'update-branch') { mergeInto(p.branch, 'origin/main'); return '' }
    if (a[1] === 'merge') {
      expect(a.slice(3)).toEqual(['--merge', '--match-head-commit', head(p.branch)])
      mergeInto('main', head(p.branch)); p.state = 'MERGED'; onMerge(p)
      if (ghDown(['pr', 'merge reply'])) throw new Error('connection lost')
      return ''
    }
    throw new Error(`unexpected gh ${a.join(' ')}`)
  }
  const queue = () => createQueue({
    sh: (c, a) => c === 'git' ? git(work, ...a) : c === 'gh' ? gh(a) : (cleaned.push(...a), 'deleted remote x\n'),
    sleep: async () => naps(), onAttempt: (m) => pending.push(m), onRefused: () => pending.pop(), onMerged: (m) => { pending.pop(); saved.push(m) }, now: Date.now, log: () => {}, readBoard: () => board, load: () => ({ oks }), stopped: () => stopped,
  })

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'mq-')); origin = join(root, 'o.git'); work = join(root, 'w')
    prs = []; oks = []; board = ''; stopped = false; deployed = 'success'; onMerge = () => {}; naps = () => {}; saved = []; pending = []; cleaned = []; ghDown = () => false
    git(root, 'init', '-q', '--bare', '-b', 'main', origin); git(root, 'init', '-q', '-b', 'main', work)
    git(work, 'remote', 'add', 'origin', origin)
    writeFileSync(join(work, 'README.md'), 'x'); git(work, 'add', '-A'); git(work, 'commit', '-qm', 'init')
    git(work, 'push', '-q', 'origin', 'main'); git(work, 'fetch', '-q'); git(work, 'checkout', '-q', '--detach')
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it('merges two code PRs and a docs PR, updating the second from main first', async () => {
    push('feat/a', 'src/a.ts', '1'); push('feat/b', 'src/b.ts', '1'); push('docs/c', 'docs/c.md', '1')
    open(1, 'feat/a'); open(2, 'feat/b'); open(3, 'docs/c'); verdict('feat/a'); verdict('feat/b')
    const before = head('feat/b')
    const r = await queue().round()
    expect(r.merged.map((m) => m.number)).toEqual([1, 2, 3])
    expect(head('feat/b')).not.toBe(before)
    expect(await queue().deploy()).toMatchObject({ ok: true, id: 7 })
  })
  it('merges only approved PRs, and not when new commits came after the approval', async () => {
    push('feat/a', 'src/a.ts', '1'); push('feat/b', 'src/b.ts', '1')
    open(1, 'feat/a'); open(2, 'feat/b'); verdict('feat/a'); verdict('feat/b')
    const approved = [{ n: 2, sha: head('feat/b') }]
    push('feat/b', 'src/b.ts', '2')
    expect((await queue().round({ approved })).merged).toEqual([])
    approved[0].sha = head('feat/b')
    expect((await queue().round({ approved })).merged.map((m) => m.number)).toEqual([2])
  })
  it('an approval survives a clean merge of main but not a hand-edited one', () => {
    push('feat/a', 'src/a.ts', '1')
    const sha = head('feat/a')
    push('main', 'src/m.ts', '1')
    mergeInto('feat/a', 'origin/main'); git(work, 'fetch', '-q')
    expect(queue().covers(sha, head('feat/a'))).toBe(true)
    writeFileSync(join(work, 'src/a.ts'), 'sneaky'); git(work, 'commit', '-qa', '--amend', '--no-edit')
    expect(queue().covers(sha, git(work, 'rev-parse', 'HEAD').trim())).toBe(false)
  })
  it('a hand-resolved modify/delete conflict is not a clean merge', () => {
    push('main', 'src/f.ts', '1'); push('feat/a', 'src/f.ts', '2')
    const sha = head('feat/a')
    git(work, 'checkout', '-q', '--detach', 'origin/main'); git(work, 'rm', '-q', 'src/f.ts'); git(work, 'commit', '-qm', 'rm'); git(work, 'push', '-q', 'origin', 'HEAD:refs/heads/main'); git(work, 'fetch', '-q')
    git(work, 'checkout', '-q', '--detach', sha)
    try { git(work, 'merge', '-q', 'origin/main') } catch { /* conflict */ }
    git(work, 'add', '-A'); git(work, 'commit', '-qm', 'keep ours')
    expect(queue().covers(sha, git(work, 'rev-parse', 'HEAD').trim())).toBe(false)
  })
  it('waits for GitHub to recompute, and saves each merge at once', async () => {
    push('docs/a', 'docs/a.md', '1'); open(1, 'docs/a'); prs[0].over = { mergeable: 'UNKNOWN' }
    naps = () => { prs[0].over = {} }
    expect((await queue().round()).merged).toHaveLength(1)
    expect(saved.map((m) => m.number)).toEqual([1])
  })
  describe('when the reply to a merge is lost', () => {
    let lost
    beforeEach(() => {
      push('docs/a', 'docs/a.md', '1'); push('docs/b', 'docs/b.md', '1'); open(1, 'docs/a'); open(2, 'docs/b')
      lost = false
      onMerge = (p) => { lost = p.number === 1 }
      ghDown = (a) => lost && ['merge reply', 'view'].includes(a[1])
    })
    it('asks again until GitHub answers', async () => {
      onMerge = (p) => { lost = p.number === 1; if (lost) git(work, 'remote', 'set-url', 'origin', join(root, 'gone')) }
      naps = () => { lost = false; git(work, 'remote', 'set-url', 'origin', origin) }
      expect((await queue().round()).merged.map((m) => m.number)).toEqual([1, 2])
    })
    it('finds the merge in main when only gh is down', async () => {
      expect((await queue().round()).merged.map((m) => m.number)).toEqual([1, 2])
      expect(saved.map((m) => m.number)).toEqual([1, 2])
      expect(cleaned).toEqual(['docs/a', 'docs/b'])
    })
    it('stops as unconfirmed when nothing answers, and settles it later', async () => {
      onMerge = () => { lost = true; git(work, 'remote', 'set-url', 'origin', join(root, 'gone')) }
      const e = await queue().round().catch((x) => x)
      expect(e).toBeInstanceOf(Unconfirmed)
      expect(e.partial.merged).toEqual([])
      expect(pending.map((m) => m.number)).toEqual([1])
      expect(prs[1].state).toBe('OPEN')
      lost = false
      await queue().settle(pending[0])
      expect(saved.map((m) => m.number)).toEqual([1])
      expect(pending).toEqual([])
      expect(cleaned).toEqual(['docs/a'])
    })
    it('does not trust an OPEN seen while GitHub is still merging', async () => {
      const m = { number: 1, title: 't', head: 'x', sha: head('docs/a'), branch: 'docs/a' }
      naps = () => { prs[0].state = 'MERGED' }
      expect(await queue().settle(m)).toBe(true)
      expect(saved).toEqual([m])
    })
    it('a real refusal is still a refusal', async () => {
      ghDown = (a) => a[1] === 'merge'
      const r = await queue().round()
      expect(r.merged).toEqual([])
      expect(r.prs.map((p) => p.reasons[0])).toEqual(['merge refused: connection lost', 'merge refused: connection lost'])
      expect(pending).toEqual([])
    })
  })
  it('a hold is released only for the commit the user answered about', async () => {
    push('feat/a', 'supabase/migrations/0001_a.sql', '1'); open(1, 'feat/a'); verdict('feat/a')
    expect((await queue().round()).prs[0].state).toBe('hold')
    oks = [{ kind: 'migration', n: 1, sha: head('feat/a') }]
    push('feat/a', 'supabase/migrations/0001_a.sql', '2')
    expect((await queue().round()).prs[0].state).toBe('hold')
    oks[0].sha = head('feat/a')
    expect((await queue().round()).merged).toHaveLength(1)
  })
  it('a failed deploy is reported, and stop keeps what was already merged', async () => {
    deployed = 'failure'
    expect((await queue().deploy()).ok).toBe(false)
    push('docs/a', 'docs/a.md', '1'); push('docs/b', 'docs/b.md', '1'); open(1, 'docs/a'); open(2, 'docs/b')
    onMerge = () => { stopped = true }
    const e = await queue().round().catch((x) => x)
    expect(e).toBeInstanceOf(Stop)
    expect(e.partial.merged.map((m) => m.number)).toEqual([1])
    expect(prs[1].state).toBe('OPEN')
  })
})

// The real command in a throwaway repo, with a fake `gh` first on PATH.
describe('command line', { timeout: 30_000 }, () => {
  let root, work, sha
  const git = (cwd, ...a) => execFileSync(GIT, ['-c', 'user.name=t', '-c', 'user.email=t@example.com', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
  const file = (path, text, mode) => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text, { mode }) }
  const statePath = () => join(work, '.git/merge-queue/state.json')
  const board = () => readFileSync(join(work, '.claude/team-board.md'), 'utf8')
  const run = (...a) => execFileSync(process.execPath, [resolve('scripts/merge-queue.mjs'), ...a], { cwd: work, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, PATH: [join(root, 'bin'), dirname(GIT), process.env.PATH].join(delimiter) } })

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'mq-cli-')); work = join(root, 'w')
    git(root, 'init', '-q', '--bare', '-b', 'main', join(root, 'o.git')); git(root, 'init', '-q', '-b', 'main', work)
    git(work, 'remote', 'add', 'origin', join(root, 'o.git'))
    file('w/scripts/cleanup-merged.sh', '#!/bin/sh\necho "SKIP $1: worktree in use"\n', 0o755)
    git(work, 'add', '-A'); git(work, 'commit', '-qm', 'init'); git(work, 'push', '-q', 'origin', 'main')
    git(work, 'checkout', '-q', '--detach')
    file('w/src/a.ts', '1'); git(work, 'add', '-A'); git(work, 'commit', '-qm', 'a')
    sha = git(work, 'rev-parse', 'HEAD').trim()
    git(work, 'push', '-q', 'origin', 'HEAD:refs/heads/feat/a'); git(work, 'fetch', '-q')
    file('w/.claude/team-board.md', '## 2099-01-01 00:00 · reviewer · feat/a\nStatus: done\nVerdict: ready to merge.\n')
    file('prs.json', JSON.stringify([pr({ headRefName: 'feat/a', headRefOid: sha, changes: undefined, commits: undefined })]))
    file('runs.json', JSON.stringify([{ databaseId: 7, headSha: sha, status: 'completed', conclusion: 'success' }]))
    file('bin/gh', `#!/bin/sh
cd '${root}' || exit 1
case "$1 $2" in
  'pr list') cat prs.json ;;
  'pr merge') git -C o.git update-ref refs/heads/main '${sha}' && echo '[]' > prs.json ;;
  'run list') cat runs.json ;;
  *) echo "unexpected gh $*" >&2; exit 1 ;;
esac
`, 0o755)
  })
  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it('merges, checks the deploy and reports what cleanup skipped', () => {
    const out = run('run', '--approve', `1:${sha}`)
    expect(out).toContain('all approved PRs merged')
    expect(out).toContain('merged: #1 t (cleanup: SKIP feat/a: worktree in use)')
    expect(board()).toContain('Deploy: 7 success')
    expect(board()).toContain('Cleanup skipped: SKIP feat/a: worktree in use')
    expect(JSON.parse(readFileSync(statePath(), 'utf8'))).toMatchObject({ unreported: [], deploy: null })
  })
  it('reports a merge left by a run that was killed before cleanup', () => {
    git(join(root, 'o.git'), 'update-ref', 'refs/heads/main', sha); file('prs.json', '[]')
    file('w/.git/merge-queue/state.json', JSON.stringify({ unreported: [{ number: 1, title: 't', head: sha.slice(0, 7), docsOnly: false }] }))
    expect(run('run', '--approve', `1:${sha}`)).toMatch(/merged: #1 t$/m)
    expect(board()).toContain('merge-queue merged #1')
  })
  it('reports an unconfirmed merge, and the next start finds out and reports it as merged', () => {
    const gh = readFileSync(join(root, 'bin/gh'), 'utf8')
    // The merge happens, but its reply is lost, nothing answers any more, and the queue is told to stop.
    file('bin/gh', gh.replace("&& echo '[]' > prs.json ;;", "&& echo '[]' > prs.json; mv o.git gone.git; cp w/.git/merge-queue/lock w/.git/merge-queue/stop; exit 1 ;;"), 0o755)
    let e
    try { run('run', '--approve', `1:${sha}`) } catch (x) { e = x }
    expect(e?.status).toBe(3)
    expect(e.stdout).toContain('UNCONFIRMED: #1')
    expect(board()).toMatch(/Status: blocked\nTask: merge-queue UNCONFIRMED: #1/)
    expect(board()).not.toContain('not merged')
    renameSync(join(root, 'gone.git'), join(root, 'o.git'))
    expect(run('run', '--approve', `1:${sha}`)).toMatch(/merged: #1 t \(cleanup/)
    expect(board()).toContain('merge-queue merged #1')
    expect(board()).toContain('Deploy: 7 success')
    expect(JSON.parse(readFileSync(statePath(), 'utf8'))).toMatchObject({ pending: [], unreported: [], deploy: null })
  })
})
