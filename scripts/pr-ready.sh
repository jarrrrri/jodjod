#!/bin/bash
# Wait for a PR's checks instead of polling `gh pr checks`, then write the "PR #n ready" board line
# if the PR is ready by CLAUDE.md (checks pass + docs-only or reviewer verdict on the board).
# Usage: scripts/pr-ready.sh <pr> [--board <file>] [--migration <file|none>] [--depends <none|#n>]
# Exit: 0 ready line written · 1 checks failed or unexpected gh output · 2 line withheld (reason printed) · 3 timeout.
exec node "$(cd "$(dirname "$0")" && pwd)/pr-ready.mjs" "$@"
