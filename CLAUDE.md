# จดจ่าย

React (Vite) + TypeScript + Tailwind + Zustand + Supabase · `npm test` · `npm run lint` · `npm run build`

- Pushing to `main` deploys to GitHub Pages immediately. Never commit or push to main directly; all work goes through a PR.
- Regression (`/regression`, Playwright e2e) runs only when the user types it; agents never start it. Every new feature or changed flow adds or updates its flow in `docs/REGRESSION.md`; the e2e spec is optional (if skipped, `ba` opens a follow-up ticket).
- Only `/merge` merges PRs (skill in `.claude/skills/merge`). Every other session and agent stops once its PR is open. If the user asks you to merge, run that skill.
- **Never ask the user about merging, branches or PRs.** The user doesn't use git. No "merge now?", "open a PR?", "which branch?" questions and no offers to merge; decide these yourself by these rules. Ask the user only about the app itself (what it should do, UI text, data) and the few holds the merge desk raises.
- **Docs-only PRs merge fast.** A PR with only `.md` files outside `src/`, `supabase/`, `.github/`, `.claude/` and `CLAUDE.md` needs no reviewer and no queue approval; the merge desk merges it as soon as checks pass.
- **PR ready = one board line, no message.** Once your PR is open, its checks pass and (for code) the reviewer verdict "ready to merge" is on the board, append a line starting `PR #<n> ready · <branch> · migration: none/<file> · depends on: none/#<n>` to your board entry. Append it again after pushing fixes. The merge desk watches PRs and the board itself (`scripts/merge-queue.mjs`); don't `SendMessage` it, since every message wakes a session with a big context. Then tell the user in one Thai line, as a statement and not a question, that the work is done and the merge desk will put it live. If `ListAgents` shows no `Merge desk` session, add that they can open one with `/merge auto`.
- Never put real data from statements or slips (names, card numbers, addresses) in code, tests or commits.
- Write docs, tickets, the team board and commit messages in English (saves tokens). UI text stays Thai. Reply to the user in the language they write in.

## Parallel sessions

1 session = 1 worktree = 1 branch = 1 task

- Before editing, check you are in your own worktree (`git worktree list`, `git branch --show-current`). If you are in the main checkout on main, create a new worktree first. Never edit files in the main checkout.
- Never `git switch` or `git checkout` another branch in a worktree that isn't yours.
- Branch names: `fix/...` bug fixes, `feat/...` new features, `test/...` tests only, `docs/...` requirements and backlog.
- `docs/BACKLOG.md` and `docs/BACKLOG-DONE.md`: code PRs never edit them. `/merge` records finished tickets; `ba` adds and changes tickets (`tester` opens bug tickets it finds itself), with at most one open PR touching these files at a time.
- Don't edit a file that another unmerged task is editing. If you must, tell the user first.

## Migrations (supabase/migrations)

- Never edit a migration already merged to main; always create a new file.
- Before picking a number, `git fetch` and check the highest number on main and on every other open branch (`git ls-tree -r --name-only origin/<branch> supabase/migrations`), then use the next one so two sessions never share a number.
- Every file uses begin/commit and `if not exists`; every new table enables RLS and has policies.
- Every new table holding user data needs `user_id ... references auth.users on delete cascade` so deleting an account deletes all its data.

## Team board: update every time you work

Every session and agent writes to one file, `.claude/team-board.md` in the main checkout. It is not in git; find it from any worktree with

```bash
BOARD="$(git rev-parse --path-format=absolute --git-common-dir)/../.claude/team-board.md"
```

Update it
1. **Before starting:** read the board's tail (`tail -60`) and `grep -n` your files or branch, never the whole file; check nobody is editing the same files, then write what you will do and which files or areas you will touch.
2. **Done or handing off:** what you did, files changed, test results, who it goes to next.
3. **Blocked:** what you're stuck on and who you're waiting for.

How
- Append only, with `cat >> "$BOARD" <<'EOF'`. Never Edit or Write the whole file: several sessions may write at once.
- Never edit or delete other people's entries.
- Keep it short, no real statement or slip data.
- Time from `date '+%Y-%m-%d %H:%M'`.
- Entries older than 12 hours, except branches with an open PR or worktree, move to `.claude/board-archive/<date>.md` every 10 minutes (`scripts/board-rotate.mjs`, run by the auto-close job). `grep` there for history.

Format
```
## 2026-12-21 17:05 · bug-fixer · fix/slip-amount
Status: started | done | handoff | blocked
Task: ttb slip amount misread when it has a comma
Files: src/lib/multiParser.ts, src/lib/multiParser.test.ts
Migration: none
Tests: npm test 142/142 pass
Next: tester checks amounts over 1 million
```

