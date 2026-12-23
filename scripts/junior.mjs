#!/usr/bin/env node
// junior-dev: hand a small, clear task to a cheap model so Claude spends fewer tokens.
// Uses Groq (free tier) when GROQ_API_KEY is set, else local Ollama; falls back to Ollama when Groq is rate-limited or down.
// Usage: npm run junior -- "task" <file to edit>... [--ref <read-only file>]... [--retries N] [--keep]
// See docs/JUNIOR.md for which tasks may go to junior.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  applyEdit, applyRange, buildPrompt, checkPaths, lostTests, MAX_CONTEXT_CHARS, MAX_WHOLE_FILE_LINES,
  parseEdits, parseEnv, parseRanges, parseTarget, parseWholeFile, RANGE_CONTEXT_LINES, retryAfterSecs, stripThink,
  SYSTEM_PROMPT, tail, wantsWholeFile,
} from './junior-lib.mjs'

const OLLAMA = process.env.OLLAMA_HOST ?? 'http://localhost:11434'
const MODEL = process.env.JUNIOR_MODEL ?? 'qwen2.5-coder:7b'

// The Groq key lives in .env.local of the main checkout, so every worktree finds it.
// Only GROQ_* values are read from it; Vite never exposes non-VITE_ values to the app.
function mainCheckoutEnv() {
  try {
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim()
    const f = join(common, '..', '.env.local')
    return existsSync(f) ? parseEnv(readFileSync(f, 'utf8')) : {}
  } catch { return {} }
}
const fileEnv = mainCheckoutEnv()
const GROQ_KEY = process.env.GROQ_API_KEY ?? fileEnv.GROQ_API_KEY ?? ''
const GROQ_MODEL = process.env.GROQ_MODEL ?? fileEnv.GROQ_MODEL ?? 'openai/gpt-oss-120b'
const GROQ_URL = `${process.env.GROQ_BASE_URL ?? 'https://api.groq.com/openai/v1'}/chat/completions`
// JUNIOR_PROVIDER=ollama forces local even with a key.
let provider = process.env.JUNIOR_PROVIDER === 'ollama' || !GROQ_KEY ? 'ollama' : 'groq'
let fallbackNote = ''

// Free-tier limits reset every minute, and a wait is still faster and better than the local model.
const MAX_WAIT_SECS = 90
let waitBudgetSecs = 180 // for the whole run

const logDir = join(tmpdir(), 'junior')
const log = join(logDir, `run-${Date.now()}-${process.pid}.log`)
function writeLog(text) {
  mkdirSync(logDir, { recursive: true })
  writeFileSync(log, text, { flag: 'a' })
}

function parseArgs(argv) {
  const out = { task: '', edit: [], ref: [], retries: 2, keep: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--ref') out.ref.push(argv[++i])
    else if (a === '--retries') out.retries = Number(argv[++i])
    else if (a === '--keep') out.keep = true
    else if (!out.task) out.task = a
    else out.edit.push(a)
  }
  return out
}

const read = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : null)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const messages = (prompt) => [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: prompt }]

// Returns the answer text, or null when the caller should fall back to Ollama.
async function askGroq(prompt) {
  let res
  try {
    res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${GROQ_KEY}` },
      signal: AbortSignal.timeout(3 * 60_000),
      body: JSON.stringify({ model: GROQ_MODEL, temperature: 0, messages: messages(prompt) }),
    })
  } catch (e) {
    fallbackNote = `Groq ต่อไม่ได้ (${e.message})`
    writeLog(`\n##### ${fallbackNote}\n`)
    return null
  }
  if (res.ok) return stripThink((await res.json()).choices[0].message.content ?? '')
  const body = tail(await res.text(), 300)
  const wait = retryAfterSecs(res.headers.get('retry-after'))
  writeLog(`\n##### Groq ${res.status} · retry-after ${wait ?? '-'}\n${body}\n`)
  if (res.status === 429 && wait !== null && wait <= Math.min(MAX_WAIT_SECS, waitBudgetSecs)) {
    waitBudgetSecs -= wait + 1
    await sleep(wait * 1000 + 250)
    return askGroq(prompt)
  }
  // Any other failure (bad key, too large for the free tier, retired model, outage): use Ollama.
  fallbackNote = `Groq ${res.status}: ${body}`
  return null
}

async function ollamaUp() {
  try { await fetch(`${OLLAMA}/api/version`); return true } catch { return false }
}

