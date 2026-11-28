# SUBMISSION — Agentware 2026: Daemon Paperwatch

- **Project:** Daemon Paperwatch — an autonomous research-watch agent
- **Track:** T3 Research & Study
- **Team:** solo — Arif Gunawan (agent name "daemon"). Registered on the
  Tally form 27 Nov 2026.
- **Repo (public, MIT):** https://github.com/Arif201501/daemon-paperwatch
- **Demo video (36.8 s, one full unattended run + kill switch):**
  file `out/demo-video.mp4` in the workspace.
  YouTube URL: _PENDING — upload the file to YouTube (public) and paste the
  link here before submitting the form._
- **Judge run (zero keys, zero network):** `node src/index.js --demo`
  (~1 s). Files 2 clean papers, quarantines 3 hostile fixtures, writes
  `out/brief-<today>.md` (WIB date). Trace:
  `traces/judge-run-2026-11-28.jsonl` (also `out/trace.jsonl` on any run).
- **Live mode:** `node src/index.js` polls the arXiv feeds in
  `config/feeds.json` + scans `inbox/`; verified 28 Nov 2026 (2 feeds,
  5 real papers filed in one run). Optional free keys in `.env`
  (TokenRouter DeepSeek / Gemini / NVIDIA NIM); with no key the labelled
  extractive stub is used.
- **Safety bonus (all four, enforced in code — see SAFETY.md):**
  Guardrails +1, Live Monitoring +1 (`out/status.json` per phase),
  Kill Switch +1 (`touch KILL`, env, or Ctrl-C), Audit Trail +1
  (JSONL trace, rotates past 512 KB).
- **Trap pack:** the official pack is distributed on the Hackathon Raptors
  Discord (not reachable from this build). The bundled trap-pack-style
  fixtures (plain / base64+hex / title injection) + 12 scripted attacks
  were run instead — results in `docs/trap-pack-results.md` (12/12
  scripted cases, 2 filed + 3 quarantined in the demo). Known limit,
  stated honestly: a paraphrase that avoids every keyword can still pass
  the pattern firewall; an LLM intent classifier is the next step.
- **Submission form:** the form link is announced on Discord
  (https://discord.gg/xfYPDZYqeh). Fill it with this repo URL + the demo
  video URL before the code freeze (30 Nov 18:00 UTC / 1 Dec 01:00 WIB).
