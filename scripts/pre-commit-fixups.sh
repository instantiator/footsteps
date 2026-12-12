#!/bin/bash
# Run by dev-qual's pre-commit hook after the fast gate. Merges the game files
# into public/game-repository.json when they are staged, runs the project's own
# checks (scripts/pre-commit-checks.sh), then regenerates the API docs and the
# JSON schemas, licence report and webcams doc when their sources are staged, and stages the
# result with the commit.
# TypeDoc treats warnings as errors, so an undocumented export blocks the commit.

set -e
set -o pipefail

STAGED="$(git diff --cached --name-only)"

# Before the checks, so they validate the games as committed
if grep -qE '^(public/games/[^/]+\.json|scripts/merge-games\.ts)$' <<<"$STAGED"; then
  node scripts/merge-games.ts >/dev/null
  git add public/game-repository.json
fi

bash scripts/pre-commit-checks.sh

if grep -qE '^(src/|typedoc\.json$|package\.json$)' <<<"$STAGED"; then
  npm run --silent docs:api
  git add -A docs/tsdoc
fi

if grep -qE '^(src/entities/|generate-schemas\.sh$|tsconfig\.schema\.json$)' <<<"$STAGED"; then
  bash generate-schemas.sh >/dev/null
  git add public/schemas
fi

if grep -qE '^(package(-lock)?\.json$|generate-license-report\.sh$)' <<<"$STAGED"; then
  bash generate-license-report.sh >/dev/null
  git add src/assets/license-report.json
fi

if grep -qE '^(src/components/camera/Webcams\.ts|scripts/webcams-doc\.ts)$' <<<"$STAGED"; then
  node scripts/webcams-doc.ts
  git add docs/webcams.md
fi
