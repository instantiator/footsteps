#!/bin/bash
# Builds the static site (the app, then the docs at /docs/) and serves it locally, in place of GitHub Pages. It serves
# on the local network too (vite preview --host), so the game guide opens on a phone; --private serves on this
# machine only.
#
# Usage: start-static.sh [--private] [vite preview options, e.g. --port 8080]

set -euo pipefail
cd "$(dirname "$0")"

args=()
host=(--host)
for arg in "$@"; do
  if [[ "$arg" == "--private" ]]; then host=(); else args+=("$arg"); fi
done

npm run build
bash build-docs-site.sh
# The guarded expansions keep bash 3.2 (macOS) from failing on an empty array under set -u
npm run preview -- ${host[@]+"${host[@]}"} ${args[@]+"${args[@]}"}
