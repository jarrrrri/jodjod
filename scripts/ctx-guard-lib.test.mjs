import { describe, expect, it } from 'vitest'
import { ctxDecision, ctxFromTranscript, isWrapUp, promptDecision, readDecision, splitTop } from './ctx-guard-lib.mjs'

const turn = (n) => JSON.stringify({ type: 'assistant', message: { usage: { input_tokens: 10, cache_read_input_tokens: n - 10, cache_creation_input_tokens: 0 } } })

describe('ctxFromTranscript', () => {
  it('takes the last usage line and skips a partial first line', () => {
    expect(ctxFromTranscript(['{"partial', turn(50_000), '{"type":"user"}', turn(160_000), '{"type":"user"}'].join('\n'))).toBe(160_000)
  })
  it('returns null with no usage', () => {
    expect(ctxFromTranscript('{"type":"user"}\n')).toBeNull()
  })
})

describe('isWrapUp', () => {
  it.each([
    'git add -A && git commit -qm "x" && git push -u origin HEAD',
    'gh pr create --title "JJ-1" --body-file /tmp/b.md',
    'BOARD="$(git rev-parse --path-format=absolute --git-common-dir)/../.claude/team-board.md"; cat >> "$BOARD" <<\'EOF\'',
    'npm test 2>&1 | tail -30',
    'npm run lint 2>&1 | tail -30; npm run build 2>&1 | tail -30',
    'tail -20 .claude/team-board.md',
    "git commit -m \"$(cat <<'EOF'\nfix a; b | c\n\nCo-Authored-By: x\nEOF\n)\"",
    "gh pr create --title \"JJ-1\" --body \"$(cat <<'EOF'\n## Why\nEOF\n)\"",
    'git commit -m "fix a; b" && git push',
    "git commit -m 'a | b && c'",
    'cat >> "$BOARD" <<\'EOF\'\n## 2026-12-24 · x\nStatus: done\nsed -n 1,900p src/App.tsx\nEOF\ngit status',
  ])('allows %s', (cmd) => expect(isWrapUp(cmd)).toBe(true))
  it.each([
    'sed -n 1,80p src/App.tsx',
    'git status; cat src/App.tsx',
    'python3 -I - <<E',
    'npm ci',
    'git status; echo "$(cat src/App.tsx)" ; npm ci',
    "python3 -I - <<'E'\nprint(1)\nE",
  ])('refuses %s', (cmd) => expect(isWrapUp(cmd)).toBe(false))
})

describe('splitTop', () => {
  it('splits only at top level', () => {
    expect(splitTop('a; b && c || d')).toEqual(['a', 'b', 'c', 'd'])
    expect(splitTop('echo "x; y" && echo \'p && q\'')).toEqual(['echo "x; y"', "echo 'p && q'"])
    expect(splitTop('x "$(a; b)" ; y')).toEqual(['x "$(a; b)"', 'y'])
    expect(splitTop('a | b', true)).toEqual(['a', 'b'])
    expect(splitTop('a | b')).toEqual(['a | b'])
  })
})

describe('ctxDecision', () => {
  it('does nothing below the warn limit or without a size', () => {
    expect(ctxDecision(100_000, 'Read', {})).toBeNull()
    expect(ctxDecision(null, 'Read', {})).toBeNull()
  })
  it('warns from 120k', () => {
    expect(ctxDecision(130_000, 'Read', {})).toMatchObject({ block: false })
  })
  it('blocks new work from 150k but lets wrap-up through', () => {
    expect(ctxDecision(160_000, 'Agent', {})).toMatchObject({ block: true })
    expect(ctxDecision(160_000, 'Edit', {})).toMatchObject({ block: true })
    expect(ctxDecision(160_000, 'Bash', { command: 'sed -n 1,50p src/x.ts' })).toMatchObject({ block: true })
    expect(ctxDecision(160_000, 'Bash', { command: 'git push' })).toBeNull()
  })
  it('honours custom limits', () => {
    expect(ctxDecision(160_000, 'Edit', {}, { warn: 200_000, block: 300_000 })).toBeNull()
  })
})

describe('readDecision', () => {
  const sizes = { '/r/src/big.tsx': 660, '/r/src/a.tsx': 200, '/r/src/b.tsx': 150, '/r/src/small.ts': 40 }
  const count = (p) => sizes[p] ?? null
  const bash = (command, cwd = '/r') => readDecision('Bash', { command }, cwd, count)

  it('blocks Read of a big file without limit, allows with a small limit', () => {
    expect(readDecision('Read', { file_path: '/r/src/big.tsx' }, '/r', count)).toMatch(/660 lines/)
    expect(readDecision('Read', { file_path: '/r/src/big.tsx', offset: 100, limit: 80 }, '/r', count)).toBeNull()
    expect(readDecision('Read', { file_path: '/r/src/big.tsx', limit: 400 }, '/r', count)).toMatch(/limit 400/)
    expect(readDecision('Read', { file_path: '/r/src/small.ts' }, '/r', count)).toBeNull()
  })
  it('lets images and PDFs through', () => {
    expect(readDecision('Read', { file_path: '/tmp/3.png' }, '/r', () => 9999)).toBeNull()
  })
  it('blocks cat of one big file or several that add up', () => {
    expect(bash('cat src/big.tsx')).toMatch(/660 lines/)
    expect(bash('cat src/a.tsx src/b.tsx')).toMatch(/350 lines/)
    expect(bash('cat src/a.tsx')).toBeNull()
  })
  it('follows cd before the read', () => {
    expect(bash('cd ../..; cat src/big.tsx', '/r/x/y')).toMatch(/660 lines/)
  })
  it('blocks a wide sed range but not a narrow one or one past the end of a short file', () => {
    expect(bash('sed -n 1,330p src/big.tsx')).toMatch(/330 lines/)
    expect(bash("sed -n '100,180p' src/big.tsx")).toBeNull()
    expect(bash('sed -n 1,400p src/small.ts')).toBeNull()
  })
  it('ignores piped output, heredocs and appends', () => {
    expect(bash('sed -n 60,400p src/big.tsx | head -90')).toBeNull()
    expect(bash('cat src/big.tsx | grep -n foo')).toBeNull()
    expect(bash("cat > src/new.ts <<'E'")).toBeNull()
    expect(bash('cat >> "$BOARD" <<EOF')).toBeNull()
    expect(bash("cat > src/new.ts <<'E'\ncat src/big.tsx\nE")).toBeNull()
  })
})

describe('promptDecision', () => {
  it('reminds only when big and a ticket is named', () => {
    expect(promptDecision(120_000, 'Do JJ-44 next')).toMatch(/dispatch\.sh/)
    expect(promptDecision(80_000, 'Do JJ-44 next')).toBeNull()
    expect(promptDecision(120_000, 'what next?')).toBeNull()
  })
})
