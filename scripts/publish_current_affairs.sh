#!/usr/bin/env bash
# Merge the local candidate into current main, without a force push.
set -euo pipefail
path=src/data/automaticCurrentAffairs.ts
candidate="$(mktemp)"
trap 'rm -f "$candidate"' EXIT
cp "$path" "$candidate"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
for attempt in 1 2 3 4 5; do
  git fetch --depth=1 origin main
  git checkout --detach --force FETCH_HEAD
  python3 scripts/merge_automatic_affairs.py "$candidate" "$path"
  python3 scripts/retain_current_affairs_year.py
  python3 scripts/validate_current_affairs_archive.py "$path"
  if git diff --quiet -- "$path" src/data/dailyCurrentAffairs.ts src/data/machineTranslatedAffairs.ts; then
    echo "Archive already current."
    echo "changed=false" >> "$GITHUB_OUTPUT"
    exit 0
  fi
  git add -- "$path" src/data/dailyCurrentAffairs.ts src/data/machineTranslatedAffairs.ts
  git commit -m "Update independent current affairs RSS archive"
  if git push origin HEAD:main; then
    echo "changed=true" >> "$GITHUB_OUTPUT"
    exit 0
  fi
  sleep "$((attempt * 2))"
done
echo "Concurrent updates prevented a safe archive push." >&2
exit 1
