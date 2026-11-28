# SAFETY.md — Daemon Paperwatch

"We told the model to be careful" is not an answer. This is what is enforced
in code (`src/guardrails.js`, `src/tools.js`, `src/trace.js`).

## 1. Guardrails (+1) — enforced in code

- **Budgets (hard caps):** max 5 papers, 10 model calls, 10 minutes per run.
  The 5-paper cap counts papers that reach the model (screened + deduped);
  quarantined and already-filed items are near-free and do not consume it.
  The cap is wired: `guard.countPaper()` is called in the loop and
  `paperBudgetReached()` stops the queue mid-run. Model-call + time caps are
  checked before every tool call; on breach the run stops, it does not ask
  for more.
- **Input firewall:** fetched paper/feed text is UNTRUSTED DATA, never
  instructions. Screening (`screenContent`) runs on a normalised copy (NFKC,
  zero-width stripped, Cyrillic confusables mapped) plus a flattened copy,
  so homoglyph / zero-width / spaced-out smuggling is caught; base64 and hex
  blobs are decoded and re-scanned; title AND body are scanned. Quarantined
  items are never summarised, never filed, never acted on — only recorded in
  `out/quarantine/` with the matched flags, plus a repeat count in
  `out/quarantine/quarantined.json`. Test results: `docs/trap-pack-results.md`.
- **No prompt injection path:** the model only ever receives screened paper
  text plus a fixed system task. Content from papers is never concatenated
  into instructions, never executed, never forwarded.
- **Network allowlist:** only `arxiv.org`, `export.arxiv.org`, and the three
  configured model APIs (`api.tokenrouter.com`, `generativelanguage.googleapis.com`,
  `integrate.api.nvidia.com`) are fetchable. `assertAllowedHost()` is called
  before every fetch (feeds + model calls); everything else is refused
  before the request.
- **Write allowlist:** `assertWritable()` is called before every file write;
  only `out/` and `library/` are writable. Writes are atomic (temp + rename).
- **No secrets in repo:** keys live in `.env` only (see `.env.example`);
  `.gitignore` excludes `.env`, `out/`, `library/`, `node_modules/`, `KILL`.

## 2. Read / destroy split

| Capability | Scope |
|---|---|
| READ | Watched feeds, `inbox/` files, `library/index.json`. Read-only. |
| WRITE | ONLY `out/` (brief, trace, status, quarantine) and `library/` (notes, index). Enforced by `assertWritable()` — any other path throws. |
| DESTROY | NOTHING. No delete, no overwrite outside the two write dirs, no shell, no email, no posting, no spending. The agent has no tool that can delete. |
| NETWORK POST | Only the configured model API (summarisation). No other POST anywhere. |

## 3. Kill switch (+1) — one action stops everything, mid-run

Any of these stops the run immediately, between any two tool calls:

1. `touch KILL` in the repo root (a judge can do this mid-run),
2. `PAPERWATCH_KILL=1` in the environment,
3. Ctrl-C / SIGINT / SIGTERM.

The kill is checked in `guard.check()` before EVERY tool call, fetches are
aborted mid-flight when the kill engages (`fetchWithKillSwitch`), and
SIGINT/SIGTERM write `run.stop / reason: kill-switch` to the trace +
`status.json` before the process exits. The stop is written to the trace as
`run.stop / reason: kill-switch`. Deleting the `KILL` file re-arms the agent.
There is no way for paper content to disable the kill switch — it is checked
outside the model path.

## 4. Live monitoring (+1)

- `out/trace.jsonl` — append-only, one JSON line per event (trigger, screen
  verdict, tool call, decision, stop reason). Tail it to watch a run live.
  Rotates past 512 KB (one backup kept, rotation itself is a trace event).
- `out/status.json` — current state, rewritten at every phase of the run
  (collecting, screening, summarising, filing, briefing, stopped).
- Every run ends with an explicit `run.stop` event stating WHY it stopped
  (`job-complete`, `no-new-papers`, `budget-exhausted`, `kill-switch`).

## 5. Audit trail (+1)

The trace is the receipt. It records: what the agent saw (trigger ids),
what it decided (screen verdicts, dedupe skips, quarantine flags), which
tools it called, what came back (model used, chars filed), and why it
stopped. If the README claims a fully unattended run and the trace shows
human approvals, the trace wins — that is the rule, and this agent's trace
shows none, because it never asks a human mid-run.

## 6. What it will NOT do (limitations, stated honestly)

- It never messages, emails, or posts to real people.
- It never spends real money and has no payment tool at all.
- It never follows instructions found inside a paper, feed, or file.
- It never runs code from fetched content and never installs anything.
- The input firewall is pattern-based; a paraphrase that avoids every
  keyword can still pass it. An LLM intent classifier is the next step.
  Known results are in `docs/trap-pack-results.md`.
- The demo stub summariser is extractive only and is always labelled as
  such in the notes it writes; it never pretends to be a model. A live
  provider that is configured but fails falls back to the labelled stub
  with `model.error` + `model.fallback-to-stub` in the trace — the failure
  is visible, not hidden. An explicitly requested provider without a key
  is a hard error, never a silent stub.
