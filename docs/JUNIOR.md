# junior: hand small tasks to haiku

`junior` is a Claude Code agent on haiku (`.claude/agents/junior.md`). It reads files, edits and runs the checks itself. On 2026-12-25 it passed 2 of 2 test-writing tasks that the old Groq script had failed. Code edits are not proven yet, so this is a trial: `npm run junior:score` shows the first-try pass rate. After 10 checked tasks, keep it at 8 passes or more; otherwise drop it.

## Brief

Junior sees only the brief, not your conversation. One path per line or comma, no comments in Edit and Read. `Read: none` is allowed.

```
Edit: src/lib/dates.test.ts
Read: src/lib/dates.ts:10-48
Do: Create vitest tests for addDays(date, n). Cases: (new Date(2026,0,31), 1) -> 1 Feb 2026; (new Date(2026,0,1), 0) -> same day; (new Date(2026,11,31), 1) -> 1 Jan 2027.
Don't: change dates.ts; add other cases.
Done when: 3 tests pass, tsc and lint are clean.
```

- Read the code before you write the brief, and work out expected values from the ticket, not from what the code returns today.
- The code under test goes in Read, never in Edit (this is what broke JJ-83).
- For an edit, quote the exact text to change and what it becomes.
- One task per brief. If the brief is as long as the code, write the code.

`scripts/junior-brief.mjs` runs as a hook and rejects a brief with a missing part, a forbidden or money file, a path that does not exist, a test task with under 3 `->` cases, or vague wording. It cannot tell whether an expected value is right: that stays your job.

## After

1. Do not edit files while junior works, so the check can tell whose change is whose.
2. `npm run junior:check -- <files in Edit>`: runs related tests, tsc and lint, and flags skipped tests, switched-off checks and files changed outside the task. It logs the result to `~/.claude-dispatch/junior.jsonl`.
3. Read the diff against the brief. For tests, compare every expected value.
4. On a fail, fix the brief if it was wrong, then send it once more with `model: "sonnet"`. If that fails too, do it yourself.

# Old script (Groq and home PC)

No agent uses this any more; `npm run junior` still works by hand. It lost to an 8,000 tokens per minute limit and strict answer formats.


junior-dev is a cheap non-Claude model, tried in this order:

1. Groq's free tier (`openai/gpt-oss-120b`) when a key is set.
2. Ollama on the home PC (`qwen35-cpu:latest`, qwen3.5 9B, set by `OLLAMA_HOST`/`JUNIOR_MODEL` in the main checkout's `.env.local`). The PC is not always on.
3. Both down: `JUNIOR: UNAVAILABLE`. Claude hands the same instruction to an `Agent` with `model: "haiku"` instead of doing it on its own model.

 It costs no Claude tokens. Use it for small tasks that can be specified precisely, then have Claude review only the diff.

It is not an agent in `.claude/agents`, because Claude Code agents can't use non-Claude models. The main session and the `tester` agent call it through a script instead.

## First-time setup

Groq (recommended: faster, a 120B model, no local queue between sessions):

1. Get a free key at console.groq.com.
2. Add `GROQ_API_KEY=...` to `.env.local` in the **main checkout** (not in git; every worktree reads it from there).

Ollama (tier 2) runs on the home PC, reached over the LAN; nothing runs on the Mac. Without `OLLAMA_HOST` the script tries `localhost:11434`.

Settings (env var or `.env.local`): `GROQ_MODEL=...` changes the Groq model (list yours: `GET https://api.groq.com/openai/v1/models`; `llama-3.3-70b-versatile` is gone); `JUNIOR_PROVIDER=ollama` forces local; `JUNIOR_MODEL=...` and `OLLAMA_HOST=...` set the local model and address (also read from `.env.local`); thinking is off by default (`JUNIOR_THINK=1` turns it on: a trivial task took 90 s with thinking vs 3 s without on the PC's CPU, same answer).

How the switch works:
- A 429 with `retry-after` of 90 s or less: wait and retry Groq, up to 180 s of waiting per run.
- Any other Groq failure (bad key, request too big for the free tier, retired model, outage): switch to the PC for the rest of that run. If the PC doesn't answer within 3 s, stop with `UNAVAILABLE`.
- `--exact` is no longer needed (qwen3.5 9B passed the 17-case displayName task in 1 round, 54 s, where qwen2.5-coder 7B took 2 rounds, 94 s); it is accepted and ignored. The output line shows which model ran and why it switched; the log has every Groq error and which provider gave each answer.
- Free-tier limits are shared by every session and run. Large requests (near the 60,000-character cap) may exceed the per-minute token limit and fail. Seen on 2026-12-23: 8,000 tokens per minute for `gpt-oss-120b`, prompt included. A single request over that gets a 413 at once and waiting does not help, so pass big files such as `src/lib/calculators.ts` as `--ref file:start-end`. After a 413, resending once with smaller refs is fine (nothing was generated).
- Code in the given range and `--ref` files leaves the machine. That's acceptable because test data is fake (CLAUDE.md), and forbidden files are still refused before anything is sent.

## Usage

```bash
npm run junior -- "task" <file or line range>... [--ref <read-only file or range>] [--retries 2] [--keep]
```

- Files over 150 lines need a line range, e.g. `src/features/x/Form.tsx:235-245`. Find line numbers with `grep -n` first. junior sees that range plus 12 lines either side.
- Short or new files (e.g. test files) can be sent whole.
- At most 3 files per task, one range per file.
- New files and `*.test.*` files are answered as a whole file (code fences and a missing `=== END` are fine). An answer that leaves an existing test file with fewer tests is rejected. Other existing files still need SEARCH/REPLACE or a line range.
- Test files get extra prompt rules (import from vitest, no unused imports, no jest-dom), so the task need not repeat them.
- **Always pass the ticket's test criteria as `--ref`** (the acceptance item that lists the cases). Without it junior writes a couple of generic cases (JJ-49: 2 of ~10 required).
- **Don't retype cases a ticket already lists.** Point at them: `npm run junior -- "write vitest tests for payoffOrder covering the acceptance criteria in the reference" src/lib/payoffOrder.test.ts --ref docs/BACKLOG.md:120-131 --ref src/lib/calculators.ts`. `.env*`, `.claude/`, PDFs and real statement folders are refused as `--ref`.
- A ranged `--ref` also sends the list of names that file exports, so imports still resolve. Include the range that defines each type the test must build.
- Pass only the `--ref` files needed: smaller requests hit the Groq limit less often.
- **Before calling junior, your own code must pass `tsc`** (and lint for the files junior edits). The script checks this first and stops with `JUNIOR: REFUSED · working tree มี error อยู่ก่อนแล้ว` if not, so no rounds are wasted. A fresh worktree without `npm ci` fails this too (missing `@playwright/test` types). Typical cause: you call junior for tests before cleaning up the component you just changed (JJ-49: leftover unused imports in `CardsTab.tsx` made all 3 rounds fail).
- The script sends one file at a time, writes the result, then runs `oxlint`, `tsc` and `vitest related`. On failure it sends the errors back to the model for up to `--retries` rounds (default 2). Only tsc errors in the files junior edits are sent back; if tsc fails only in other files, the run stops at once with `FAIL`. This costs no Claude tokens.
- If it still fails, the script restores all original files (pass `--keep` to keep them for inspection) and prints only the last problem and the log path.
- An answer cut off at the model's output limit stops the run at once with `FAIL` (`คำตอบยาวเกินจนโดนตัด`), since another round is cut off the same way. Split the task and resend. The log records every Groq error, the PC fallback check (`fallback → PC ...: up/down`) and why the run ended.

The first output line is one of
- `JUNIOR: PASS`: the output already holds what to review: `⚠️` warnings (type or lint checks switched off, skipped tests, tests without `expect`), then the diff, or for a new test file just its cases. No second command needed.
- `JUNIOR: FAIL`: the model answered but checks kept failing; files restored. Don't resend; Claude does it.
- `JUNIOR: UNAVAILABLE` (exit 3): Groq and the PC are both down; files restored. Send the same instruction and files to `Agent` with `model: "haiku"`, then review its diff as usual.
- `JUNIOR: REFUSED`: task not eligible (forbidden file, long file without range, or too big).

## Writing tasks that pass (from real trials)

- **Say exactly what changes to what**, e.g. "change `{c.card_name}` to `<span className="min-w-0 truncate">{c.card_name}</span>`". A vague "do the same as the chip above" makes qwen invent properties that don't exist.
- **Say what not to do**, e.g. "don't change conditions or variables, don't add new properties".
- **Keep the line range narrow.** Sent a whole 250-line file, qwen edits the wrong place.
- Trial results (JJ-34 item 3, truncating long card names in 2 files, MacBook Air M1):

  | Approach | Result |
  |---|---|
  | Whole file, SEARCH/REPLACE | failed 3 rounds, 8 minutes (wrong place) |
  | Line range, vague instruction | failed (invented a property, tsc caught it) |
  | Line range, exact "change X to Y" | passed first round, 49 seconds, correct diff |

- Trial, Groq vs local (17-case test file for `src/lib/displayName.ts`, same instruction): Groq `openai/gpt-oss-120b` passed first round in 7 seconds; qwen 7B failed 3 rounds in 98 seconds (ignored the reply format).

- Trial after whole-file replies and the vitest rules were added (2026-12-23; the older results above were mostly the script rejecting usable answers, not bad code):

  | Task (new test file) | Model | Result |
  |---|---|---|
  | displayName, 17 cases | qwen 7B | passed first round, 49 s (was: failed 3 rounds) |
  | displayName, 17 cases | Groq 120B | passed first round, 20 s |
  | payoffOrder, needs helper objects | Groq 120B | passed first round, 10 s |
  | slipCaption, one loosely worded case | qwen 7B | failed 3 rounds, 142 s: copied an argument wrong and invented expected values |

  So on qwen, give every case as exact input and output. Anything needing helpers or interpretation needs Groq.

## What junior can take

Eligible only if all hold: at most 3 files, you can say exactly what changes to what, no logic decisions.

**And it must pay off:** the resulting code should be ~3x longer than the instruction or more. In trials, instructions that made qwen pass were nearly as detailed as the diff. For a 1–3 line edit, writing the instruction costs about as many tokens as Claude editing it, plus waiting and reviewing.

| Sub-task | Worth it? |
|---|---|
| Tests of a pure function from the case list in the acceptance criteria (pass existing tests as `--ref`) | ✅ best: 5-line instruction yields 60–100 lines of tests |
| Fixed lists or mappings, e.g. bank chips (JJ-30), multiple text entries | ✅ |
| Small pure functions with a clear spec and input/output examples | ✅ |
| Repeated components or rows following a pattern, with an example as `--ref` | 🟡 worth a try |
| Editing 1–3 lines of copy, labels or Tailwind classes | ❌ cheaper for Claude to do |

## Splitting sub-tasks when taking a ticket

- The main session splits at the start of a ticket, since it's already reading the ticket and grepping code. No separate step or agent for splitting; it would have to read the code again.
- The `tester` agent sends test files itself: it lists the edge cases, junior writes the tests, tester reviews the diff.
- Normal order: Claude writes the logic → sends worthwhile sub-tasks to junior (e.g. tests for the function just written) → reviews the diff → runs the full `npm test`.
- **Size: at most 2–3 functions (or one `describe` block) and ~150 lines of output per call.** A larger task comes back cut off and also busts Groq's 8,000 tokens/minute (JJ-44, 2026-12-24: tests for 13 functions in `review.test.ts` were cut off at line 204 twice, then got a 413). Split into several calls on separate test files (e.g. `review.rows.test.ts`, `review.balance.test.ts`) or one call per range of the same file, and send the matching `--ref` range with each.
- If the ticket has a "junior can do:" line from the BA, start from it but re-judge by the criteria above.
- Example JJ-03: Claude writes `payoffOrder` itself, then sends the 5 test cases from the acceptance criteria to junior as a new test file, e.g. `src/lib/payoffOrder.test.ts`, with `--ref src/lib/calculators.ts` (the script refuses files starting with `src/lib/calculators`, including `calculators.test.ts`, so use a separate file).

## Never send (the script refuses some itself)

- `supabase/` (migrations and RLS), auth, `src/lib/supabase*`
- Money calculations `src/lib/calculators*`, statement or slip parsers
- `src/store/data*` and stores shared by many screens
- `package.json`, `.env`, `.claude/`, `.github/`
- Tasks needing understanding of many files, unclear requirements, and bugs with unknown cause

## How Claude reviews

1. Read only the script's output: any `⚠️` lines first, then that the cases and expected values are right. Open the file only if a warning or a hidden helper looks wrong.
2. Compare the diff with the task: nothing extra, nothing deleted or changed elsewhere.
3. lint, tsc and related tests have already passed. Run the full `npm test` again before committing.
4. If the diff is wrong, fix it yourself; don't send it back to junior.
