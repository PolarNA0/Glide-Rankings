#!/usr/bin/env bash
# Rebuild assets/js/data.js from the cached sheet, then publish to GitHub Pages.
# Usage: tools/deploy.sh ["commit message"]
set -euo pipefail
cd "$(dirname "$0")/.."

python3 tools/build_data.py

if [[ -n "$(git status --porcelain)" ]]; then
  git add -A
  git commit -q -m "${1:-Update leaderboard data}"
  git push -q origin main
  echo "Pushed. GitHub Pages rebuilds in ~1 minute."
else
  echo "No changes to publish."
fi
