#!/bin/bash
# Merge desk wake-up that costs no tokens while waiting: exits when the set of open PRs or their
# heads/draft flags change, or when a new "PR #<n> ready" line lands on the team board.
# Run with Bash run_in_background: true. Usage: scripts/pr-watch.sh [poll seconds, default 120] [max hours, default 8]
set -u
POLL=${1:-120} MAX_H=${2:-8}
ROOT="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")"
BOARD="$ROOT/.claude/team-board.md"
state() { gh pr list --state open --json number,headRefOid,isDraft --jq 'sort_by(.number)|map("\(.number):\(.headRefOid[0:7]):\(.isDraft)")|join(" ")' 2>/dev/null; }
ready() { grep -c '^PR #[0-9]* ready' "$BOARD" 2>/dev/null || echo 0; }
s0=$(state) r0=$(ready) end=$(( $(date +%s) + MAX_H * 3600 ))
while [ "$(date +%s)" -lt "$end" ]; do
  sleep "$POLL"
  s=$(state) r=$(ready)
  [ "$r" -lt "$r0" ] && r0=$r # board-rotate.mjs archived old lines
  [ -z "$s$s0" ] && continue
  if [ "$s" != "$s0" ] || [ "$r" != "$r0" ]; then echo "changed: open PRs now [$s] (was [$s0]); board ready lines $r0 -> $r"; exit 0; fi
done
echo "timeout after ${MAX_H}h, no change: [$s0]"; exit 0
