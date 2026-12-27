#!/usr/bin/env node
// junior-dev: hand a small, clear task to a cheap model so Claude spends fewer tokens.
// Runs on Qwen (Ollama) on the home PC, OLLAMA_HOST in .env.local. Groq only with JUNIOR_PROVIDER=groq: its free quota is too small.
// PC off → JUNIOR: UNAVAILABLE within 3 s, and the Claude session hands the task to a haiku agent.
// Usage: npm run -s junior <<'EOF' ...brief... EOF   (same brief as the haiku agent) [--retries N] [--keep]
// See docs/JUNIOR.md for which tasks may go to junior.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import {
  applyEdit, applyRange, buildPrompt, checkRefs, exportsOf, findWarnings, lostTests, MAX_CONTEXT_CHARS, MAX_WHOLE_FILE_LINES,
  parseEdits, parseEnv, parseRanges, parseTarget, parseWholeFile, RANGE_CONTEXT_LINES, retryAfterSecs, reviewText,
  sliceLines, stripThink, SYSTEM_PROMPT, tail, tscErrorsFor, wantsWholeFile,
} from './junior-lib.mjs'
import { briefProblems, listFiles, log as scoreLog, parseBrief, shortcuts } from './junior-brief.mjs'

// The Groq key lives in .env.local of the main checkout, so every worktree finds it.
// Only GROQ_*, OLLAMA_HOST and JUNIOR_* values are read from it; Vite never exposes non-VITE_ values to the app.
function mainCheckoutEnv() {
  try {
    const common = execFileSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).trim()
    const f = join(common, '..', '.env.local')
    return existsSync(f) ? parseEnv(readFileSync(f, 'utf8')) : {}
  } catch { return {} }
}
const fileEnv = mainCheckoutEnv()
const OLLAMA = process.env.OLLAMA_HOST ?? fileEnv.OLLAMA_HOST ?? 'http://localhost:11434'
const MODEL = process.env.JUNIOR_MODEL ?? fileEnv.JUNIOR_MODEL ?? 'qwen2.5-coder:7b'
// Thinking models (qwen3.5) spend minutes reasoning on CPU for no better edits; JUNIOR_THINK=1 turns it back on.
const THINK = (process.env.JUNIOR_THINK ?? fileEnv.JUNIOR_THINK) === '1'
const GROQ_KEY = process.env.GROQ_API_KEY ?? fileEnv.GROQ_API_KEY ?? ''
const GROQ_MODEL = process.env.GROQ_MODEL ?? fileEnv.GROQ_MODEL ?? 'openai/gpt-oss-120b'
const GROQ_URL = `${process.env.GROQ_BASE_URL ?? 'https://api.groq.com/openai/v1'}/chat/completions`
let provider = (process.env.JUNIOR_PROVIDER ?? fileEnv.JUNIOR_PROVIDER) === 'groq' && GROQ_KEY ? 'groq' : 'ollama'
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
  const out = { retries: 2, keep: false }
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--retries') out.retries = Number(argv[++i])
    else if (argv[i] === '--keep') out.keep = true
    else { console.log('JUNIOR: REFUSED · ส่งงานเป็น brief ทาง stdin เท่านั้น ดู docs/JUNIOR.md'); process.exit(2) }
  }
  return out
}

const read = (p) => (existsSync(p) ? readFileSync(p, 'utf8') : null)

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
// The answer hit the model's output limit: another round gets cut off the same way, so stop and split the task.
class CutOff extends Error {}
const CUT_OFF = 'คำตอบยาวเกินจนโดนตัดกลางทาง · แบ่งงานให้เล็กลง (ทีละ 2–3 ฟังก์ชัน หรือ describe ละรอบ) แล้วส่งใหม่'

const messages = (prompt) => [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: prompt }]

// Returns the answer text, or null when Groq can't answer.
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
  if (res.ok) {
    const choice = (await res.json()).choices[0]
    if (choice.finish_reason === 'length') throw new CutOff(`Groq: ${CUT_OFF}`)
    return stripThink(choice.message.content ?? '')
  }
  const body = (await res.text()).trim().slice(0, 400)
  const wait = retryAfterSecs(res.headers.get('retry-after'))
  writeLog(`\n##### Groq ${res.status} · retry-after ${wait ?? '-'}\n${body}\n`)
  if (res.status === 429 && wait !== null && wait <= Math.min(MAX_WAIT_SECS, waitBudgetSecs)) {
    waitBudgetSecs -= wait + 1
    await sleep(wait * 1000 + 250)
    return askGroq(prompt)
  }
  // Any other failure: bad key, too large for the free tier, retired model, outage.
  // 413 = this one request is over the per-minute token limit, so waiting never helps.
  fallbackNote = `Groq ${res.status}${res.status === 413 ? ' งานใหญ่เกินลิมิตต่อนาที ให้ตัด Read เป็นช่วงบรรทัด (ไฟล์:เริ่ม-จบ)' : ''}: ${body}`
  return null
}

