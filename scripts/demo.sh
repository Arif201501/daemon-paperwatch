#!/usr/bin/env bash
# Demo: one unattended run on bundled fixtures. Zero keys, zero network.
set -euo pipefail
cd "$(dirname "$0")/.."
node src/index.js --demo
echo
echo "Outputs:"
ls -la out/ library/notes/ 2>/dev/null
