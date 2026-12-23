// Runs the e2e suite once and keeps the result, for the /regression skill. Plain JS like coverage.mjs.
//
//   node e2e/record-run.mjs [scope]      scope: none = all, or a feature / tag ("wallets", "smoke"), run as --grep @<scope>
//
// Stored outside git, in the MAIN checkout, so every worktree shares one history:
//   <main>/.claude/regression-runs/HISTORY.md                      one line per run, kept forever
//   <main>/.claude/regression-runs/<date>_<branch>_<sha>/summary.md, results.json, meta.json, report/
// Only the 20 newest runs keep their report/ folder. Exit code = Playwright's (non-zero when a test failed).
import { spawnSync } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const KEEP_REPORTS = 20
const root = join(import.meta.dirname, '..')
const git = (...args) => spawnSync('git', args, { cwd: root, encoding: 'utf8' }).stdout.trim()

// ---- pure helpers (also used by the self-check below) ---------------------------------------

/** Every test of a Playwright json report as { id, title, status: 'passed' | 'failed' | 'skipped', reason, ms }. */
export function flatten(report) {
  const found = []
  const walk = (suite) => {
    for (const spec of suite.specs ?? []) {
      for (const t of spec.tests ?? []) {
        const last = t.results?.at(-1)
        const status = t.status === 'skipped' ? 'skipped' : t.status === 'expected' ? 'passed' : 'failed'
        // First line of the error, plus the locator it was waiting for when there is one, without ANSI colours.
        const lines = (last?.error?.message ?? '').replace(/\u001b\[[0-9;]*m/g, '').split('\n').map((l) => l.trim())
        const where = lines.find((l) => /^(Locator:|- waiting for|waiting for)/.test(l))
        const message = [lines.find(Boolean), where].filter(Boolean).join(' | ')
        found.push({ id: spec.title.split(' ')[0], title: spec.title, status, reason: status === 'failed' ? message : '', ms: last?.duration ?? 0 })
      }
    }
    for (const child of suite.suites ?? []) walk(child)
  }
  for (const s of report.suites ?? []) walk(s)
  return found
}

/** Mark each failure NEW (passed last time) or STILL FAILING; list what got fixed. */
export function compare(now, before) {
  const was = new Map(before?.map((t) => [t.id, t.status]))
  const rows = now.map((t) => ({ ...t, mark: t.status !== 'failed' || !before ? '' : was.get(t.id) === 'passed' ? 'NEW' : was.get(t.id) === 'failed' ? 'STILL FAILING' : '' }))
  const fixed = before ? now.filter((t) => t.status === 'passed' && was.get(t.id) === 'failed').map((t) => t.id) : []
  return { rows, fixed }
}

const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n/g, ' ')
export function summaryMd({ meta, rows, fixed, hasPrevious }) {
  const failed = rows.filter((r) => r.status === 'failed')
  const lines = [
    `# Regression run ${meta.date}`,
    '',
    `- Scope: ${meta.scope} · Branch: ${meta.branch} · Commit: ${meta.sha} · Duration: ${meta.seconds}s`,
    `- Result: ${meta.passed}/${meta.total} passed${failed.length ? `, failed: ${failed.map((r) => r.id).join(', ')}` : ''}`,
    hasPrevious ? `- Compared with the previous run of the same scope${fixed.length ? `; fixed since: ${fixed.join(', ')}` : ''}` : '- No earlier run of this scope to compare with',
    '',
    '| Flow | Title | Result | Reason |',
    '|---|---|---|---|',
    ...rows.map((r) => `| ${r.id} | ${cell(r.title)} | ${r.status === 'failed' ? `FAIL${r.mark ? ` (${r.mark})` : ''}` : r.status} | ${cell(r.reason)} |`),
    '',
  ]
  return lines.join('\n')
}

// ---- run ------------------------------------------------------------------------------------

if (import.meta.url === `file://${process.argv[1]}`) {
  const scope = (process.argv[2] ?? '').replace(/^@/, '')
  const branch = git('rev-parse', '--abbrev-ref', 'HEAD')
  const sha = git('rev-parse', '--short', 'HEAD')
  const common = git('rev-parse', '--path-format=absolute', '--git-common-dir')
  const store = join(common, '..', '.claude', 'regression-runs')
  const now = new Date()
  const p = (n) => String(n).padStart(2, '0')
  const date = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
  const time = `${p(now.getHours())}:${p(now.getMinutes())}`
  const slug = branch.replace(/[^A-Za-z0-9._-]+/g, '-')
  const dir = join(store, `${date}_${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}_${slug}_${sha}`)
  mkdirSync(dir, { recursive: true })

  const args = ['playwright', 'test', '--reporter=list,html,json', ...(scope ? ['--grep', `@${scope}`] : [])]
  const started = Date.now()
  const run = spawnSync('npx', args, {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, PLAYWRIGHT_HTML_OUTPUT_DIR: join(dir, 'report'), PLAYWRIGHT_HTML_OPEN: 'never', PLAYWRIGHT_JSON_OUTPUT_FILE: join(dir, 'results.json') },
  })
  const seconds = Math.round((Date.now() - started) / 100) / 10

  if (!existsSync(join(dir, 'results.json'))) {
    console.error('\nNo results.json: Playwright did not get as far as running tests (config or webServer error). Nothing recorded.')
    rmSync(dir, { recursive: true, force: true })
    process.exit(run.status || 1)
  }

  const tests = flatten(JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8')))
  const scopeName = scope || 'all'

  // The newest earlier run with the same scope.
  const earlier = readdirSync(store, { withFileTypes: true })
    .filter((d) => d.isDirectory() && join(store, d.name) !== dir && existsSync(join(store, d.name, 'meta.json')))
    .map((d) => d.name)
    .sort()
    .reverse()
    .find((name) => JSON.parse(readFileSync(join(store, name, 'meta.json'), 'utf8')).scope === scopeName)
  const before = earlier ? flatten(JSON.parse(readFileSync(join(store, earlier, 'results.json'), 'utf8'))) : undefined

  const { rows, fixed } = compare(tests, before)
  const passed = tests.filter((t) => t.status === 'passed').length
  const failedIds = tests.filter((t) => t.status === 'failed').map((t) => t.id)
  const meta = { date: `${date} ${time}`, scope: scopeName, branch, sha, seconds, passed, total: tests.length, failed: failedIds }
  writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 2))
  const md = summaryMd({ meta, rows, fixed, hasPrevious: Boolean(before) })
  writeFileSync(join(dir, 'summary.md'), md)

  const historyFile = join(store, 'HISTORY.md')
  if (!existsSync(historyFile)) writeFileSync(historyFile, '# Regression history\n\nOne line per run: date time | branch | commit | passed/total | failed flows | duration | scope\n\n')
  appendFileSync(historyFile, `- ${meta.date} | ${branch} | ${sha} | ${passed}/${tests.length} | ${failedIds.join(', ') || '-'} | ${seconds}s | ${scopeName}\n`)

  // Only the newest KEEP_REPORTS runs keep their html report (and traces); summary.md and results.json stay.
  const runs = readdirSync(store, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort().reverse()
  for (const name of runs.slice(KEEP_REPORTS)) rmSync(join(store, name, 'report'), { recursive: true, force: true })

  console.log(`\n${md}`)
  console.log(`Stored in ${dir}`)
  console.log(`Open the report: npx playwright show-report "${join(dir, 'report')}"`)
  console.log('\n--- Coverage gaps ---')
  spawnSync('node', [join(root, 'e2e', 'coverage.mjs')], { stdio: 'inherit' })
  process.exit(run.status ?? 1)
}
