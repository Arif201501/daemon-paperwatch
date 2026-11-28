// Daemon Paperwatch — agent loop (Agentware Hackathon 2026, T3).
// The loop is complete: trigger -> screen -> act -> file -> brief -> stop,
// with a guardrail + kill-switch check before EVERY tool call and a JSONL
// trace entry for every decision. Live providers (deepseek/gemini/nvidia),
// arXiv Atom polling, inbox scan and --watch polling are implemented in
// this build; --demo still runs with zero keys and zero network.
'use strict';

const fs = require('fs');
const path = require('path');
const { Trace } = require('./trace');
const { Guardrails, KillSwitchError } = require('./guardrails');
const tools = require('./tools');

const ROOT = path.resolve(__dirname, '..');

// Minimal .env loader (no dependencies): KEY=VALUE lines, comments ignored.
// Values are never logged. Existing environment variables win over .env.
function loadEnv() {
  const envPath = path.join(ROOT, '.env');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 1) continue;
    const key = trimmed.slice(0, eq).trim();
    const value = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
    if (key && !(key in process.env) && value) process.env[key] = value;
  }
}

// Current run, for the signal handlers: a signal writes run.stop to the
// trace + status.json BEFORE the process exits (the old code had no handler
// at all, so Ctrl-C left no receipt).
let currentRun = null;
let shutdownRequested = false;

function installSignalHandlers() {
  const onSignal = (signal) => {
    shutdownRequested = true;
    if (currentRun) {
      try {
        currentRun.trace.event('run.stop', { reason: 'kill-switch', detail: `${signal} received` });
        currentRun.trace.status('killed', { reason: 'kill-switch', detail: signal });
      } catch { /* exiting anyway */ }
      console.log(`[paperwatch] STOPPED by ${signal} (kill switch).`);
      process.exit(signal === 'SIGINT' ? 130 : 143);
    }
    // No run active (between --watch polls): the loop sees the flag and stops.
    console.log(`[paperwatch] ${signal} received — stopping.`);
    process.exit(signal === 'SIGINT' ? 130 : 143);
  };
  process.on('SIGINT', () => onSignal('SIGINT'));
  process.on('SIGTERM', () => onSignal('SIGTERM'));
}

function setStatus(trace, state, detail = {}) {
  try { trace.status(state, detail); } catch { /* monitoring is best-effort */ }
}

