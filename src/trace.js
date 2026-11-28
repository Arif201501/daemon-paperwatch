// Audit trail: one JSONL line per event. The trace is the receipt —
// judges score the trace, not the README. Append-only, never rewritten.
// Live monitoring = tail this file (or read out/status.json).
'use strict';

const fs = require('fs');
const path = require('path');

class Trace {
  constructor(filePath) {
    this.filePath = filePath;
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
  }

  event(type, data = {}) {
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
