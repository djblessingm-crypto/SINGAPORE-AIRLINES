"use strict";

// In-memory rate limiting and basic abuse protection. No dependencies.

const config = require("./config");

// --- Rate limiter ----------------------------------------------------------------

// createRateLimiter({ windowMs, max, keyFn }) returns express middleware that
// allows at most `max` requests per `windowMs` for each key. Old buckets are
// pruned so memory stays bounded.
function createRateLimiter({ windowMs, max, keyFn } = {}) {
  const windowSize = Number.isFinite(windowMs) && windowMs > 0 ? windowMs : 60 * 1000;
  const limit = Number.isFinite(max) && max > 0 ? max : 60;
  const keyOf =
    typeof keyFn === "function"
      ? keyFn
      : (req) => (req && (req.ip || (req.socket && req.socket.remoteAddress))) || "unknown";

  const buckets = new Map();

  function prune(now) {
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }

  const timer = setInterval(() => prune(Date.now()), windowSize);
  if (timer.unref) timer.unref();

  function middleware(req, res, next) {
    const now = Date.now();
    // Opportunistic pruning keeps the map bounded even between timer ticks.
    if (buckets.size > 1000) prune(now);

    const key = String(keyOf(req));
    let bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      bucket = { count: 0, resetAt: now + windowSize };
      buckets.set(key, bucket);
    }
    bucket.count += 1;

    if (bucket.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.set("Retry-After", String(retryAfter));
      return res.status(429).json({ error: "Too many requests." });
    }
    return next();
  }

  middleware.reset = () => buckets.clear();
  return middleware;
}

// --- Login lockout ---------------------------------------------------------------

// Tracks failed login attempts per key (typically IP + email). After
// LOGIN_MAX_ATTEMPTS failures within LOGIN_WINDOW_MINUTES the key is locked out.

const failedLogins = new Map();

function windowMs() {
  return config.LOGIN_WINDOW_MINUTES * 60 * 1000;
}

function pruneEntry(key, now) {
  const entry = failedLogins.get(key);
  if (!entry) return null;
  const expired = now - entry.firstAt > windowMs();
  if (expired || (entry.lockedUntil && now >= entry.lockedUntil)) {
    failedLogins.delete(key);
    return null;
  }
  return entry;
}

function trackFailedLogin(key) {
  const now = Date.now();
  const k = String(key);
  let entry = failedLogins.get(k);
  if (!entry || now - entry.firstAt > windowMs()) {
    entry = { count: 0, firstAt: now, lockedUntil: 0 };
  }
  entry.count += 1;
  if (entry.count >= config.LOGIN_MAX_ATTEMPTS) {
    entry.lockedUntil = now + windowMs();
  }
  failedLogins.set(k, entry);
  return entry;
}

function isLockedOut(key) {
  const now = Date.now();
  const entry = pruneEntry(String(key), now);
  if (!entry) return false;
  return Boolean(entry.lockedUntil && now < entry.lockedUntil);
}

function clearFailedLogins(key) {
  failedLogins.delete(String(key));
}

module.exports = {
  createRateLimiter,
  trackFailedLogin,
  isLockedOut,
  clearFailedLogins,
};
