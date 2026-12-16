#!/usr/bin/env bash
# Lists the tests and source files that mention a name. Use it BEFORE changing a
# default (a preference, a setting, a data shape): anything it prints may assert
# on the old behavior and break in CI.
#
#   scripts/find-dependents.sh fullCardArtCrop
set -euo pipefail
if [ $# -ne 1 ]; then
  echo "usage: $0 <name>   e.g. $0 fullCardArtCrop" >&2
  exit 2
fi
cd "$(git rev-parse --show-toplevel)"
name=$1
echo "== browser (e2e) specs: these run against the real build in CI"
git grep -n -- "$name" -- 'client/e2e' || echo "   (none)"
echo "== unit tests"
git grep -n -- "$name" -- 'client/src/**/__tests__/**' 'client/src/**/*.test.ts' 'client/src/**/*.test.tsx' 'crates/**/tests/**' || echo "   (none)"
echo "== production code"
git grep -l -- "$name" -- 'client/src' 'crates' ':!client/src/**/__tests__/**' ':!client/src/**/*.test.*' ':!crates/**/tests/**' || echo "   (none)"
echo
echo "Next: open each e2e spec above and check whether its fixtures cover the new default."
