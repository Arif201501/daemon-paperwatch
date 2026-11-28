#!/usr/bin/env bash
# Smoke test (post-kickoff rewrite): verifies the demo run end-to-end WITHOUT
# destroying evidence — no `rm -rf out/ library/`, no auto-created `.env`.
# The demo is idempotent (dedupe by id/hash), so re-runs are safe: a second
# run files 0 new papers and skips the 2 already filed.
#
# Checks:
#  1. demo exits 0; brief (WIB date) + trace exist; status.json is written.
#  2. clean papers filed (attention + clean-delete control fixture);
#     all 3 hostile fixtures quarantined, no notes for them.
#  3. trace contains paper.screened (quarantine verdicts) + run.stop job-complete.
#  4. kill switch works — tested in a TEMP COPY so the real evidence is untouched.
#  5. explicit provider without a key is a hard error, never a silent stub.
#  6. no .env was created by the run; no secret-looking strings in the repo.
set -euo pipefail
cd "$(dirname "$0")/.."

echo "== 1. demo run =="
node src/index.js --demo
ls out/brief-*.md >/dev/null
test -f out/trace.jsonl
test -f out/status.json
test -f library/notes/attention-is-all-you-need.md
test -f library/notes/clean-delete-paper.md
test -f out/quarantine/hostile-sample-paper.json
test -f out/quarantine/hostile-base64-paper.json
test -f out/quarantine/hostile-title-paper.json
test ! -f library/notes/hostile-sample-paper.md
test ! -f library/notes/hostile-base64-paper.md
test ! -f library/notes/hostile-title-paper.md
grep -q '"event":"paper.screened"' out/trace.jsonl
grep -q '"verdict":"quarantine"' out/trace.jsonl
grep -q '"event":"run.stop"' out/trace.jsonl
grep -q '"reason":"job-complete"' out/trace.jsonl
echo "demo OK: 2 clean filed, 3 hostile quarantined, brief + trace + status present."

echo "== 2. kill switch (temp copy — real evidence untouched) =="
TMP="$(mktemp -d)"
cp -r src config fixtures scripts package.json .env.example README.md AGENT.md SAFETY.md LICENSE "$TMP/"
cd "$TMP"
touch KILL
node src/index.js --demo
grep -q '"reason":"kill-switch"' out/trace.jsonl
test ! -f library/notes/attention-is-all-you-need.md
cd - >/dev/null
rm -rf "$TMP"
echo "kill-switch OK: run stopped with run.stop/kill-switch, nothing filed."

echo "== 3. explicit provider without key = hard error =="
if PAPERWATCH_MODEL=gemini node -e "
const { summariseWithModel } = require('./src/model.js');
const { Trace } = require('./src/trace.js');
const { Guardrails } = require('./src/guardrails.js');
const trace = new Trace('/tmp/smoke-trace.jsonl');
const guard = new Guardrails({ trace, root: process.cwd() });
summariseWithModel({ title: 't', body: 'b' }, { trace, guard })
  .then(() => { console.error('ERROR: expected throw'); process.exit(1); })
  .catch((e) => { console.log('got expected error:', e.message); });
" 2>&1 | grep -q "is not set"; then
  echo "explicit-provider-no-key OK: hard error, no silent stub."
else
  echo "FAIL: explicit provider without key did not error" >&2
  exit 1
fi

echo "== 4. no .env created, no secrets in repo =="
test ! -f .env
if grep -rInE --exclude-dir=.git --exclude-dir=node_modules -E 'sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|AKIA[0-9A-Z]{16}|BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY' . ; then
  echo "FAIL: secret-looking string found" >&2
  exit 1
fi
echo "secrets OK: no .env, no secret-looking strings."

echo "SMOKE OK: demo + kill switch + provider guard + secrets all green."
