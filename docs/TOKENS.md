# Token use

Goal: about 40% fewer tokens per merged PR than the baseline below. The rules live in CLAUDE.md "Token saving"; this file explains why and how to measure.

## Measure

```bash
npm run tokens -- --since 2026-12-21 --until 2026-12-24 --top 10
```

The script reads the Claude Code transcripts for this repo (main checkout, worktrees, subagents) under `~/.claude/projects`, plus finished sessions that auto-close moved to `~/.claude/session-archive` and old merge desks in `~/.claude/merge-desk-old`, and counts input + output + cache write + cache read per API message. It prints totals by kind and model, the largest sessions, and **tokens per merged PR**, the number to compare. Totals alone fall when less work gets done.

The **By task** section says what turns were for, from their tool calls (CI / PR polling, test / lint / build, team board, git / PR, read code, edit code, agents / messages, ...; turns with no tool call show as "no tool"). A turn's tokens are split evenly across its calls, so the rows add up to the total. Use it to measure automation: run the same window length before and after a change and compare that row and tokens per merged PR. A row is an upper bound on what automating it saves: some of those turns (a test run inside a fix loop, say) would happen anyway. Categories live in `TASKS` at the top of the script; the first match wins, so a command that does several things (open a PR, then append to the board) counts under the earlier rule. Rule order moves rows by tens of millions: keep it fixed between a before and an after run.

Baseline, 2026-12-21 to 2026-12-24: 565M tokens.
- main sessions 71%, average context 128k–181k per turn
- subagents 24%, 80% of them on opus
- headless night runs 5%, 1.3–4.4M per ticket

## Where the tokens went, and the rule for each

| Finding (baseline) | Rule |
|---|---|
| Every turn re-reads the context, and 80% of main-session input came from turns over 100k. Desk sessions ran to 360k. | One task per session, `/clear` after the PR. The status line turns red at 200k. Auto-compact is set to 52% of the window (about 208k of 400k). |
| A fresh headless worker cost 1.3–4.4M per ticket; similar work in a long main session cost 10–33M. | Ready tickets run through `scripts/dispatch.sh`. |
| Messages from other sessions caused 466 turns, 18% of main-session input: each one woke a session with a 200k+ context to answer a few lines. | Progress and ready PRs go on the board as `PR #<n> ready` lines. The merge desk runs `scripts/merge-queue.mjs auto`, which uses no tokens while it waits or merges. `/pm` asks at most 3 sessions. |
| Whole-file Reads averaged 20k tokens and then stayed in context for every later turn. Browser screenshots added about 1M. | `grep -n`, then read ranges. Pipe test, lint and build output through `tail`. Do multi-step browser checks in a subagent. |
| Each subagent spawn starts at ~35k. One ticket used up to 4 agents plus repeat reviews. | No separate tester for S/M work. One reviewer run per PR, and agents get briefed with files and line ranges. |

## Tools

- `scripts/statusline.mjs`: status line with the model and context size. It is set in `.claude/settings.json`.
- `scripts/dispatch.sh JJ-xx <branch> [--model opus] [--review-model opus] [--note "..."]`: puts the ticket in a worktree, writes the headless permissions to `settings.local.json` and runs `claude -p` with the ticket text inlined, so the worker never opens `docs/BACKLOG.md`. Workers start lean (`--strict-mcp-config --disable-slash-commands --tools Bash,Read,Edit,Write,Grep,Glob,Agent`): measured start context 36.5k -> 15.6k. When the worker exits, the script copies its board note to the board. Logs go to `~/.claude-dispatch/<ticket>.log`. Night runs can chain `dispatch.sh` calls instead of hand-written prompts.
- `scripts/merge-queue.mjs plan | run | auto | stop`: the merge desk's routine work in one command; it wakes the desk only when someone must look. Baseline 2026-12-24 09:36 to 2026-12-25 13:07: 7.2 desk turns and 0.44M tokens per merged PR. Rules in `merge-queue-lib.mjs`, tests in `merge-queue.test.mjs`.
- `scripts/ctx-guard.mjs` (hooks in `.claude/settings.json`) enforces the session rules on every model. `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` is a percent of the model's context window, so it fires later on models with a bigger window; on 2026-12-24 an opus-5-6 session reached 295k without compacting. The guard reads the context size from the transcript instead.
  - PreToolUse: blocks `Read` without `limit` (or with `limit` over 300) on a file over 300 lines, `cat` of files that add up to over 300 lines, and `sed -n A,Bp` spans over 300 lines. Piped output and heredocs pass.
  - PreToolUse: from 170k context, one warning per session to wrap up. From 200k, every tool call is blocked except git, gh, `npm test/lint/build` and board appends: write the board, then `/clear`.
  - UserPromptSubmit: past 150k, a prompt naming `JJ-xx` gets a reminder to dispatch it to a fresh worker.
  - Tune with `CTX_GUARD_WARN` / `CTX_GUARD_BLOCK` (tokens), switch off with `CTX_GUARD_OFF=1`, both in `.claude/settings.local.json` `env`.

## What a model switch does

Moving work from opus to sonnet does not cut token counts. It does cut usage quota and cost per token by a lot. Both are tracked here: the report shows the model for every row.

## CI / PR polling (JJ-163)

`scripts/pr-ready.sh <pr>` waits for a PR's checks inside Node (poll 20 s, timeout 20 min) and writes the `PR #<n> ready` board line when CLAUDE.md's definition holds. `dispatch.sh` runs it after every worker, `merge-queue.mjs plan` prints `checks:` per PR and the `deploy:` result, and the agent files and `/merge` / `pm` skills point to them instead of `gh pr checks` / `gh run` loops.

| | "CI / PR polling" row | Tokens per merged PR |
|---|---|---|
| Before (`node scripts/tokens.mjs`, 19–26 Dec, 909M total) | 115.9M (13%), about 1,500 calls | see `npm run tokens` for the same window |
| After (7 days of use, same TASKS rule order) | to fill by a follow-up board note | |

Target: the row down at least 50%. Keep the rule order in `TASKS` unchanged between the two runs.

