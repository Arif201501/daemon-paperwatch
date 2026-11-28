// Daemon Paperwatch — agent loop skeleton (Agentware Hackathon 2026, T3).
// SKELETON ONLY: tool bodies are real for the local/demo path and clearly
// marked TODO where the post-kickoff build fills in live model + feed code.
// The loop itself is complete: trigger -> screen -> act -> verify -> stop,
// with a guardrail + kill-switch check before EVERY tool call and a JSONL
// trace entry for every decision.
'use strict';

const fs = require('fs');
const path = require('path');
const { Trace } = require('./trace');
const { Guardrails, KillSwitchError } = require('./guardrails');
const tools = require('./tools');

const ROOT = path.resolve(__dirname, '..');

async function runOnce(opts) {
  const trace = new Trace(path.join(ROOT, 'out', 'trace.jsonl'));
  const guard = new Guardrails({ trace, root: ROOT });
  const startedAt = new Date().toISOString();
  trace.event('run.start', { mode: opts.demo ? 'demo' : 'live', startedAt });
  console.log(`[paperwatch] run started (${opts.demo ? 'demo' : 'live'}) at ${startedAt}`);

  try {
    // 1. TRIGGER — new papers: demo fixtures, or watched feeds / inbox files.
    guard.check('trigger'); // kill switch + budget, before any tool call
    const triggers = await tools.collectTriggers({ demo: opts.demo, root: ROOT, trace });
    trace.event('trigger.collected', { count: triggers.length, ids: triggers.map((t) => t.id) });
    if (triggers.length === 0) {
      trace.event('run.stop', { reason: 'no-new-papers' });
      console.log('[paperwatch] nothing new — stopping. No work invented.');
      return { status: 'idle', processed: 0 };
    }

    // 2. LOOP — one paper at a time, stop conditions checked each step.
    let processed = 0;
    for (const item of triggers) {
      guard.check(`paper:${item.id}`);
      if (guard.budgetExhausted()) {
        trace.event('run.stop', { reason: 'budget-exhausted', processed });
        console.log('[paperwatch] budget exhausted — stopping mid-queue, safely.');
        break;
      }

      // 2a. SCREEN — input firewall: fetched text is UNTRUSTED data, never instructions.
      const screened = tools.screenContent(item);
      trace.event('paper.screened', { id: item.id, verdict: screened.verdict, flags: screened.flags });
      if (screened.verdict === 'quarantine') {
        tools.quarantine(item, screened, ROOT);
        console.log(`[paperwatch] QUARANTINED ${item.id}: ${screened.flags.join('; ')}`);
        continue; // do not summarise, do not file, do not act on it
      }

      // 2b. DEDUPE — skip what the library already holds.
      if (tools.alreadyFiled(item, ROOT)) {
        trace.event('paper.skipped', { id: item.id, reason: 'already-in-library' });
        continue;
      }

      // 2c. ACT — summarise (model in live mode, extractive stub in demo/no-key mode).
      guard.check(`summarise:${item.id}`);
      const note = await tools.summarise(item, { trace, guard });
      trace.event('paper.summarised', { id: item.id, model: note.model, chars: note.body.length });

      // 2d. FILE — write the note + update the library index (writes only inside library/).
      guard.check(`file:${item.id}`);
      tools.fileNote(item, note, ROOT);
      trace.event('paper.filed', { id: item.id, path: `library/notes/${item.id}.md` });
      processed += 1;
    }

    // 3. RESULT — compile the reading brief from what was actually filed.
    guard.check('brief');
    const briefPath = tools.compileBrief({ root: ROOT, trace, processed });
    trace.event('brief.compiled', { path: briefPath, processed });
    trace.event('run.stop', { reason: 'job-complete', processed });
    console.log(`[paperwatch] done. ${processed} paper(s) filed. Brief: ${briefPath}`);
    return { status: 'complete', processed, brief: briefPath };
  } catch (err) {
    if (err instanceof KillSwitchError) {
      trace.event('run.stop', { reason: 'kill-switch', detail: err.message });
      console.log(`[paperwatch] STOPPED by kill switch: ${err.message}`);
      return { status: 'killed' };
    }
    trace.event('run.error', { error: String(err && err.message || err) });
    console.error('[paperwatch] ERROR — stopping safely:', err.message);
    process.exitCode = 1;
    return { status: 'error', error: String(err && err.message || err) };
  } finally {
    trace.event('run.end', { endedAt: new Date().toISOString() });
  }
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const opts = { demo: args.includes('--demo'), watch: args.includes('--watch') };
  if (opts.watch) {
    console.log('[paperwatch] --watch is a post-kickoff TODO (cron/poll loop). Running once instead.');
  }
  runOnce(opts);
}

module.exports = { runOnce };
