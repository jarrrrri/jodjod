# จดจ่าย

React (Vite) + TypeScript + Tailwind + Zustand + Supabase · `npm test` · `npm run lint` · `npm run build`

- Pushing to `main` deploys to GitHub Pages immediately. Never commit or push to main directly; all work goes through a PR.
- Regression (`/regression`, Playwright e2e) runs only when the user types it; agents never start it. Every new feature or changed flow adds or updates its flow in `docs/REGRESSION.md`; the e2e spec is optional (if skipped, `ba` opens a follow-up ticket).
- Only `/merge` merges PRs (skill in `.claude/skills/merge`). Every other session and agent stops once its PR is open. If the user asks you to merge, run that skill.
- **PR ready = tell the merge desk.** Once your PR is open, its checks pass and (for code) the reviewer verdict "ready to merge" is on the board, the main session sends one `SendMessage` to the session named `Merge desk` (`ListAgents`): `PR #<n> ready · <branch> · migration: none/<file> · depends on: none/#<n>`. Send it again after pushing fixes. If there is no such session, tell the user the PR is ready for `/merge`. Subagents don't send it; they hand off to their main session.
- Never put real data from statements or slips (names, card numbers, addresses) in code, tests or commits.
- Write docs, tickets, the team board and commit messages in English (saves tokens). UI text stays Thai. Reply to the user in the language they write in.

## Parallel sessions

1 session = 1 worktree = 1 branch = 1 task

- Before editing, check you are in your own worktree (`git worktree list`, `git branch --show-current`). If you are in the main checkout on main, create a new worktree first. Never edit files in the main checkout.
- Never `git switch` or `git checkout` another branch in a worktree that isn't yours.
- Branch names: `fix/...` bug fixes, `feat/...` new features, `test/...` tests only, `docs/...` requirements and backlog.
- `docs/BACKLOG.md` and `docs/BACKLOG-DONE.md`: code PRs never edit them. `/merge` records finished tickets; `ba` adds and changes tickets, with at most one open PR touching these files at a time.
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
1. **Before starting:** read the board, check nobody is editing the same files, then write what you will do and which files or areas you will touch.
2. **Done or handing off:** what you did, files changed, test results, who it goes to next.
3. **Blocked:** what you're stuck on and who you're waiting for.

How
- Append only, with `cat >> "$BOARD" <<'EOF'`. Never Edit or Write the whole file: several sessions may write at once.
- Never edit or delete other people's entries.
- Keep it short, no real statement or slip data.
- Time from `date '+%Y-%m-%d %H:%M'`.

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

- `ba` writes requirements and tickets in `docs/BACKLOG.md`, no code · `bug-fixer` fixes bugs · `feature-dev` new features · `tester` writes and runs tests · `reviewer` reviews, read-only
- Status of all work: type `/pm` (skill in `.claude/skills/pm`, runs in the main session, can ping sessions that haven't updated the board, read-only)
- Normal flow: (ba if there is no ticket or it's unclear) → bug-fixer or feature-dev → tester → reviewer → open PR (ticket number in the title) → message `Merge desk` → `/merge`
- Every agent updates the board when starting, when done or handing off, and when blocked.

## Token saving

- Never read all of `docs/BACKLOG.md`. Read only the "สถานะรวม" (overview) table and the ticket you're working on (`grep -n '^### JJ-'` then `sed -n` for that range). Finished tickets live in `docs/BACKLOG-DONE.md`.
- All agents default to sonnet. Pass `model: "opus"` to Agent only for L tasks, anything touching money or calculations (`src/lib/calculators.ts`, statement parsers), migrations, RLS or auth.
- S tasks touching at most 2 files and none of the above: the main session does them itself, then runs `npm test` and `npm run lint`. Don't spin up every agent in the chain.
- junior-dev (Groq, then qwen on the home PC; costs no Claude tokens): when taking a ticket, split off sub-tasks whose code will be ~3x longer than the instruction or more (mostly tests of pure functions, fixed lists, mappings) and that don't touch forbidden files. Send `npm run junior -- "task" <file:start-end>` and review only `git diff`. Do 1–3 line edits yourself; the instruction would be as long as the code. On `FAIL`, do it yourself right away, never resend. On `UNAVAILABLE` (Groq and PC both down), give the same instruction to `Agent` with `model: "haiku"`. No separate step or agent for splitting. Details in `docs/JUNIOR.md`.
