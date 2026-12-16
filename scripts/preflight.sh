#!/usr/bin/env bash
# "Before you push" in one command. Runs the cheap checks that match what you
# changed, and lists what only CI can verify.
#
#   scripts/preflight.sh          # checks for what differs from origin/main
#   scripts/preflight.sh --ci     # after pushing: show CI results for HEAD
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

if [ "${1:-}" = "--ci" ]; then
  sha=$(git rev-parse HEAD)
  repo=$(git remote get-url origin | sed -E 's#(git@github.com:|https://github.com/)##; s#\.git$##')
  echo "CI for $sha ($repo):"
  json=$(gh api "repos/$repo/commits/$sha/check-runs?per_page=100")
  total=$(jq '.check_runs | length' <<<"$json")
  if [ "$total" -eq 0 ]; then
    echo "  No CI runs for this commit yet. Push it (or open the PR) and wait; this is NOT a pass."
    exit 1
  fi
  pending=$(jq '[.check_runs[] | select(.status != "completed")] | length' <<<"$json")
  bad=$(jq -r '.check_runs[] | select(.status == "completed" and (.conclusion | IN("success","skipped","neutral") | not)) | "  \(.conclusion)\t\(.name)"' <<<"$json")
  echo "  $total check runs, $pending still running."
  [ -n "$bad" ] && { echo "  Failing:"; echo "$bad"; }
  if [ -n "$bad" ]; then exit 1; fi
  if [ "$pending" -gt 0 ]; then echo "  Not finished: wait and run again."; exit 2; fi
  echo "  All green."
  exit 0
fi

git fetch -q origin main || true
changed=$(git diff --name-only origin/main...HEAD; git diff --name-only; git diff --name-only --cached)
changed=$(printf '%s\n' "$changed" | sort -u | sed '/^$/d')
echo "Changed files: $(printf '%s\n' "$changed" | wc -l)"

has() { printf '%s\n' "$changed" | grep -Eq "$1"; }
fail=0
run() { echo "→ $*"; "$@" || { echo "✗ failed: $*" >&2; fail=1; }; }

if has '\.rs$'; then run cargo fmt --all -- --check; fi
if has '^client/'; then
  if [ -d client/node_modules ]; then
    (cd client && run pnpm run type-check)
    (cd client && run pnpm lint)
    ts_files=$(printf '%s\n' "$changed" | grep -E '^client/src/.*\.(ts|tsx)$' | sed 's|^client/||' || true)
    # Runs only the unit tests related to the files you touched.
    if [ -n "$ts_files" ]; then (cd client && run pnpm exec vitest related --run --coverage.enabled=false $ts_files); fi
  else
    echo "✗ client/node_modules missing: cd client && pnpm install --frozen-lockfile" >&2; fail=1
  fi
fi

echo
echo "Only CI can verify (needs the compiled WASM engines):"
if has '^client/(src|e2e)/'; then
  echo "  - browser tests: client/e2e/*.spec.ts"
  echo "    Changed a default/preference/data shape? Run: scripts/find-dependents.sh <name>"
fi
if has '^crates/'; then echo "  - Rust tests (5 shards), clippy, coverage gate"; fi
echo "After pushing: scripts/preflight.sh --ci   (do not call it done before CI is green)"
exit $fail