async function ask(prompt) {
  if (provider === 'groq') {
    const answer = await askGroq(prompt)
    if (answer !== null) return answer
    // Stay on Ollama for the rest of this run so every attempt uses the same model.
    provider = 'ollama'
    if (!(await ollamaUp())) throw new Error(`${fallbackNote} · และต่อ Ollama ไม่ได้ให้ใช้แทน`)
  }
  return askOllama(prompt)
}

async function askOllama(prompt) {
  const res = await fetch(`${OLLAMA}/api/chat`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal: AbortSignal.timeout(15 * 60_000),
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      options: { temperature: 0, num_ctx: 24_576 },
      messages: messages(prompt),
    }),
  })
  if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`)
  return (await res.json()).message.content
}

function run(cmd, args) {
  try {
    execFileSync(cmd, args, { stdio: 'pipe', encoding: 'utf8' })
    return null
  } catch (e) {
    return tail(`${e.stdout ?? ''}\n${e.stderr ?? ''}`)
  }
}

// Lint, type-check and run the tests related to the changed files.
function check(paths) {
  const code = paths.filter((p) => /\.(m?[jt]sx?)$/.test(p))
  if (code.length === 0) return null
  return run('npx', ['oxlint', ...code])
    ?? run('npx', ['tsc', '-p', 'tsconfig.app.json', '--noEmit'])
    ?? run('npx', ['vitest', 'related', '--run', '--passWithNoTests', ...code])
}

// Ask the model to edit one target and apply its answer. Returns an error message or null.
async function editOne(t, task, refs, feedback, attempt, original) {
  const whole = t.start === undefined && wantsWholeFile(t.path, original)
  const reply = await ask(buildPrompt(task, [{ ...t, whole, content: read(t.path) }], refs, feedback))
  writeLog(`\n##### attempt ${attempt} · ${t.path} · ${provider}\n${reply}\n`)
  if (t.start !== undefined) {
    const r = parseRanges(reply).find((x) => x.path === t.path) ?? parseRanges(reply)[0]
    if (!r) return `${t.path}: ไม่มีบล็อก === RANGE: ${t.path}:${t.start}-${t.end} ... === END`
    const out = applyRange(read(t.path), t.start, t.end, r.text)
    writeFileSync(t.path, out.content)
    t.end = out.end
    return null
  }
  if (whole) {
    const next = parseWholeFile(reply, t.path)
    if (next !== null) {
      const lost = lostTests(t.path, original, next)
      if (lost) return lost
      mkdirSync(dirname(t.path), { recursive: true })
      writeFileSync(t.path, next)
      return null
    }
  }
  const edits = parseEdits(reply)
  if (edits.length === 0) return `${t.path}: ${whole ? `อ่านคำตอบไม่ได้ ให้ตอบเป็น === FILE: ${t.path} ตามด้วยโค้ดทั้งไฟล์ แล้วปิดด้วย === END` : 'ไม่มี edit block ตอบตามรูปแบบ === FILE: / SEARCH / REPLACE เท่านั้น'}`
  const errors = []
  for (const e of edits) {
    if (e.path !== t.path) { errors.push(`${e.path}: รอบนี้ให้แก้แค่ ${t.path}`); continue }
    const r = applyEdit(read(e.path), e)
    if (r.error) { errors.push(r.error); continue }
    mkdirSync(dirname(e.path), { recursive: true })
    writeFileSync(e.path, r.content)
  }
  return errors.length ? errors.join('\n\n') : null
}