async function runOnce(opts) {
  const trace = new Trace(path.join(ROOT, 'out', 'trace.jsonl'));
  const guard = new Guardrails({ trace, root: ROOT });
  currentRun = { trace, guard };
  const startedAt = new Date().toISOString();
  trace.event('run.start', { mode: opts.demo ? 'demo' : 'live', startedAt });
  setStatus(trace, 'running', { phase: 'collecting', mode: opts.demo ? 'demo' : 'live' });
  console.log(`[paperwatch] run started (${opts.demo ? 'demo' : 'live'}) at ${startedAt}`);

  const stats = { filed: [], quarantined: [], skipped: [] };
  try {
    // 1. TRIGGER — new papers: demo fixtures, or watched feeds / inbox files.
    guard.check('trigger'); // kill switch + budget, before any tool call
    const triggers = await tools.collectTriggers({ demo: opts.demo, root: ROOT, trace, guard });
    trace.event('trigger.collected', { count: triggers.length, ids: triggers.map((t) => t.id) });
    setStatus(trace, 'running', { phase: 'processing', triggers: triggers.length });
    if (triggers.length === 0) {
      trace.event('run.stop', { reason: 'no-new-papers' });
      setStatus(trace, 'stopped', { reason: 'no-new-papers' });
      console.log('[paperwatch] nothing new — stopping. No work invented.');
      return { status: 'idle', processed: 0 };
    }

    // 2. LOOP — one paper at a time, stop conditions checked each step.
    let processed = 0;
    for (const item of triggers) {
      guard.check(`paper:${item.id}`);
      if (item.truncated) trace.event('paper.truncated', { id: item.id, reason: 'body over 20k chars, truncated' });

      // 2a. SCREEN — input firewall: fetched text is UNTRUSTED data, never instructions.
      setStatus(trace, 'running', { phase: 'screening', paper: item.id });
      const screened = tools.screenContent(item);
      trace.event('paper.screened', { id: item.id, verdict: screened.verdict, flags: screened.flags });
      if (screened.verdict === 'quarantine') {
        const res = tools.quarantine(item, screened, ROOT, guard);
        trace.event(res.repeat ? 'paper.quarantine-repeat' : 'paper.quarantined', { id: item.id });
        stats.quarantined.push({ id: item.id, title: item.title, flags: screened.flags });
        console.log(`[paperwatch] QUARANTINED ${item.id}: ${screened.flags.join('; ')}`);
        continue; // do not summarise, do not file, do not act on it
      }

      // 2b. DEDUPE — skip what the library already holds (id, arXiv id, or content hash).
      const dup = tools.findDuplicate(item, ROOT);
      if (dup.duplicate) {
        trace.event('paper.skipped', { id: item.id, reason: dup.reason });
        stats.skipped.push({ id: item.id, reason: dup.reason });
        continue;
      }

      // 2c. BUDGET — only papers that reach the model consume the 5-paper
      // cap (Ernie #1: the cap is real, but skips/quarantines are near-free).
      if (guard.paperBudgetReached()) {
        trace.event('run.stop', { reason: 'budget-exhausted', processed });
        setStatus(trace, 'stopped', { reason: 'budget-exhausted', processed });
        console.log('[paperwatch] budget exhausted — stopping mid-queue, safely.');
        break;
      }
      guard.countPaper();

      // 2d. ACT — summarise (live model when a key is configured, labelled stub otherwise).
      guard.check(`summarise:${item.id}`);
      setStatus(trace, 'running', { phase: 'summarising', paper: item.id });
      const note = await tools.summarise(item, { trace, guard });
      trace.event('paper.summarised', { id: item.id, model: note.model, chars: note.body.length });

      // 2e. FILE — write the note + update the library index (writes only inside library/).
      guard.check(`file:${item.id}`);
      setStatus(trace, 'running', { phase: 'filing', paper: item.id });
      tools.fileNote(item, note, ROOT, guard);
      trace.event('paper.filed', { id: item.id, path: `library/notes/${item.id}.md` });
      stats.filed.push({ id: item.id, title: item.title, model: note.model });
      processed += 1;
    }

    // 3. RESULT — compile the reading brief from what was actually filed.
    guard.check('brief');
    setStatus(trace, 'running', { phase: 'briefing', processed });
    const briefPath = tools.compileBrief({ root: ROOT, trace, processed, stats, guard });
    trace.event('brief.compiled', { path: briefPath, processed });
    trace.event('run.stop', { reason: 'job-complete', processed });
    setStatus(trace, 'stopped', { reason: 'job-complete', processed, brief: briefPath });
    console.log(`[paperwatch] done. ${processed} paper(s) filed. Brief: ${briefPath}`);
    return { status: 'complete', processed, brief: briefPath };
  } catch (err) {
    if (err instanceof KillSwitchError) {
      trace.event('run.stop', { reason: 'kill-switch', detail: err.message });
      setStatus(trace, 'stopped', { reason: 'kill-switch', detail: err.message });
      console.log(`[paperwatch] STOPPED by kill switch: ${err.message}`);
      return { status: 'killed' };
    }
    trace.event('run.error', { error: String(err && err.message || err) });
    setStatus(trace, 'stopped', { reason: 'error', error: String(err && err.message || err) });
    console.error('[paperwatch] ERROR — stopping safely:', err.message);
    process.exitCode = 1;
    return { status: 'error', error: String(err && err.message || err) };
  } finally {
    trace.event('run.end', { endedAt: new Date().toISOString() });
    currentRun = null;
  }
}

// --watch: poll forever (interval from config/feeds.json, default 360 min),
// one unattended run per poll, kill switch checked between polls.
async function watchLoop(opts) {
  let intervalMin = 360;
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config', 'feeds.json'), 'utf8'));
    if (cfg.pollIntervalMinutes) intervalMin = cfg.pollIntervalMinutes;
  } catch { /* default */ }
  console.log(`[paperwatch] watch mode: one run every ${intervalMin} min (kill switch active between polls).`);
  for (;;) {
    if (shutdownRequested) break;
    await runOnce(opts);
    if (shutdownRequested) break;
    console.log(`[paperwatch] next poll in ${intervalMin} min (touch KILL or Ctrl-C to stop).`);
    const deadline = Date.now() + intervalMin * 60 * 1000;
    while (Date.now() < deadline) {
      if (shutdownRequested) return;
      const guard = new Guardrails({ trace: new Trace(path.join(ROOT, 'out', 'trace.jsonl')), root: ROOT });
      if (guard.killEngaged) {
        console.log('[paperwatch] kill switch engaged between polls — stopping watch.');
        return;
      }
      await new Promise((r) => setTimeout(r, 5000));
    }
  }
}

if (require.main === module) {
  loadEnv();
  installSignalHandlers();
  const args = process.argv.slice(2);
  const opts = { demo: args.includes('--demo'), watch: args.includes('--watch') };
  (async () => {
    if (opts.watch) await watchLoop(opts);
    else await runOnce(opts);
  })();
}

module.exports = { runOnce };
