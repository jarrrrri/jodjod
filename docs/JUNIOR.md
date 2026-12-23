# junior-dev: hand small tasks to a local model

junior-dev is a cheap non-Claude model: Groq's free tier (`openai/gpt-oss-120b`) when a key is set, otherwise `qwen2.5-coder:7b` on local Ollama. It costs no Claude tokens. Use it for small tasks that can be specified precisely, then have Claude review only the diff.

It is not an agent in `.claude/agents`, because Claude Code agents can't use non-Claude models. The main session and the `tester` agent call it through a script instead.

## First-time setup

Groq (recommended: faster, a 120B model, no local queue between sessions):

1. Get a free key at console.groq.com.
2. Add `GROQ_API_KEY=...` to `.env.local` in the **main checkout** (not in git; every worktree reads it from there).

Ollama (fallback, and the only option without a key):

```bash
ollama pull qwen2.5-coder:7b   # the Ollama app must be open, or run ollama serve
```

Settings (env var or `.env.local`): `GROQ_MODEL=...` changes the Groq model (list yours: `GET https://api.groq.com/openai/v1/models`; `llama-3.3-70b-versatile` is gone); `JUNIOR_PROVIDER=ollama` forces local; `JUNIOR_MODEL=...` and `OLLAMA_HOST=...` set the local model and address.

How the switch works:
- A 429 with `retry-after` of 90 s or less: wait and retry Groq, up to 180 s of waiting per run.
- Any other Groq failure (bad key, request too big for the free tier, retired model, outage): switch to Ollama for the rest of that run. The output line shows which model ran and why it switched; the log has every Groq error and which provider gave each answer.
- Free-tier limits are shared by every session and run. Large requests (near the 60,000-character cap) may exceed the per-minute token limit and land on Ollama.
- Code in the given range and `--ref` files leaves the machine. That's acceptable because test data is fake (CLAUDE.md), and forbidden files are still refused before anything is sent.

## Usage

```bash
npm run junior -- "task" <file or line range>... [--ref <read-only file>] [--retries 2] [--keep]
```

- Files over 150 lines need a line range, e.g. `src/features/x/Form.tsx:235-245`. Find line numbers with `grep -n` first. junior sees that range plus 12 lines either side.
- Short or new files (e.g. test files) can be sent whole.
- At most 3 files per task, one range per file.
- New files and `*.test.*` files are answered as a whole file (code fences and a missing `=== END` are fine). An answer that leaves an existing test file with fewer tests is rejected. Other existing files still need SEARCH/REPLACE or a line range.
- Test files get extra prompt rules (import from vitest, no unused imports, no jest-dom), so the task need not repeat them.
- Pass only the `--ref` files needed: smaller requests hit the Groq limit less often.
- The script sends one file at a time, writes the result, then runs `oxlint`, `tsc` and `vitest related`. On failure it sends the errors back to qwen for up to `--retries` rounds (default 2). This costs no Claude tokens.
- If it still fails, the script restores all original files (pass `--keep` to keep them for inspection) and prints only the last problem and the log path.

The first output line is one of
- `JUNIOR: PASS`: review with `git diff -- <file>`. Read only the diff, not the whole file. New files are untracked, so read those directly.
- `JUNIOR: FAIL`: files restored. Don't resend; Claude does it.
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
- If the ticket has a "junior can do:" line from the BA, start from it but re-judge by the criteria above.
- Example JJ-03: Claude writes `payoffOrder` itself, then sends the 5 test cases from the acceptance criteria to junior as a new test file, e.g. `src/lib/payoffOrder.test.ts`, with `--ref src/lib/calculators.ts` (the script refuses files starting with `src/lib/calculators`, including `calculators.test.ts`, so use a separate file).

## Never send (the script refuses some itself)

- `supabase/` (migrations and RLS), auth, `src/lib/supabase*`
- Money calculations `src/lib/calculators*`, statement or slip parsers
- `src/store/data*` and stores shared by many screens
- `package.json`, `.env`, `.claude/`, `.github/`
- Tasks needing understanding of many files, unclear requirements, and bugs with unknown cause

## How Claude reviews

1. Read only the first output line and `git diff -- <file>`.
2. Compare the diff with the task: nothing extra, nothing deleted or changed elsewhere.
3. lint, tsc and related tests have already passed. Run the full `npm test` again before committing.
4. If the diff is wrong, fix it yourself; don't send it back to junior.
