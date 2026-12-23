---
name: regression
description: Runs the whole-app Playwright regression suite (e2e/) and reports the result. Only when the user types /regression (all), /regression <feature or tag> (e.g. wallets, smoke) or /regression #<PR number>. Never start it on your own.
disable-model-invocation: true
---
Runs in the main session. Reads and runs only: never edit code, commit, push or open PRs. Reply in the user's language. Flow list and how the suite works: `docs/REGRESSION.md`.

Arguments
- none: all flows
- a feature folder or tag (`wallets`, `chat-logger`, `smoke`): `node e2e/record-run.mjs <name>` runs `--grep @<name>`
- `#<n>`: that PR's head, in a temporary worktree (step 2)

## 1. Board

Append a `started` entry (heading `## <time> · regression · <branch or PR>`) to `"$(git rev-parse --path-format=absolute --git-common-dir)/../.claude/team-board.md"`, append only.

## 2. Where to run

- Not a PR: the current worktree. Make sure it has `node_modules` (`npm ci` if not).
- PR `#<n>`: `git fetch -q origin pull/<n>/head:refs/remotes/origin/pr-<n>`, then `git worktree add .claude/worktrees/regression-pr-<n> origin/pr-<n> --detach`, `cd` into it, `npm ci`. This worktree is yours: remove it at the end (`git worktree remove --force`), even if a step failed. Never touch other worktrees.

## 3. Checks, then the suite

Run in this order, and keep going when one fails so the report is complete:
1. `npm test`, `npm run lint`, `npm run build`
2. `npx playwright install chromium` (quick when already installed)
3. `npm run e2e:record -- <scope>` (leave the scope out for all). It runs the suite, stores the result, prints the summary table, the compare with the previous run of the same scope (NEW / STILL FAILING / fixed) and the coverage gaps. A non-zero exit means a test failed; that is a result, not an error of yours.

Results are kept outside git in the main checkout, `.claude/regression-runs/`: `HISTORY.md` (one line per run, forever) and one folder per run with `summary.md`, `results.json`, `report/` (html with traces; only the newest 20 runs keep it).

## 4. Report

In the user's language: pass/fail counts for `npm test`, lint, build and the e2e run; a table of the failed flows (id, title, one-line reason, NEW or STILL FAILING) and the flows fixed since last time; the coverage gaps; the path of the run folder and `npx playwright show-report "<run>/report"`.

For every failure: open the trace or the error in `results.json` / the run folder, say whether the app or the test is probably wrong and why (a changed Thai label or layout means the page object in `e2e/pages/` is stale; a wrong number or missing element means a real bug), and suggest a ticket for `ba` (title and 1-line description). Don't fix anything.

## 5. Board

Append a `done` entry: scope, commit, passed/total, failed flow ids, run folder. Then remove the PR worktree if you made one.
