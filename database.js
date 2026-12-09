"use strict";

// A tiny JSON-file persistence layer. No SQL, no external dependencies.
//
// Each "collection" is a single JSON file living directly under
// config.DATA_DIR (the repository root where the existing JSON files live).
// All reads tolerate missing/corrupt files (returning the default []) and all
// writes are atomic (write to a temp file, then rename).

const fs = require("fs");
const path = require("path");
const config = require("./config");

// Collection names resolve to <DATA_DIR>/<name>.json. Restricting to a safe
// whitelist prevents path traversal via a crafted name.
const COLLECTION_NAME_RE = /^[a-z0-9_-]+$/i;

// The known stores kept at the repository root. init() guarantees these exist.
const KNOWN_COLLECTIONS = [
  "bookings",
  "flights",
  "users",
  "applications",
  "audit-logs",
  "notifications",
];

function resolvePath(name) {
  if (typeof name !== "string" || !COLLECTION_NAME_RE.test(name)) {
    throw new Error("Invalid collection name.");
  }
  const baseDir = path.resolve(config.DATA_DIR);
  const resolved = path.resolve(baseDir, `${name}.json`);
  // Ensure the resolved path stays inside DATA_DIR.
  if (resolved !== baseDir && resolved.indexOf(baseDir + path.sep) !== 0) {
    throw new Error("Invalid collection path.");
  }
  return resolved;
}

// Read a collection. Never throws: a missing or corrupt file yields [].
function read(name) {
  const file = resolvePath(name);
  let raw;
  try {
    raw = fs.readFileSync(file, "utf8");
  } catch (err) {
    if (err.code === "ENOENT") return [];
    console.warn(`[database] Could not read "${name}": ${err.message}`);
    return [];
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`[database] Store "${name}" contains corrupt JSON; returning [].`);
    return [];
  }
}

// Atomically write a collection. Writes to a temp file then renames over the
// target so a crash mid-write cannot corrupt the store.
function write(name, data) {
  const file = resolvePath(name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmp, file);
  return data;
}

// Read-modify-write helper. The updater receives the current value (an array
// is shallow-copied first) and must return the next value.
function update(name, fn) {
  if (typeof fn !== "function") throw new Error("update() requires a function.");
  const current = read(name);
  const working = Array.isArray(current) ? current.slice() : current;
  const next = fn(working);
  write(name, next);
  return next;
}

// Ensure every known store exists on disk and contains valid JSON. Corrupt
// stores are reset to [].
function init() {
  for (const name of KNOWN_COLLECTIONS) {
    const file = resolvePath(name);
    if (!fs.existsSync(file)) {
      write(name, []);
      continue;
    }
    try {
      JSON.parse(fs.readFileSync(file, "utf8"));
    } catch (err) {
      console.warn(`[database] Store "${name}" is invalid (${err.message}); resetting to [].`);
      write(name, []);
    }
  }
}

module.exports = {
  KNOWN_COLLECTIONS,
  init,
  read,
  write,
  update,
};