async function ollamaUp() {
  // Short timeout: when the PC is off, the LAN address would otherwise hang for a minute.
  try { await fetch(`${OLLAMA}/api/version`, { signal: AbortSignal.timeout(3000) }); return true } catch { return false }
}

async function ask(prompt) {
  if (provider === 'groq') {
    const answer = await askGroq(prompt)
    if (answer !== null) return answer
    // Stay on Ollama for the rest of this run so every attempt uses the same model.
    provider = 'ollama'
    const up = await ollamaUp()
    writeLog(`\n##### fallback → PC ${OLLAMA}: ${up ? 'up' : 'down'}\n`)
    if (!up) throw new Error(`${fallbackNote} · และต่อ PC (${OLLAMA}) ไม่ได้`)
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
      think: THINK,
      options: { temperature: 0, num_ctx: 24_576 },
      messages: messages(prompt),
    }),
  })
  if (!res.ok) throw new Error(`Ollama ${res.status}: ${await res.text()}`)
  const body = await res.json()
  if (body.done_reason === 'length') throw new CutOff(`Ollama: ${CUT_OFF}`)
  return body.message.content
}

// Run a command; null when it passes, else its output (full when raw, else the tail).
function run(cmd, args, raw = false) {
  try {
    execFileSync(cmd, args, { stdio: 'pipe', encoding: 'utf8' })
    return null
  } catch (e) {
    const out = `${e.stdout ?? ''}\n${e.stderr ?? ''}`
    return raw ? out : tail(out)
  }
}

const codeOf = (paths) => paths.filter((p) => /\.(m?[jt]sx?)$/.test(p))
const tsc = () => run('npx', ['tsc', '-p', 'tsconfig.app.json', '--noEmit'], true)

// Before calling the model: the tree must already pass tsc, and the existing target files must pass lint.
// Otherwise every check after junior's edit fails on errors it is not allowed to fix.
function preflight(paths, original) {
  const existing = codeOf(paths).filter((p) => original[p] !== null)
  const lint = existing.length ? run('npx', ['oxlint', ...existing]) : null
  if (lint) return `oxlint:\n${lint}`
  const types = tsc()
  return types ? `tsc:\n${tail(types)}` : null
}

