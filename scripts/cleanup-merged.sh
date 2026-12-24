#!/usr/bin/env bash
# Delete a merged PR branch: remote branch, its worktree and the local branch.
# Usage: scripts/cleanup-merged.sh <branch>
# Never forces: a dirty worktree or a branch with unmerged commits is skipped.
set -u
b="${1:?usage: cleanup-merged.sh <branch>}"
case "$b" in main|master) echo "SKIP $b: protected"; exit 1 ;; esac

n=$(gh pr list --head "$b" --state merged --json number --jq '.[0].number // empty')
[ -n "$n" ] || { echo "SKIP $b: no merged PR for this branch"; exit 1; }

git fetch -q --prune origin
if git ls-remote --exit-code --heads origin "$b" >/dev/null 2>&1; then
  git push -q origin --delete "$b" && echo "deleted remote $b" || echo "SKIP remote $b: push --delete failed"
fi

wt=$(git worktree list --porcelain | awk -v ref="refs/heads/$b" '/^worktree /{p=substr($0,10)} $0=="branch " ref {print p}')
if [ -n "$wt" ]; then
  if [ "$wt" = "$(git rev-parse --show-toplevel)" ]; then
    echo "SKIP worktree $wt: it is this checkout"
  elif git worktree remove "$wt" 2>/dev/null; then
    echo "removed worktree $wt"
  else
    echo "SKIP worktree $wt: has uncommitted or untracked files"
  fi
fi

if git show-ref -q --verify "refs/heads/$b"; then
  # -d refuses if the branch has commits not in its upstream or HEAD; check against origin/main.
  if git merge-base --is-ancestor "$b" origin/main && git branch -D "$b" >/dev/null 2>&1; then
    echo "deleted local $b"
  else
    echo "SKIP local $b: has commits not on origin/main, or still checked out"
  fi
fi
git worktree prune
