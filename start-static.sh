#!/bin/bash
# Builds the static site (the app, then the docs at /docs/) and serves it locally, in place of GitHub Pages.
#
# Usage: start-static.sh [vite preview options, e.g. --host --port 8080]

set -euo pipefail
cd "$(dirname "$0")"

npm run build
bash build-docs-site.sh
npm run preview -- "$@"
