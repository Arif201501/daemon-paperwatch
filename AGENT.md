# AGENT.md — stack & model choices (Agentware rules §02)

- **Name:** Daemon Paperwatch
- **Track:** T3 Research & Study
- **Runtime:** Node.js ≥ 18, standard library only — zero npm dependencies,
  so `node src/index.js --demo` works with no install step.
- **Models (all free, no card):**
  1. DeepSeek via TokenRouter (OpenAI-compatible API, `api.tokenrouter.com`) — primary, key already held.
  2. Gemini free tier (`gemini-3.8-flash`) — fallback.
  3. NVIDIA NIM free tier (`nvidia/nemotron-3.5-lightning-30b-a3b`) — fallback.
     Reasoning model: ~600 of the token budget goes to hidden reasoning, so
     its `max_tokens` is 2000 (verified live 28 Nov 2026: 500 tokens returns
     an empty answer, 2000 returns a real summary). `google/gemma-3-4b-it`
     is NOT usable on this key (HTTP 404 "Function not found for account").
  4. Deterministic extractive stub — zero-key mode (demo + judge run).
  The stub is always labelled as a stub in its output; it never impersonates a model.
  An explicitly requested provider without a key is a hard error, never a silent stub.
- **Search/feeds:** arXiv API (public, no key) — Atom feeds in
  `config/feeds.json`, fetched live (verified 28 Nov 2026: 2 feeds, 5 papers
  filed in one run). Keenable (free, already connected) is available
  post-kickoff for broader source watching.
- **Frameworks:** none. Hand-rolled loop (trigger → screen → act → file →
  brief → stop) so every guardrail is visible in code, not hidden in a framework.
- **State:** local files only (`library/`, `out/`). No database, no server.
- **`--watch`:** polls every `pollIntervalMinutes` (360) from `config/feeds.json`,
  kill switch checked between polls.
- **How it works:** see README.md; how it stays safe: see SAFETY.md; firewall
  test results: see `docs/trap-pack-results.md`.
