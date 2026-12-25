#!/bin/sh
# Runs every test, one file at a time, and only publishes to main when all of them pass and nobody else has pushed in between.
cd "$(dirname "$0")/../.." || exit 1
[ -z "$(git status --porcelain)" ] || { echo "Commit first"; exit 1; }
for f in next/tests/*.mjs; do
  node --test "$f" > /tmp/publish-test.txt 2>&1 || { echo "FAILED $f, nothing published"; grep -E "not ok|rror" /tmp/publish-test.txt | head -8; exit 1; }
done
git fetch -q origin main && [ -z "$(git log --oneline HEAD..origin/main)" ] || { echo "main has newer work: merge it first"; exit 1; }
git push origin HEAD:main 2>&1 | tail -1
