#!/usr/bin/env node
// Token report from Claude Code transcripts for this repo (main checkout, worktrees, subagents).
// Usage: npm run tokens -- [--since 2026-12-21] [--until 2026-12-24] [--top 10]
// Counts input + output + cache write + cache read per API message (deduplicated by message id).
import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { join, basename, dirname } from 'node:path'
import { homedir } from 'node:os'
import { execSync } from 'node:child_process'

const args = process.argv.slice(2)
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def }
const day = (s) => new Date(`${s}T00:00:00`)
const since = opt('since') ? day(opt('since')) : new Date(Date.now() - 7 * 864e5)
const until = opt('until') ? new Date(day(opt('until')).getTime() + 864e5) : new Date()
const top = Number(opt('top', 10))
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const root = dirname(execSync('git rev-parse --path-format=absolute --git-common-dir').toString().trim())
const prefix = root.replace(/[/.]/g, '-')
const projects = join(homedir(), '.claude', 'projects')
const dirs = readdirSync(projects).filter((d) => d === prefix || d.startsWith(`${prefix}-`))

function* jsonl(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    const st = statSync(p)
    if (st.isDirectory()) yield* jsonl(p)
    else if (name.endsWith('.jsonl') && st.mtime >= since) yield p
  }
}

const groups = new Map() // "kind · model" -> totals
const sessions = []
const add = (key, u) => {
  const g = groups.get(key) ?? { turns: 0, out: 0, input: 0 }
  g.turns++; g.out += u.out; g.input += u.input
  groups.set(key, g)
}

for (const d of dirs) {
  const where = d === prefix ? 'main checkout' : `worktree ${d.slice(prefix.length + 1).replace(/^-claude-worktrees-/, '')}`
  for (const file of jsonl(join(projects, d))) {
    const isSub = file.includes('/subagents/')
    let agent = 'main session'
    if (isSub) {
      const meta = file.replace(/\.jsonl$/, '.meta.json')
      try { agent = `subagent ${JSON.parse(readFileSync(meta, 'utf8')).agentType ?? '?'}` } catch { agent = 'subagent ?' }
    }
    const seen = new Set()
    let total = 0, turns = 0, maxCtx = 0, title = ''
    for (const line of readFileSync(file, 'utf8').split('\n')) {
      if (!line) continue
      let r
      try { r = JSON.parse(line) } catch { continue }
      const m = r.message
      if (!title && r.type === 'user' && typeof m?.content === 'string') title = m.content.slice(0, 60).replace(/\s+/g, ' ')
      if (!m?.usage || seen.has(m.id)) continue
      const ts = r.timestamp ? new Date(r.timestamp) : null
      if (ts && (ts < since || ts >= until)) continue
      seen.add(m.id)
      const u = m.usage
      const input = (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
      const out = u.output_tokens ?? 0
      if (!input && !out) continue
      const model = (m.model ?? '?').replace(/^claude-/, '')
      add(`${isSub ? agent : (where === 'main checkout' ? 'main session' : 'worktree session')} · ${model}`, { input, out })
      total += input + out; turns++; maxCtx = Math.max(maxCtx, input)
    }
    if (turns && !isSub) sessions.push({ total, turns, maxCtx, where, id: basename(file).slice(0, 8), title })
  }
}

const M = (n) => `${(n / 1e6).toFixed(1)}M`
const grand = [...groups.values()].reduce((s, g) => s + g.input + g.out, 0)
console.log(`Tokens ${ymd(since)} .. ${ymd(new Date(until - 1))}: ${M(grand)}`)
console.log('\nBy kind · model')
for (const [k, g] of [...groups].sort((a, b) => (b[1].input + b[1].out) - (a[1].input + a[1].out))) {
  const t = g.input + g.out
  console.log(`  ${M(t).padStart(7)} ${((t / grand) * 100).toFixed(0).padStart(3)}%  ${k}  (${g.turns} turns, avg ctx ${Math.round(g.input / g.turns / 1000)}k, out ${M(g.out)})`)
}
console.log(`\nTop ${top} sessions (red flag: max ctx over 150k)`)
for (const s of sessions.sort((a, b) => b.total - a.total).slice(0, top)) {
  console.log(`  ${M(s.total).padStart(7)} turns=${String(s.turns).padStart(4)} maxctx=${String(Math.round(s.maxCtx / 1000)).padStart(3)}k  ${s.id} ${s.where}  ${s.title}`)
}

// Main metric: tokens per merged PR in the same window.
try {
  const q = `merged:${ymd(since)}..${ymd(new Date(until - 1))}`
  const prs = JSON.parse(execSync(`gh pr list --state merged --search "${q}" --limit 300 --json number`, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString())
  console.log(`\nMerged PRs: ${prs.length} · tokens per merged PR: ${prs.length ? M(grand / prs.length) : '–'}`)
} catch {
  console.log('\nMerged PRs: gh not available')
}
if (!existsSync(projects)) console.log('No transcripts found')
