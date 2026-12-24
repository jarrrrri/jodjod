#!/bin/sh
# Installs a launchd job that runs close-idle-sessions.mjs --auto every 10 minutes:
# closes Claude Code sessions of this repo idle >= 30 min whose work is done.
# Runs the version on origin/main, so the main checkout need not be pulled.
# No Claude tokens used. Log: ~/.claude/auto-close.log
#   sh scripts/install-auto-close.sh             install or update
#   sh scripts/install-auto-close.sh --uninstall remove
set -eu
LABEL=com.jodjai.auto-close
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
REPO="$(cd "$(git rev-parse --path-format=absolute --git-common-dir)/.." && pwd)"
NODE="$(command -v node)"
GIT="$(command -v git)"
LOG="$HOME/.claude/auto-close.log"

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
if [ "${1:-}" = "--uninstall" ]; then
  rm -f "$PLIST"
  echo "removed $LABEL"
  exit 0
fi

mkdir -p "$HOME/Library/LaunchAgents"
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>WorkingDirectory</key><string>$REPO</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/sh</string><string>-c</string>
    <string>"$GIT" fetch -q origin main 2>/dev/null; F="\${TMPDIR:-/tmp}/close-idle-sessions.mjs"; "$GIT" show origin/main:scripts/close-idle-sessions.mjs &gt; "\$F" &amp;&amp; "$NODE" "\$F" --auto</string>
  </array>
  <key>StartInterval</key><integer>600</integer>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
EOF
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "installed $LABEL (every 10 min, log $LOG)"
