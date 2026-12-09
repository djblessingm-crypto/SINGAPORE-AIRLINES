"use strict";

// Website sync is a placeholder: no external sync source is configured. Runs are
// recorded in the audit log; listSyncRuns() reads them back from there.

const database = require("./database");
const { appendAudit } = require("./audit-engine");

function runSync(context = {}) {
  const reason = "No external sync source is configured.";
  appendAudit({
    actor: typeof context.actor === "string" && context.actor ? context.actor : "system",
    action: "sync.run",
    detail: reason,
    ip: typeof context.ip === "string" ? context.ip : "",
  });
  return { ok: true, synced: false, reason };
}

function listSyncRuns() {
  const logs = database.read("audit-logs");
  if (!Array.isArray(logs)) return [];
  return logs.filter((e) => e && e.action === "sync.run");
}

module.exports = { runSync, listSyncRuns };