// Lint, type-check and run the tests related to the changed files.
// Returns null when all pass, else { text } to send back, with outside: true when
// only files junior may not edit fail tsc (no point asking again).
function check(paths) {
  const code = codeOf(paths)
  if (code.length === 0) return null
  const lint = run('npx', ['oxlint', ...code])
  if (lint) return { text: lint }
  const types = tsc()
  if (types) {
    const mine = tscErrorsFor(types, code)
    return mine ? { text: tail(mine) } : { text: `tsc fails outside the edited files:\n${tail(types)}`, outside: true }
  }
  const tests = run('npx', ['vitest', 'related', '--run', '--passWithNoTests', ...code])
  return tests ? { text: tests } : null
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
  // Same brief and same checks as the haiku agent, so one brief works for both.
  const text = process.stdin.isTTY ? '' : readFileSync(0, 'utf8')
  const problems = briefProblems(text)
  if (problems.length) { console.log(`JUNIOR: REFUSED · brief ยังไม่ครบ\n- ${problems.join('\n- ')}`); process.exit(2) }
  const brief = parseBrief(text)
  args.task = `${brief.Do}\n\nDON'T: ${brief["Don't"]}\nDONE WHEN: ${brief['Done when']}`
  args.edit = listFiles(brief.Edit)
  args.ref = brief.Read === 'none' ? [] : listFiles(brief.Read)
  if (provider === 'ollama' && !(await ollamaUp())) {
    console.log(`JUNIOR: UNAVAILABLE · ต่อ PC (${OLLAMA}) ไม่ได้ · ส่ง brief เดิมให้ Agent junior (haiku)`)
    process.exit(3)
  }

  const badRef = checkRefs(args.ref)
  if (badRef) { console.log(`JUNIOR: REFUSED · ${badRef}`); process.exit(2) }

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
  const refs = []
  for (const r of args.ref) {
    const t = parseTarget(r)
    const c = read(t.path)
    const problem = c === null ? `ไม่มีไฟล์ Read ${t.path}`
      : t.end > c.split('\n').length ? `Read ${t.path} มีไม่ถึงบรรทัด ${t.end}` : null
    if (problem) { console.log(`JUNIOR: REFUSED · ${problem}`); process.exit(2) }
    refs.push({ path: r, content: sliceLines(c, t), exports: t.start === undefined ? [] : exportsOf(c) })
  }
  size += refs.reduce((n, r) => n + r.content.length, 0)
  if (size > MAX_CONTEXT_CHARS) {
    console.log(`JUNIOR: REFUSED · ไฟล์รวมราว ${size} ตัวอักษร เกิน ${MAX_CONTEXT_CHARS} งานนี้ใหญ่เกิน junior`)
    process.exit(2)
  }

  const dirty = preflight(paths, original)
  if (dirty) {
    console.log('JUNIOR: REFUSED · working tree มี error อยู่ก่อนแล้ว แก้ error เดิมก่อนเรียก junior (worktree ใหม่ที่ยังไม่ได้ npm ci ก็ขึ้นแบบนี้)')
    console.log(tail(dirty, 1500))
    process.exit(2)
  }

  let feedback = null
  let ok = false
  let attempt = 0
  let down = null
  let cutOff = null
  const started = Date.now()
  const who = provider === 'groq' ? 'groq' : 'qwen'
  scoreLog({ event: 'start', model: who, edit: args.edit })

  // One model call per target: a 7b model answers only the first of several files.
  // A target that applied cleanly is not asked again unless the checks fail.
  let pending = [...targets]
  for (attempt = 1; attempt <= args.retries + 1; attempt++) {
    const errors = []
    const stillPending = []
    for (const t of pending) {
      let err
      try {
        err = await editOne(t, args.task, refs, feedback, attempt, original[t.path])
      } catch (e) {
        // Cut-off answer: a plain FAIL, but retrying can't help.
        if (e instanceof CutOff) { cutOff = e.message; break }
        // The model is unreachable: stop, and restore the files below like any other failure.
        down = e.message
        break
      }
      if (err) { errors.push(err); stillPending.push(t) }
    }
    if (cutOff) { feedback = cutOff; writeLog(`\n##### cut off\n${cutOff}\n`); attempt++; break }
    if (down) { feedback = down; writeLog(`\n##### unavailable\n${down}\n`); break }
    if (errors.length) {
      feedback = errors.join('\n\n')
      pending = stillPending
    } else {
      const failed = check(paths)
      if (!failed) { ok = true; break }
      feedback = failed.text
      // Junior may not edit the failing files: stop now. attempt++ so FAIL reports this round.
      // Junior may not edit the failing files: stop now. attempt++ so FAIL counts this round.
      if (failed.outside) { writeLog(`\n##### feedback ${attempt}\n${feedback}\n`); attempt++; break }
      pending = [...targets]
    }
    writeLog(`\n##### feedback ${attempt}\n${feedback}\n`)
  }

  const secs = Math.round((Date.now() - started) / 1000)
  const used = provider === 'groq' ? `groq ${GROQ_MODEL}` : `ollama ${MODEL}`
  const via = fallbackNote && provider === 'ollama' ? `${used} (สลับจาก Groq: ${fallbackNote.slice(0, 120)})` : used
  if (!ok) {
    if (!args.keep) {
      for (const [p, c] of Object.entries(original)) {
        if (c === null) { if (existsSync(p)) execFileSync('rm', [p]) } else writeFileSync(p, c)
      }
    }
    if (down) {
      console.log(`JUNIOR: UNAVAILABLE · ${tail(down, 300)} · ${args.keep ? 'เก็บไฟล์ไว้' : 'คืนไฟล์เดิมแล้ว'} · ส่ง brief เดิมให้ Agent junior (haiku)`)
      console.log(`log: ${log}`)
      process.exit(3)
    }
    scoreLog({ event: 'check', model: who, ok: false, files: paths, rounds: attempt - 1, secs })
    console.log(`JUNIOR: FAIL · ${attempt - 1} รอบ · ${secs} วินาที · ${via} · ${args.keep ? 'เก็บไฟล์ไว้' : 'คืนไฟล์เดิมแล้ว'}`)
    console.log(`log: ${log}`)
    console.log(`ปัญหาล่าสุด:\n${tail(feedback, 1500)}\nส่ง brief เดิมให้ Agent junior (haiku)`)
    process.exit(1)
  }
  // Scored like junior:check, so qwen and haiku compare fairly.
  const clean = paths.every((p) => read(p) !== original[p] && !shortcuts(p, read(p)).length)
  scoreLog({ event: 'check', model: who, ok: clean, files: paths, rounds: attempt, secs })
  console.log(`JUNIOR: PASS · ${attempt} รอบ · ${secs} วินาที · ${via} · lint + tsc + vitest related ผ่าน`)
  console.log(`log: ${log}`)
  // Everything the reviewer needs, so no second command is spent on reading it.
  const warnings = paths.flatMap((p) => findWarnings(p, original[p], read(p)))
  if (warnings.length) console.log(`\n⚠️ ต้องดู:\n${warnings.join('\n')}`)
  for (const p of paths) {
    // git diff shows nothing for untracked files.
    const diff = original[p] === null ? '' : execFileSync('git', ['diff', '-U1', '--', p], { encoding: 'utf8' }).trim()
    if (!diff) console.log(`\n--- ไฟล์ใหม่ ${p}\n${reviewText(p, read(p))}`)
    else console.log(`\n${diff.length <= 8000 ? diff : `${diff.slice(0, 8000)}\n... ยาวเกิน ดูที่เหลือด้วย: git diff -- ${p}`}`)
  }
}

main().catch((e) => { console.log(`JUNIOR: ERROR · ${e.message}`); process.exit(2) })
