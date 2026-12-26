#!/bin/bash
# Run one ready ticket in a fresh headless worker (own worktree, own context, sonnet by default).
# Usage: scripts/dispatch.sh JJ-75 fix/retick-after-import [--model opus] [--review-model opus] [--note "extra instruction"]
# Run it from the main session with Bash run_in_background: true; you are told when it exits.
# Then read only the last lines of the log it prints, plus the board and the PR.
# Workers start lean: no MCP servers, no skills, only the tools below (start context ~36k -> ~16k).
set -u
[ $# -ge 2 ] || { sed -n '2,4p' "$0"; exit 2; }
TICKET=$1 BR=$2; shift 2
MODEL=sonnet REVIEW_MODEL=sonnet NOTE=""
while [ $# -gt 0 ]; do
  case $1 in
    --model) MODEL=$2; shift 2 ;;
    --review-model) REVIEW_MODEL=$2; shift 2 ;;
    --note) NOTE=$2; shift 2 ;;
    *) echo "unknown option $1"; exit 2 ;;
  esac
done
case $BR in fix/*|feat/*|test/*) ;; *) echo "branch must start with fix/, feat/ or test/"; exit 2 ;; esac

ROOT="$(dirname "$(git rev-parse --path-format=absolute --git-common-dir)")"
HERE="$ROOT/scripts"; [ -f "$HERE/dispatch/prompt.txt" ] || HERE="$(cd "$(dirname "$0")" && pwd)"
NAME=$(echo "$TICKET" | tr 'A-Z' 'a-z' | tr -d '-')
WT="$ROOT/.claude/worktrees/$NAME"
OUT="$HOME/.claude-dispatch"
LOG="$OUT/$NAME.log"
BOARD="$ROOT/.claude/team-board.md"
mkdir -p "$OUT"

git -C "$ROOT" fetch -q origin
TEXT=$(git -C "$ROOT" show origin/main:docs/BACKLOG.md | awk -v t="### $TICKET" 'index($0,t)==1{on=1;print;next} on&&/^### /{exit} on{print}')
[ -n "$TEXT" ] || { echo "$TICKET not found in origin/main docs/BACKLOG.md"; exit 1; }

if [ ! -d "$WT" ]; then
  if git -C "$ROOT" show-ref -q "refs/heads/$BR"; then git -C "$ROOT" worktree add -q "$WT" "$BR"
  elif git -C "$ROOT" show-ref -q "refs/remotes/origin/$BR"; then git -C "$ROOT" worktree add -q -b "$BR" "$WT" "origin/$BR"
  else git -C "$ROOT" worktree add -q -b "$BR" "$WT" origin/main; fi
fi
[ "$(git -C "$WT" branch --show-current)" = "$BR" ] || { echo "$WT is not on $BR"; exit 1; }

mkdir -p "$WT/.claude"
sed -e "s#__WT__#$WT#g" -e "s#__BR__#$BR#g" -e "s#__OUT__#$OUT#g" "$HERE/dispatch/settings.template.json" > "$WT/.claude/settings.local.json"

PROMPT=$(TICKET="$TICKET" BR="$BR" OUT="$OUT" NAME="$NAME" RM="$REVIEW_MODEL" NOTE="$NOTE" TEXT="$TEXT" python3 -I -c '
import os,sys
s=open(sys.argv[1]).read()
for k,v in [("__TICKET_TEXT__","TEXT"),("__TICKET__","TICKET"),("__BR__","BR"),("__OUT__","OUT"),("__NAME__","NAME"),("__REVIEW_MODEL__","RM"),("__NOTE__","NOTE")]:
    s=s.replace(k,os.environ[v])
print(s)' "$HERE/dispatch/prompt.txt")

printf '\n## %s · dispatch · %s\nStatus: started\nTask: %s headless worker (%s)\nFiles: see PR\nMigration: see PR\n' "$(date '+%Y-%m-%d %H:%M')" "$BR" "$TICKET" "$MODEL" >> "$BOARD"
echo "===== $TICKET $(date) model=$MODEL =====" >> "$LOG"
echo "worker: $TICKET in $WT, log $LOG"
cd "$WT" && claude -p "$PROMPT" --model "$MODEL" \
  --strict-mcp-config --disable-slash-commands --tools Bash,Read,Edit,Write,Grep,Glob,Agent < /dev/null >> "$LOG" 2>&1; rc=$?

# Wait for the PR's checks here, so the worker never polls and the ready line is not left to its memory.
# pr-ready.sh writes the line to the worker's board note, or prints why it was withheld.
PRN=$(cd "$WT" && gh pr list --head "$BR" --state open --json number --jq '.[0].number' 2>/dev/null)
if [ -n "${PRN:-}" ]; then
  PRS="$HERE/pr-ready.sh"; [ -x "$PRS" ] || PRS="$WT/scripts/pr-ready.sh"
  if [ -x "$PRS" ]; then
    (cd "$WT" && "$PRS" "$PRN" --board "$OUT/board-$NAME.md") > "$OUT/$NAME.pr-ready" 2>&1; prc=$?
    printf '\n## %s · dispatch · %s\nStatus: done\nTask: pr-ready.sh #%s exit %s\n%s\n' "$(date '+%Y-%m-%d %H:%M')" "$BR" "$PRN" "$prc" "$(tail -40 "$OUT/$NAME.pr-ready")" >> "$OUT/board-$NAME.md"
  fi
fi

if [ -s "$OUT/board-$NAME.md" ]; then printf '\n' >> "$BOARD"; cat "$OUT/board-$NAME.md" >> "$BOARD"; : > "$OUT/board-$NAME.md"
else printf '\n## %s · dispatch · %s\nStatus: done (exit %s)\nTask: %s worker left no board note; see %s\n' "$(date '+%Y-%m-%d %H:%M')" "$BR" "$rc" "$TICKET" "$LOG" >> "$BOARD"; fi
echo "exit $rc · last lines of $LOG:"
tail -8 "$LOG"
exit $rc
