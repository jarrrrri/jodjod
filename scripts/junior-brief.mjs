#!/usr/bin/env node
// Guard and scorecard for junior: the haiku agent (hook, check) and Qwen (scripts/junior.mjs reuses both). Rules: docs/JUNIOR.md
//   hook            PreToolUse on Agent: rejects a brief that is incomplete or names forbidden files
//   check <files>   the caller's own check after junior is done; logs PASS or FAIL
//   score           first-try pass rate so far
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { checkPaths, matchesPath, parseTarget } from './junior-lib.mjs'

const isTest = (p) => /\.test\.[jt]sx?$/.test(p)
// Lower case: matchesPath folds the path before testing.
const MONEY = [/^src\/(lib\/(billingcycle|loans|goals|wallets|bankupdate|subscriptions|bankstatement)|services\/|store\/)/]
const VAGUE = /\b(as discussed|as above|same as before|and so on|etc\.?|if needed|as appropriate)(?!\w)/i
const PARTS = ['Edit', 'Read', 'Do', "Don't", 'Done when']

export function parseBrief(text) {
  const out = {}
  let key = null
  for (const line of String(text).replace(/’/g, "'").split('\n')) {
    const m = line.match(/^\s*(?:\*\*)?(Edit|Read|Done when|Don't|Do):(?:\*\*)?\s*(.*)$/)
    if (m) { key = m[1]; out[key] = m[2] } else if (key) out[key] += `\n${line}`
  }
  for (const k of Object.keys(out)) out[k] = out[k].trim()
  return out
}

export const listFiles = (s) => s.split(/[\n,]/).map((x) => x.replace(/^\s*-\s*/, '').replace(/`/g, '').trim()).filter(Boolean)

/** Problems with a brief; empty when junior may start. */
export function briefProblems(prompt, model, exists = existsSync) {
  const b = parseBrief(prompt)
  const missing = PARTS.filter((k) => !b[k])
  if (missing.length) return [`missing part: ${missing.map((k) => `"${k}:"`).join(', ')}`]
  const out = []
  if (model && !['haiku', 'sonnet'].includes(model)) out.push('leave model out (haiku), or pass "sonnet" for the one retry')
  const edit = listFiles(b.Edit)
  const bad = checkPaths(edit)
  if (bad) out.push(bad)
  const paths = edit.map((f) => parseTarget(f).path)
  for (const p of paths) if (!isTest(p) && matchesPath(MONEY, p)) out.push(`money or store code stays with you: ${p}`)
  // JJ-83: the source under test was sent as a file to edit, and every answer was rejected
  const tests = paths.filter(isTest)
  for (const p of paths) if (tests.includes(p.replace(/(\.[jt]sx?)$/, '.test$1'))) out.push(`${p} is the code under test: move it to Read, or send the code change as its own task`)
  const read = b.Read === 'none' ? [] : listFiles(b.Read)
  for (const f of read) if (!exists(parseTarget(f).path)) out.push(`Read file not found: ${f} (one path or path:start-end per line, no comments)`)
  for (const p of paths) if (!exists(p) && !/\bnew\b|\bcreate\b/i.test(b.Do)) out.push(`${p} does not exist: say "create" in Do, or fix the path`)
  if (tests.length && (b.Do.match(/->/g) ?? []).length < 3) out.push('test task: list at least 3 cases as "input -> expected value"')
  if (b.Do.length < 60) out.push('Do is too short: name the function or element, and what changes to what')
  if (prompt.length > 6000) out.push('brief over 6,000 characters: split the task')
  const vague = `${b.Do}\n${b['Done when']}`.match(VAGUE)
  if (vague) out.push(`vague wording "${vague[0]}": junior cannot see your conversation, so spell it out`)
  return out
}

/** Shortcuts that make checks pass without doing the work. */
export function shortcuts(path, text) {
  const out = []
  if (/@ts-ignore|@ts-nocheck|(eslint|oxlint)-disable|\bas any\b|: any\b/.test(text)) out.push(`${path}: type or lint check switched off`)
  if (isTest(path) && /\b(it|test|describe)\.(skip|todo|only)\b/.test(text)) out.push(`${path}: skipped or .only test`)
  if (isTest(path) && !/\bexpect\(/.test(text)) out.push(`${path}: no expect`)
  return out
}

/** Per model, so qwen and haiku can be compared and a sonnet retry never counts for haiku. */
export function score(rows, model = 'haiku') {
  const mine = rows.filter((r) => r.model === model)
  const checks = mine.filter((r) => r.event === 'check')
  return { sent: mine.filter((r) => r.event === 'start').length, checked: checks.length, passed: checks.filter((r) => r.ok).length }
}

const LOG = join(homedir(), '.claude-dispatch', 'junior.jsonl')
export const log = (row) => { mkdirSync(join(LOG, '..'), { recursive: true }); appendFileSync(LOG, `${JSON.stringify({ at: new Date().toISOString(), ...row })}\n`) }
const git = (...a) => execFileSync('git', a, { encoding: 'utf8' })
const snapFile = () => join(git('rev-parse', '--absolute-git-dir').trim(), 'junior-start.json')
function dirty() {
  const files = git('status', '--porcelain', '-uall', '-z').split('\0').filter((l) => /^.. ./.test(l)).map((l) => l.slice(3))
  return Object.fromEntries(files.map((f) => {
    try { return [f, createHash('sha1').update(readFileSync(f)).digest('hex')] } catch { return [f, 'gone'] }
  }))
}

function hook() {
  let input
  try { input = JSON.parse(readFileSync(0, 'utf8')) } catch { return }
  const { tool_input: t = {}, cwd } = input
  if (t.subagent_type !== 'junior') return
  if (cwd) process.chdir(cwd)
  process.chdir(git('rev-parse', '--show-toplevel').trim())
  const problems = briefProblems(t.prompt ?? '', t.model)
  if (problems.length) {
    console.error(`junior brief rejected, nothing was spent. Fix and send again:\n- ${problems.join('\n- ')}\nFormat: docs/JUNIOR.md`)
    process.exit(2)
  }
  const model = t.model ?? 'haiku'
  writeFileSync(snapFile(), JSON.stringify({ model, files: dirty() }))
  log({ event: 'start', model, edit: listFiles(parseBrief(t.prompt).Edit) })
}

function check(args) {
  const files = args.map((f) => parseTarget(f).path) // git status prints paths without ./
  if (!files.length) { console.log('usage: npm run junior:check -- <files junior was told to edit>'); process.exit(2) }
  process.chdir(git('rev-parse', '--show-toplevel').trim())
  const start = existsSync(snapFile()) ? JSON.parse(readFileSync(snapFile(), 'utf8')) : { model: 'haiku', files: {} }
  const now = dirty()
  const problems = []
  for (const f of files) {
    if (!existsSync(f)) problems.push(`${f}: missing`)
    else {
      if (now[f] === start.files[f]) problems.push(`${f}: junior did not change it`)
      problems.push(...shortcuts(f, readFileSync(f, 'utf8')))
    }
  }
  for (const f of new Set([...Object.keys(now), ...Object.keys(start.files)])) if (!files.includes(f) && now[f] !== start.files[f]) problems.push(`${f}: changed outside the task (ignore if it was you)`)
  for (const [name, cmd] of [['vitest', ['vitest', 'related', '--run', ...files]], ['tsc', ['tsc', '-b', '--noEmit']], ['lint', ['oxlint', ...files]]]) {
    const r = spawnSync('npx', cmd, { encoding: 'utf8' })
    if (r.status !== 0) problems.push(`${name} failed:\n${`${r.stdout}${r.stderr}`.trim().split('\n').slice(-15).join('\n')}`)
  }
  log({ event: 'check', model: start.model, ok: !problems.length, files })
  console.log(problems.length ? `JUNIOR CHECK: FAIL\n- ${problems.join('\n- ')}` : 'JUNIOR CHECK: PASS · now read the diff against the brief')
  process.exit(problems.length ? 1 : 0)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [mode, ...rest] = process.argv.slice(2)
  if (mode === 'hook') hook()
  else if (mode === 'check') check(rest)
  else {
    const rows = existsSync(LOG) ? readFileSync(LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : []
    for (const m of ['qwen', 'haiku']) {
      const s = score(rows, m)
      console.log(`${m}: sent ${s.sent} · checked ${s.checked} · passed first send ${s.passed} (trial target: 8 of 10)`)
    }
  }
}
