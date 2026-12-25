#!/usr/bin/env node
// Keeps only one "Merge desk" in the session list. /clear starts a new conversation but
// leaves the old transcript (still titled "Merge desk") in the history, so after
// `/merge auto` again the list shows two sessions with the same name.
//   SessionEnd hook (stdin JSON, reason "clear"): moves the cleared transcript away if
//     its latest title starts with "Merge desk".
//   node scripts/forget-merge-desk.mjs --sweep [--dry]: moves every "Merge desk"
//     transcript of this project except the ones a live session is using.
// Transcripts are moved to ~/.claude/merge-desk-old/, not deleted: move one back to
// ~/.claude/projects/<project>/ to restore it. The board and PRs hold the real record.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const trash = join(homedir(), '.claude', 'merge-desk-old')

const title = (file) => {
  let text = ''
  try { text = readFileSync(file, 'utf8') } catch { return '' }
  const all = [...text.matchAll(/"customTitle":"((?:[^"\\]|\\.)*)"/g)]
  return all.length ? all[all.length - 1][1] : ''
}
const isDesk = (file) => /^Merge desk/i.test(title(file))

const move = (file, dry) => {
  if (dry) return console.log(`would move ${basename(file)}`)
  mkdirSync(trash, { recursive: true })
  renameSync(file, join(trash, basename(file)))
  console.log(`moved ${basename(file)} -> ${trash}`)
}

const args = process.argv.slice(2)
if (args.includes('--sweep')) {
  const dry = args.includes('--dry')
  const project = join(homedir(), '.claude', 'projects', process.cwd().replace(/[^a-zA-Z0-9]/g, '-'))
  const sessDir = join(homedir(), '.claude', 'sessions')
  const live = new Set()
  for (const f of existsSync(sessDir) ? readdirSync(sessDir) : []) {
    if (!f.endsWith('.json')) continue
    try {
      const s = JSON.parse(readFileSync(join(sessDir, f), 'utf8'))
      process.kill(s.pid, 0) // throws if the process is gone
      live.add(s.sessionId)
    } catch { /* stale or unreadable */ }
  }
  const files = existsSync(project) ? readdirSync(project).filter((f) => f.endsWith('.jsonl')) : []
  for (const f of files) {
    if (live.has(f.replace(/\.jsonl$/, ''))) continue
    const p = join(project, f)
    if (isDesk(p)) move(p, dry)
  }
} else {
  let input = ''
  try { input = readFileSync(0, 'utf8') } catch { /* no stdin */ }
  let hook = {}
  try { hook = JSON.parse(input) } catch { process.exit(0) }
  const p = hook.transcript_path
  if (hook.reason === 'clear' && p && existsSync(p) && dirname(p).includes(join('.claude', 'projects')) && isDesk(p)) {
    // Auto mode belongs to the cleared conversation, so its merge queue ends with it.
    try { execFileSync(process.execPath, [join(dirname(fileURLToPath(import.meta.url)), 'merge-queue.mjs'), 'stop'], { timeout: 5_000, stdio: 'ignore' }) } catch { /* never block /clear */ }
    try { move(p, false) } catch { /* never block /clear */ }
  }
}