When opening a PR, summarize that branch's board entries in the PR description.

## Agent team (.claude/agents)

- `ba` writes requirements and tickets in `docs/BACKLOG.md`, no code · `bug-fixer` fixes bugs · `feature-dev` new features · `tester` writes and runs tests and opens tickets for bugs it finds · `reviewer` reviews, read-only
- Screen and flow designs: type `/design` (skill in `.claude/skills/design`, main session, builds claude.ai designs from the code and the จดจ่าย Design System artifact)
- Status of all work: type `/pm` (skill in `.claude/skills/pm`, runs in the main session, can ping sessions that haven't updated the board, read-only)
- Normal flow: (ba if there is no ticket or it's unclear) → `scripts/dispatch.sh` worker, or bug-fixer / feature-dev → reviewer once → open PR (ticket number in the title) → `PR #<n> ready` board line → `/merge`. A separate tester only for L tasks or money/calculation code; otherwise the dev runs and extends the tests itself.
- Every agent updates the board when starting, when done or handing off, and when blocked.

## Token saving

Every turn re-reads the whole context, so a session's size costs more than anything it does. Measure with `npm run tokens` (main number: tokens per merged PR). Details in `docs/TOKENS.md`.

- **Short sessions.** One task per session. Once its PR is open or the task is done, stop and tell the user to `/clear` or start a new session; never take a second task in a session that is past 150k. The status line shows the context size and turns red at 200k: finish the current step, write the board, and stop. Auto-compact fires at about 208k (`CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` in `.claude/settings.json`).
- **Ready tickets go to a worker.** A ticket that is ready with clear acceptance criteria runs in a fresh headless worker: `scripts/dispatch.sh JJ-xx <branch>` (Bash `run_in_background: true`; you are told when it exits). Money or calculation tickets: add `--model opus --review-model opus`. Read only the last lines it prints, the board and the PR, never the full log. Keep in the main session: unclear tickets, design talk with the user, migrations, RLS and auth.
- **No status messages between sessions.** Progress, handoffs and ready PRs go on the board. `SendMessage` another session only when you are blocked on something only it can do.
- **Few, briefed agents.** Each spawn starts cold at ~35k and re-reads the code. Brief it with the ticket text, files and line ranges so it doesn't search. One reviewer run per PR; run it again only if logic changed after its verdict.
- **Read narrow.** `grep -n` first, then `sed -n` or Read with offset/limit. Never Read a file over 300 lines whole, and never `cat` source or docs files. Pipe `npm test`, `npm run lint` and `npm run build` through `tail -30`, and open more only to read a failure.
- **Browser checks stay out of the main context.** Prefer `get_page_text` / `read_page` to screenshots. For a check of more than 2 or 3 steps, have a subagent drive the browser and report in text.
- Never read all of `docs/BACKLOG.md`. Read only the "สถานะรวม" (overview) table and the ticket you're working on (`grep -n '^### JJ-'` then `sed -n` for that range). Finished tickets live in `docs/BACKLOG-DONE.md`.
- All agents default to sonnet. Pass `model: "opus"` to Agent only for L tasks, anything touching money or calculations (`src/lib/calculators.ts`, statement parsers), migrations, RLS or auth. `ba`, `tester` and `reviewer` stay on sonnet unless the diff touches money, calculations, migrations, RLS or auth.
- S tasks touching at most 2 files and none of the above: the main session does them itself (except junior-sized sub-tasks, which still go to junior, next rule), then runs `npm test` and `npm run lint`. Don't spin up every agent in the chain.
- **Small code goes to `junior`: Qwen on the home PC first, else the haiku agent.** Run `npm run junior -- "task" <file> --ref <file>`; on `UNAVAILABLE` (PC off) or `FAIL`, send it to the `junior` haiku agent (`docs/JUNIOR.md`). When you take a ticket, list its sub-tasks and send junior each one that is fully specified, touches at most 3 files, no money, calculation, store, auth or migration code, and is longer than its brief: mostly tests of pure functions, fixed lists, mappings, UI text. Do 1–3 line edits yourself. Brief the agent as `Edit / Read / Do / Don't / Done when` (`docs/JUNIOR.md`); a hook rejects incomplete briefs. Afterwards run `npm run junior:check -- <files>` and read the diff yourself; never trust its "PASS" alone. On a fail, first fix the brief, then send it once more with `model: "sonnet"`; if that fails, do it yourself. In your board entry write `Junior: <n> sent, <n> passed` or `Junior: none, <reason>`.
