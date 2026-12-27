# junior: small tasks go to Qwen first, then haiku

One brief, two helpers, to save Claude tokens:

1. **Qwen** (qwen3.5 9B on the home PC, `npm run -s junior`): free, slow (about 30 s to 3 minutes), not always on.
2. **haiku** (`junior` agent, `.claude/agents/junior.md`): when Qwen says `UNAVAILABLE` or `FAIL`. Send the same brief.

This is a trial. `npm run -s junior:score` shows each one's pass rate. After 10 checked tasks, keep a helper at 8 passes or more; otherwise drop it. Haiku gets the tasks Qwen failed, so read its rate with that in mind.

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

`scripts/junior-brief.mjs` checks the brief for both helpers and rejects one with a missing part, a forbidden or money file, a path that does not exist, a test task with under 3 `->` cases, or vague wording. It cannot tell whether an expected value is right: that stays your job.

## 1. Send it to Qwen

```bash
npm run -s junior <<'EOF'
Edit: ...
Read: ...
Do: ...
Don't: ...
Done when: ...
EOF
```

Always run it with `run_in_background: true` (a killed run leaves its edits behind; dispatch workers are the exception, see the end of section 2), and do not edit files meanwhile. Qwen sees only the files in the brief, so:
- Give every case as an exact input and output. Tasks that need helper objects or interpretation go straight to haiku.
- An existing file over 150 lines needs a range in Edit (`Form.tsx:235-245`). Keep ranges narrow, in Read too.
- At most 2 or 3 functions (about 150 lines of output) per brief, or the answer is cut off.
- Your own code must pass tsc first; a fresh worktree needs `npm ci`.

The script runs lint, tsc and the related tests, and gives Qwen up to 2 more rounds with the errors. First output line:
- `PASS`: read any `⚠️` lines, then compare the printed diff or cases with the brief. No `junior:check` needed.
- `FAIL` or `UNAVAILABLE`: files are restored. Send the same brief to haiku.
- `REFUSED`: nothing ran. Fix what it names.

## 2. Or to haiku

`Agent` with `subagent_type: "junior"` and the brief as the prompt. Then:
1. Do not edit files while junior works, so the check can tell whose change is whose.
2. `npm run junior:check -- <files in Edit>`: runs related tests, tsc and lint, and flags skipped tests, switched-off checks and files changed outside the task.
3. Read the diff against the brief. For tests, compare every expected value.
4. On a fail, fix the brief if it was wrong, then send it once more with `model: "sonnet"`. If that fails too, do it yourself.

Dispatch workers (`scripts/dispatch.sh`) follow the same order, but run Qwen in the foreground with a 10-minute timeout, because a headless session does not wait for background commands. They send one Edit file per brief so a run fits in that time; what to do on a timeout is in `scripts/dispatch/prompt.txt`.

## What junior can take

Eligible only if all hold: at most 3 files, you can say exactly what changes to what, no logic decisions.

**And it must pay off:** the resulting code should be ~3x longer than the instruction or more. In trials, instructions that made qwen pass were nearly as detailed as the diff. For a 1–3 line edit, writing the instruction costs about as many tokens as Claude editing it, plus waiting and reviewing.

| Sub-task | Worth it? |
|---|---|
| Tests of a pure function from the case list in the acceptance criteria (existing tests go in Read) | ✅ best: 5-line instruction yields 60–100 lines of tests |
| Fixed lists or mappings, e.g. bank chips (JJ-30), multiple text entries | ✅ |
| Small pure functions with a clear spec and input/output examples | ✅ |
| Repeated components or rows following a pattern, with an example in Read | 🟡 worth a try |
| Editing 1–3 lines of copy, labels or Tailwind classes | ❌ cheaper for Claude to do |

## Never send (the script refuses some itself)

- `supabase/` (migrations and RLS), auth, `src/lib/supabase*`
- Money calculations `src/lib/calculators*`, statement or slip parsers
- `src/store/data*` and stores shared by many screens
- `package.json`, `.env`, `.claude/`, `.github/`
- Tasks needing understanding of many files, unclear requirements, and bugs with unknown cause

## Setup

On the PC, run `scripts/home-pc/install-qwen-autostart.cmd` once (double-click, then Yes). It registers a scheduled task that starts Ollama at every boot, before login and with no window, checks every 5 minutes that it still runs, and turns off Ollama's own login-time start. Undo: `Unregister-ScheduledTask QwenAutostart` and `Remove-NetFirewallRule -Name QwenAutostart` in an admin PowerShell, then move `Ollama.lnk` from `%ProgramData%\QwenAutostart` back to the Startup folder.

On the Mac, set in `.env.local` of the main checkout (not in git; every worktree reads it):
- `OLLAMA_HOST=http://<pc-name>.local:11434`. Use the PC's name, not its IP: the router hands out a new IP now and then.
- `JUNIOR_MODEL=qwen35-cpu:latest`

Thinking is off (`JUNIOR_THINK=1` turns it on: 90 s instead of 3 s on a trivial task, same answer). Groq was dropped on 2026-12-27 because its free quota is too small; `JUNIOR_PROVIDER=groq` with a `GROQ_API_KEY` still works by hand, but then the code in the brief leaves the home network.

## Trials

| Date | Task | Helper | Result |
|---|---|---|---|
| 2026-12-25 | tests for 2 tickets the old script had failed | haiku | 2 of 2 passed, 47 s and 39 s |
| 2026-12-27 | tests for 7 `format.ts` helpers, 16 cases | Qwen | passed in round 2, 174 s |
| 2026-12-27 | new function with 4 rules | Qwen | passed in round 1, 23 s |
| 2026-12-27 | tests for 7 `format.ts` helpers, 9 cases, sent by a headless dispatch worker | Qwen | passed in round 1, 158 s, no permission or timeout error |
