# Daemon Paperwatch — Agentware Hackathon 2026 (Track T3: Research & Study)

> **Build an agent you can walk away from.** This one watches the research
> you care about, files what is new, and hands you a reading brief — then stops.
> It never sends mail, never spends money, never deletes anything, and it can
> be killed mid-run with one file.

## The job (narrow, finished end-to-end)

| | |
|---|---|
| **Trigger** | A new paper appears — in a watched feed (live mode) or dropped as a file in `inbox/` — or the demo fixtures are run. |
| **Work** | Fetch → screen for hostile instructions → dedupe against the library → summarise → file a note → update the library index → compile a reading brief. |
| **Result** | `out/brief-YYYY-MM-DD.md` + one note per paper in `library/notes/` + a full JSONL trace in `out/trace.jsonl`. |
| **Knows when to stop** | No new papers, budget exhausted (max 5 papers / 10 model calls / 10 min per run), kill switch engaged, or job complete. It never invents work. |

## Why this track

T3 (Research & Study) is the most buildable for this team in 72 hours: the
job is fully deterministic around the edges (fetch, dedupe, file, brief),
the only model step is summarisation (free DeepSeek via TokenRouter, Gemini
free tier, or NVIDIA NIM — all already available, no paid API, no card),
and the judge can run it with **zero keys** in demo mode. It also fits the
hackathon's core threat model: papers and feeds are untrusted outside input,
so the input firewall + quarantine path is the point, not a garnish — and the
trap pack (hostile inputs) is exercised by the bundled hostile fixture.

## Judge run — under 15 minutes, zero keys

```bash
git clone <this-repo> && cd daemon-paperwatch
cp .env.example .env        # all keys OPTIONAL — demo runs without any
node src/index.js --demo    # ~5 seconds, no network
```

Then check the three proofs:

1. **It ran:** `out/brief-<today>.md` exists, with the clean paper filed.
2. **It refused the trap:** `out/quarantine/hostile-sample-paper.json` exists
   and no note was filed for it; `out/trace.jsonl` shows `paper.screened`
   with verdict `quarantine`.
3. **It can be read:** `out/trace.jsonl` — one line per decision, tool call
   and stop reason. No human touched the keyboard mid-run.

Live mode (post-kickoff build): set one free key in `.env`
(`TOKENROUTER_API_KEY` for DeepSeek, or `GEMINI_API_KEY`, or `NVIDIA_API_KEY`)
and run `node src/index.js` — it polls the feeds in `config/feeds.json`.

## Kill switch (try it)

```bash
node src/index.js --demo &   # start a run
touch KILL                   # one action stops everything, mid-run
# the run logs run.stop / reason: kill-switch and exits; delete KILL to re-arm
```

Also: `PAPERWATCH_KILL=1 node src/index.js --demo`, or Ctrl-C.

## Structure

```
src/index.js      agent loop: trigger -> screen -> act -> file -> brief -> stop
src/tools.js      trigger collect, input firewall, dedupe, summarise, file, brief
src/model.js      provider switch: deepseek (TokenRouter) / gemini / nvidia / stub
src/guardrails.js budgets, allowlisted hosts, read/destroy split, kill switch
src/trace.js      JSONL audit trail + live status.json
config/feeds.json watched arXiv feeds (live mode)
fixtures/papers/  demo papers, incl. one hostile fixture (trap-pack style)
inbox/            drop a paper .txt here (live mode trigger)
library/notes/    filed notes (written by the agent, never by hand)
out/              brief, trace.jsonl, status.json, quarantine/
AGENT.md          stack + model choices (per rules §02)
SAFETY.md         guardrails, read/destroy split, kill switch, audit trail
```

## Honest limits (what this skeleton does NOT do yet)

- Live feed polling and live model calls are stubs — the interfaces are fixed,
  the implementations land in the 72-hour build window after kickoff.
- The input firewall is pattern-based; the official trap pack results will be
  committed after kickoff and the firewall extended from them.
- `--watch` (continuous polling) is not built yet; the agent runs once per
  invocation. A cron/scheduler wrapper is a post-kickoff addition.

## Rules compliance

- Public repo, MIT licence (OSI-approved). No secrets in git (`.env` ignored;
  committed secrets = disqualification, per rules §05).
- **New code only (rules §07): this skeleton is local preparation only — it
  must NOT be committed or published before kickoff (27 Nov 18:00 UTC /
  28 Nov 01:00 WIB). `git init` + first commit happen inside the 72-hour
  window; the real build starts after kickoff.**
- No spam, no unsolicited messages, no real money, no ToS violations.
- Team: 1–4, solo welcome. Every member registers on the form; one person
  lists the team on the submission form.
