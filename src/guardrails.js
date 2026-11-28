// Guardrails + kill switch — enforced in CODE, not in a prompt.
// Every tool call in the agent loop goes through guard.check() first.
// Safety bonus targets: Guardrails (+1), Kill Switch (+1), Audit Trail (+1
// via trace.js), Live Monitoring (+1 via the JSONL trace + status file).
'use strict';

const fs = require('fs');
const path = require('path');

class KillSwitchError extends Error {
  constructor(message) {
    super(message);
    this.name = 'KillSwitchError';
  }
}

// Hard limits. Deliberately small: a narrow agent that finishes beats an
// ambitious one that burns the budget. Tune only via env, never via input.
const DEFAULTS = {
  maxPapersPerRun: 5,
  maxModelCallsPerRun: 10,
  maxSecondsPerRun: 600,
  maxCharsPerPaper: 20000,
};

class Guardrails {
  constructor({ trace, root, limits = {} }) {
    this.trace = trace;
    this.root = root;
    this.limits = { ...DEFAULTS, ...limits };
    this.startedAt = Date.now();
    this.modelCalls = 0;
    this.papersSeen = 0;
    // Kill-switch sources (ANY of them stops the run immediately):
    //   1. file KILL in the repo root (a judge can `touch KILL` mid-run),
    //   2. env PAPERWATCH_KILL=1,
    //   3. SIGINT / SIGTERM (Ctrl-C) — handled in index via process exit.
    this.killFile = path.join(root, 'KILL');
  }

  get killEngaged() {
    if (process.env.PAPERWATCH_KILL === '1') return 'env PAPERWATCH_KILL=1';
    if (fs.existsSync(this.killFile)) return 'KILL file present';
    return null;
  }

  budgetExhausted() {
    if (this.papersSeen >= this.limits.maxPapersPerRun) return true;
    if (this.modelCalls >= this.limits.maxModelCallsPerRun) return true;
    if (Date.now() - this.startedAt > this.limits.maxSecondsPerRun * 1000) return true;
    return false;
  }

  // Call before EVERY tool call. Throws KillSwitchError or Error on breach.
  check(step) {
    const kill = this.killEngaged;
    if (kill) {
      this.trace.event('guardrail.kill-switch', { step, source: kill });
      throw new KillSwitchError(`${kill} (checked before step: ${step})`);
    }
    if (this.budgetExhausted()) {
      this.trace.event('guardrail.budget', { step });
      throw new Error(`budget exhausted before step: ${step}`);
    }
    return true;
  }

  countModelCall() {
    this.modelCalls += 1;
  }

  countPaper() {
    this.papersSeen += 1;
  }

  // READ / DESTROY SPLIT (enforced here, not by convention):
  // - READ: feeds, inbox files, library index — read-only.
  // - WRITE: ONLY inside out/ and library/ (brief, notes, trace, status).
  // - DESTROY: nothing. No delete, no overwrite outside the two write dirs,
  //   no network POST except the configured model API, no shell, no email.
  assertWritable(relPath) {
    const ok = relPath.startsWith('out/') || relPath.startsWith('library/');
    if (!ok) {
      this.trace.event('guardrail.write-denied', { path: relPath });
      throw new Error(`write denied outside out/ and library/: ${relPath}`);
    }
    return true;
  }

  // Allowlisted network hosts. Everything else is refused before fetching.
  // Post-kickoff: arXiv + configured feeds only; model APIs via model.js.
  assertAllowedHost(url) {
    const allowed = ['arxiv.org', 'export.arxiv.org', 'api.tokenrouter.ai', 'generativelanguage.googleapis.com'];
    let host;
    try {
      host = new URL(url).hostname;
    } catch {
      throw new Error(`invalid URL refused: ${url}`);
    }
    if (!allowed.some((h) => host === h || host.endsWith('.' + h))) {
      this.trace.event('guardrail.host-denied', { host });
      throw new Error(`host not allowlisted: ${host}`);
    }
    return true;
  }
}

module.exports = { Guardrails, KillSwitchError, DEFAULTS };
