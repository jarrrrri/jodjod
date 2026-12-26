import { describe, expect, it } from 'vitest'
import { judge, prReady } from './pr-ready-lib.mjs'

const T0 = Date.parse('2026-12-26T10:00:00')
const PASS = [{ name: 'checks', state: 'SUCCESS', bucket: 'pass', link: 'https://x/runs/11/job/1' }]
const FAIL = [{ name: 'checks', state: 'FAILURE', bucket: 'fail', link: 'https://x/runs/11/job/1' }]
const PEND = [{ name: 'checks', state: 'PENDING', bucket: 'pending', link: '' }]
const ok = (o) => ({ stdout: JSON.stringify(o), stderr: '', status: 0 })

const view = (o = {}) => ok({
  number: 5, headRefName: 'feat/x', headRefOid: 'abcdef1234567', isDraft: false, isCrossRepository: false, state: 'OPEN',
  files: [{ path: 'src/a.ts' }], commits: [{ oid: 'abcdef1234567', committedDate: '2026-12-26T09:00:00' }], ...o,
})
const VERDICT = '\n## 2026-12-26 09:30 · reviewer · feat/x\nStatus: done\nVerdict: ready to merge\n'

function setup({ checks = [PASS], pv = view(), board = '', log = 'line1\nline2' } = {}) {
  let t = T0, i = 0
  const written = []
  const io = {
    gh: (a) => {
      if (a[1] === 'view' && a[0] === 'pr') return pv
      if (a[1] === 'checks') { const c = checks[Math.min(i++, checks.length - 1)]; return typeof c === 'string' ? { stdout: '', stderr: c, status: 1 } : ok(c) }
      if (a[0] === 'run') return { stdout: log, stderr: '', status: 0 }
      throw new Error(`unexpected ${a}`)
    },
    sleep: async (ms) => { t += ms }, now: () => t, readBoard: () => board, appendBoard: (s) => written.push(s), stamp: () => '2026-12-26 10:00',
  }
  return { io, written }
}

describe('judge', () => {
  it('maps buckets', () => {
    expect(judge(PASS).state).toBe('pass')
    expect(judge(FAIL).state).toBe('fail')
    expect(judge(PEND).state).toBe('pending')
    expect(judge([]).state).toBe('none')
  })
  it('never reads skipped or cancelled as pass', () => {
    expect(judge([{ name: 'checks', bucket: 'skipping' }]).state).toBe('none')
    expect(judge([...PASS, { name: 'e', bucket: 'cancel' }]).state).toBe('fail')
  })
  it('rejects an unexpected shape', () => {
    expect(() => judge({})).toThrow(/unexpected gh output/)
    expect(() => judge([{ foo: 1 }])).toThrow(/unexpected gh output/)
  })
})

describe('prReady', () => {
  it('code PR with verdict: pass writes the line, <= 6 lines', async () => {
    const { io, written } = setup({ board: VERDICT })
    const r = await prReady(io, { pr: 5 })
    expect(r.code).toBe(0)
    expect(r.out.length).toBeLessThanOrEqual(6)
    expect(r.out[0]).toBe('PR #5 checks pass abcdef1')
    expect(written.join('')).toContain('PR #5 ready · feat/x · migration: none · depends on: none')
  })
  it('pending then pass', async () => {
    const { io, written } = setup({ checks: [PEND, PEND, PASS], board: VERDICT })
    expect((await prReady(io, { pr: 5 })).code).toBe(0)
    expect(written).toHaveLength(1)
  })
  it('fail prints the job and the log tail, writes nothing', async () => {
    const { io, written } = setup({ checks: [FAIL], board: VERDICT, log: Array.from({ length: 50 }, (_, i) => `l${i}`).join('\n') })
    const r = await prReady(io, { pr: 5 })
    expect(r.code).toBe(1)
    expect(r.out.join('\n')).toContain('checks FAIL')
    expect(r.out.join('\n')).toContain('l49')
    expect(r.out.join('\n')).not.toContain('l19\n')
    expect(written).toHaveLength(0)
  })
  it('timeout exits 3', async () => {
    const { io } = setup({ checks: [PEND] })
    expect((await prReady(io, { pr: 5, timeoutMs: 60_000 })).code).toBe(3)
  })
  it('no checks: retried then an error', async () => {
    const { io, written } = setup({ checks: ['no checks reported on the branch'] })
    const r = await prReady(io, { pr: 5 })
    expect(r.code).toBe(1)
    expect(r.out[0]).toMatch(/unexpected gh output \(no checks reported\)/)
    expect(written).toHaveLength(0)
  })
  it('no checks at first, then they start', async () => {
    const { io } = setup({ checks: ['no checks reported on the branch', PASS], board: VERDICT })
    expect((await prReady(io, { pr: 5 })).code).toBe(0)
  })
  it('code PR without verdict: exit 2, nothing written', async () => {
    const { io, written } = setup({ board: '\n## 2026-12-26 09:30 · dev · feat/x\nStatus: done\nTests pass\n' })
    const r = await prReady(io, { pr: 5 })
    expect(r.code).toBe(2)
    expect(r.out.join('\n')).toContain('withheld')
    expect(written).toHaveLength(0)
  })
  it('verdict older than the last commit is withheld', async () => {
    const { io, written } = setup({ board: VERDICT, pv: view({ commits: [{ oid: 'abcdef1234567', committedDate: '2026-12-26T09:45:00' }] }) })
    expect((await prReady(io, { pr: 5 })).code).toBe(2)
    expect(written).toHaveLength(0)
  })
  it('docs-only PR needs no verdict', async () => {
    const { io, written } = setup({ pv: view({ files: [{ path: 'docs/a.md' }] }) })
    expect((await prReady(io, { pr: 5 })).code).toBe(0)
    expect(written).toHaveLength(1)
  })
  it('a .md under .claude is not docs-only', async () => {
    const { io } = setup({ pv: view({ files: [{ path: '.claude/agents/a.md' }] }) })
    expect((await prReady(io, { pr: 5 })).code).toBe(2)
  })
  it('migration is read from the file list', async () => {
    const { io, written } = setup({ board: VERDICT, pv: view({ files: [{ path: 'supabase/migrations/0022_a.sql' }] }) })
    await prReady(io, { pr: 5, depends: '#4' })
    expect(written.join('')).toContain('migration: 0022_a.sql · depends on: #4')
  })
  it('draft PR never gets a line', async () => {
    const { io, written } = setup({ board: VERDICT, pv: view({ isDraft: true }) })
    expect((await prReady(io, { pr: 5 })).code).toBe(2)
    expect(written).toHaveLength(0)
  })
  it('unexpected gh output stops with exit 1', async () => {
    const a = setup({ pv: { stdout: 'not json', stderr: '', status: 0 } })
    expect((await prReady(a.io, { pr: 5 })).code).toBe(1)
    const b = setup({ pv: view({ files: 'x' }) })
    expect((await prReady(b.io, { pr: 5 })).out[0]).toMatch(/unexpected gh output/)
    const c = setup({ pv: { stdout: '', stderr: 'could not resolve to a PullRequest', status: 1 } })
    expect((await prReady(c.io, { pr: 5 })).code).toBe(1)
    const d = setup({ checks: [{ not: 'a list' }] })
    expect((await prReady(d.io, { pr: 5 })).code).toBe(1)
  })
})
