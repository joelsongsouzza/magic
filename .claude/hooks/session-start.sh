#!/bin/bash
# SessionStart: make a fresh checkout behave like a configured one.
#  1. enable the repo's git hooks (they are off until core.hooksPath is set)
#  2. install client dependencies so the pre-commit type-check/eslint can run
set -euo pipefail
cd "${CLAUDE_PROJECT_DIR:-.}"

./scripts/ensure-git-hooks.sh

# scripts/check-cr-citation-anchors.sh (a pre-commit gate) needs GNU awk: the
# default mawk cannot compile its {0,4} regex intervals and the gate aborts.
if [ "${CLAUDE_CODE_REMOTE:-}" = "true" ] && ! command -v gawk >/dev/null 2>&1; then
  apt-get update -o Acquire::Retries=3 >/dev/null 2>&1 || true
  apt-get install -y gawk >/dev/null
fi

# The dependency install is for cloud sessions only; a developer machine manages its own.
if [ "${CLAUDE_CODE_REMOTE:-}" = "true" ] && command -v pnpm >/dev/null 2>&1; then
  hashes=client/node_modules/.session-start.sha256
  if ! sha256sum --check --status "$hashes" 2>/dev/null; then
    rm -f "$hashes"
    (cd client && pnpm install --frozen-lockfile)
    sha256sum .claude/hooks/session-start.sh client/package.json client/pnpm-lock.yaml > "$hashes" || rm -f "$hashes"
  fi
fi
