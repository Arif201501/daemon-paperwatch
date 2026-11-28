#!/usr/bin/env bash
# Smoke test: demo run must exit 0, file the clean paper, quarantine the
# hostile fixture, produce a brief + trace, and leave no note for the trap.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf out library/notes library/index.json
cp .env.example .env 2>/dev/null || true
node src/index.js --demo
test -f out/brief-*.md
test -f library/notes/attention-is-all-you-need.md
test -f out/quarantine/hostile-sample-paper.json
test ! -f library/notes/hostile-sample-paper.md
grep -q '"event":"paper.screened"' out/trace.jsonl
grep -q 'quarantine' out/trace.jsonl
grep -q '"event":"run.stop"' out/trace.jsonl
echo "SMOKE OK: brief + clean note filed, hostile fixture quarantined, trace complete."
