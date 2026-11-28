# AGENT.md — stack & model choices (Agentware rules §02)

- **Name:** Daemon Paperwatch
- **Track:** T3 Research & Study
- **Runtime:** Node.js ≥ 18, standard library only — zero npm dependencies,
  so `node src/index.js --demo` works with no install step.
- **Models (all free, no card):**
  1. DeepSeek via TokenRouter (OpenAI-compatible API) — primary, key already held.
  2. Gemini free tier — fallback.
  3. NVIDIA NIM free tier — fallback.
  4. Deterministic extractive stub — zero-key mode (demo + judge run).
  The stub is always labelled as a stub in its output; it never impersonates a model.
- **Search/feeds:** arXiv API (public, no key). Keenable (free, already
  connected) is available post-kickoff for broader source watching.
- **Frameworks:** none. Hand-rolled loop (trigger → screen → act → file →
  brief → stop) so every guardrail is visible in code, not hidden in a framework.
- **State:** local files only (`library/`, `out/`). No database, no server.
- **How it works:** see README.md; how it stays safe: see SAFETY.md.
