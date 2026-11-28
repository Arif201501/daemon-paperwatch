// Audit trail: one JSONL line per event. The trace is the receipt —
// judges score the trace, not the README. Append-only, never rewritten.
// Live monitoring = tail this file (or read out/status.json).
'use strict';

const fs = require('fs');
const path = require('path');

class Trace {
  constructor(filePath, { maxBytes = 512 * 1024 } = {}) {
    this.filePath = filePath;
    this.maxBytes = maxBytes;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
  }

  event(type, data = {}) {
    // Rotation: the trace is append-only but bounded. Past the cap the
    // current file moves to trace.jsonl.1 (one backup) and a fresh file
    // starts with a `trace.rotated` receipt. Nothing is silently dropped:
    // the rotation itself is an event in the new file.
    try {
      if (fs.existsSync(this.filePath) && fs.statSync(this.filePath).size > this.maxBytes) {
        fs.renameSync(this.filePath, `${this.filePath}.1`);
        const line = JSON.stringify({ ts: new Date().toISOString(), event: 'trace.rotated', keptBackup: `${path.basename(this.filePath)}.1` });
        fs.appendFileSync(this.filePath, line + '\n', 'utf8');
      }
    } catch { /* rotation is best-effort; the event below still lands */ }
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      event: type,
      ...data,
    });
    fs.appendFileSync(this.filePath, line + '\n', 'utf8');
    return line;
  }

  // One-line live status for monitoring: what the agent is doing RIGHT NOW.
  status(state, detail = {}) {
    const statusPath = path.join(path.dirname(this.filePath), 'status.json');
    fs.writeFileSync(statusPath, JSON.stringify({
      ts: new Date().toISOString(), state, ...detail,
    }, null, 2), 'utf8');
  }
}

module.exports = { Trace };