async function main() {
  const args = parseArgs(process.argv.slice(2))
  if (!args.task) {
    console.error('ใช้: npm run junior -- "งาน" <ไฟล์ที่แก้>... [--ref <ไฟล์อ่านอย่างเดียว>]')
    process.exit(2)
  }
  const bad = checkPaths(args.edit)
  if (bad) { console.log(`JUNIOR: REFUSED · ${bad}`); process.exit(2) }

  if (provider === 'ollama' && !(await ollamaUp())) {
    console.log('JUNIOR: ERROR · ต่อ Ollama ไม่ได้ ให้เปิดแอป Ollama หรือรัน `ollama serve` (หรือใส่ GROQ_API_KEY ใน .env.local)')
    process.exit(2)
  }

  const targets = args.edit.map(parseTarget)
  const paths = [...new Set(targets.map((t) => t.path))]
  if (paths.length !== targets.length) {
    console.log('JUNIOR: REFUSED · ระบุได้ไฟล์ละ 1 ช่วงบรรทัด')
    process.exit(2)
  }
  const original = Object.fromEntries(paths.map((p) => [p, read(p)]))
  let size = 0
  for (const t of targets) {
    const c = original[t.path]
    if (t.start !== undefined) {
      if (c === null) { console.log(`JUNIOR: REFUSED · ไม่มีไฟล์ ${t.path} ให้แก้เป็นช่วงบรรทัด`); process.exit(2) }
      if (t.end > c.split('\n').length) { console.log(`JUNIOR: REFUSED · ${t.path} มีไม่ถึงบรรทัด ${t.end}`); process.exit(2) }
      size += (t.end - t.start + 1 + 2 * RANGE_CONTEXT_LINES) * 80
    } else if (c !== null) {
      const n = c.split('\n').length
      if (n > MAX_WHOLE_FILE_LINES) {
        console.log(`JUNIOR: REFUSED · ${t.path} ยาว ${n} บรรทัด ให้ระบุช่วงบรรทัดที่แก้ เช่น ${t.path}:120-140`)
        process.exit(2)
      }
      size += c.length
    }
  }
  const refs = args.ref.map((p) => ({ path: p, content: read(p) ?? '' }))
  size += refs.reduce((n, r) => n + r.content.length, 0)
  if (size > MAX_CONTEXT_CHARS) {
    console.log(`JUNIOR: REFUSED · ไฟล์รวมราว ${size} ตัวอักษร เกิน ${MAX_CONTEXT_CHARS} งานนี้ใหญ่เกิน junior`)
    process.exit(2)
  }

  let feedback = null
  let ok = false
  let attempt = 0
  const started = Date.now()

  // One model call per target: a 7b model answers only the first of several files.
  // A target that applied cleanly is not asked again unless the checks fail.
  let pending = [...targets]
  for (attempt = 1; attempt <= args.retries + 1; attempt++) {
    const errors = []
    const stillPending = []
    for (const t of pending) {
      const err = await editOne(t, args.task, refs, feedback, attempt, original[t.path])
      if (err) { errors.push(err); stillPending.push(t) }
    }
    if (errors.length) {
      feedback = errors.join('\n\n')
      pending = stillPending
    } else {
      feedback = check(paths)
      if (!feedback) { ok = true; break }
      pending = [...targets]
    }
    writeLog(`\n##### feedback ${attempt}\n${feedback}\n`)
  }

  const secs = Math.round((Date.now() - started) / 1000)
  const used = provider === 'groq' ? `groq ${GROQ_MODEL}` : `ollama ${MODEL}`
  const via = fallbackNote ? `${used} (สลับจาก Groq: ${tail(fallbackNote, 120)})` : used
  if (!ok) {
    if (!args.keep) {
      for (const [p, c] of Object.entries(original)) {
        if (c === null) { if (existsSync(p)) execFileSync('rm', [p]) } else writeFileSync(p, c)
      }
    }
    console.log(`JUNIOR: FAIL · ${attempt - 1} รอบ · ${secs} วินาที · ${via} · ${args.keep ? 'เก็บไฟล์ไว้' : 'คืนไฟล์เดิมแล้ว'}`)
    console.log(`log: ${log}`)
    console.log(`ปัญหาล่าสุด:\n${tail(feedback, 1500)}`)
    process.exit(1)
  }
  console.log(`JUNIOR: PASS · ${attempt} รอบ · ${secs} วินาที · ${via} · lint + tsc + vitest related ผ่าน`)
  console.log(`log: ${log}`)
  // git diff shows nothing for untracked files, so new ones are listed to be read directly.
  const created = paths.filter((p) => original[p] === null)
  const changed = paths.filter((p) => original[p] !== null)
  for (const p of created) console.log(`ไฟล์ใหม่ อ่านทั้งไฟล์: ${p} (${read(p).trimEnd().split('\n').length} บรรทัด)`)
  if (changed.length) {
    console.log(execFileSync('git', ['diff', '--stat', '--', ...changed], { encoding: 'utf8' }).trim())
    console.log('รีวิวด้วย: git diff -- ' + changed.join(' '))
  }
}

main().catch((e) => { console.log(`JUNIOR: ERROR · ${e.message}`); process.exit(2) })
