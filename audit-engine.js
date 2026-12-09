"use strict";

// Append-only audit log backed by audit-logs.json. Entries never contain
// secrets: sensitive keys are redacted before being stored.

const crypto = require("crypto");
const database = require("./database");

const SENSITIVE_KEY_RE = /pass|pwd|secret|token|hash|salt|authorization/i;
const MAX_STRING = 500;

function redact(value, depth) {
  const d = depth || 0;
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    return value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}...` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (d >= 4) return "[truncated]";
  if (Array.isArray(value)) return value.map((v) => redact(v, d + 1));
  if (typeof value === "object") {
    const out = {};
    for (const key of Object.keys(value)) {
      out[key] = SENSITIVE_KEY_RE.test(key) ? "[redacted]" : redact(value[key], d + 1);
    }
    return out;
  }
  return String(value);
}

function appendAudit({ actor, action, detail, ip } = {}) {
  const entry = {
    id: crypto.randomUUID(),
    timestamp: new Date().toISOString(),
    actor: typeof actor === "string" && actor ? actor : "anonymous",
    action: typeof action === "string" && action ? action : "unknown",
    detail: detail === undefined ? "" : redact(detail),
    ip: typeof ip === "string" ? ip : "",
  };
  database.update("audit-logs", (list) => {
    list.push(entry);
    return list;
  });
  return entry;
}

function listAudit(limit) {
  const logs = database.read("audit-logs");
  if (!Array.isArray(logs)) return [];
  if (Number.isFinite(limit) && limit > 0) return logs.slice(-limit);
  return logs;
}

module.exports = { appendAudit, listAudit };
