#!/usr/bin/env bash
# Turns on the repo's git hooks (.githooks/) for this checkout. Idempotent.
#
# The hooks exist in the repo, but git only runs them when core.hooksPath points
# at .githooks. scripts/setup.sh does that, and a fresh clone (cloud session,
# Codex, a new machine) never runs setup.sh, so the hooks stayed silently off and
# format/type errors reached CI. Run this (or let the SessionStart hook do it).
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
if [ "$(git config --local core.hooksPath || true)" != ".githooks" ]; then
  git config --local core.hooksPath .githooks
  echo "git hooks enabled (core.hooksPath=.githooks)"
fi
