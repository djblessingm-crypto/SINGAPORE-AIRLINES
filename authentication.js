"use strict";

// Fail-closed authentication built only on Node's crypto module.
//
// - Passwords are hashed with scrypt and a random per-user salt. Plaintext
//   passwords are never stored and never logged.
// - Sessions are stateless, signed tokens (HMAC-SHA256 over the payload). The
//   signature and the embedded expiry are both verified.
// - If SESSION_SECRET is not configured, protected routes refuse with 503
//   rather than defaulting to "allow".

const crypto = require("crypto");
const config = require("./config");
const database = require("./database");

const SCRYPT_KEYLEN = 64;

// --- Password hashing ------------------------------------------------------------

function hashPassword(password) {
  if (typeof password !== "string" || password.length === 0) {
    throw new Error("A password is required.");
  }
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, SCRYPT_KEYLEN).toString("hex");
  return { salt, hash };
}

function verifyPassword(password, salt, hash) {
  if (typeof password !== "string" || typeof salt !== "string" || typeof hash !== "string") {
    return false;
  }
  let derived;
  try {
    derived = crypto.scryptSync(password, salt, SCRYPT_KEYLEN);
  } catch (err) {
    return false;
  }
  let expected;
  try {
    expected = Buffer.from(hash, "hex");
  } catch (err) {
    return false;
  }
  if (derived.length !== expected.length) return false;
  try {
    return crypto.timingSafeEqual(derived, expected);
  } catch (err) {
    return false;
  }
}

// --- Session tokens --------------------------------------------------------------

function base64urlEncode(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function base64urlDecode(str) {
  let s = String(str).replace(/-/g, "+").replace(/_/g, "/");
  while (s.length % 4 !== 0) s += "=";
  return Buffer.from(s, "base64");
}

function signPayload(payloadB64, secret) {
  return base64urlEncode(
    crypto.createHmac("sha256", secret).update(payloadB64).digest()
  );
}

function isAuthConfigured() {
  return typeof config.SESSION_SECRET === "string" && config.SESSION_SECRET.length > 0;
}

function createSession(payload) {
  const now = Date.now();
  const body = Object.assign({}, payload, {
    iat: now,
    exp: now + config.SESSION_TTL_HOURS * 60 * 60 * 1000,
  });
  const payloadB64 = base64urlEncode(JSON.stringify(body));
  const signature = signPayload(payloadB64, config.SESSION_SECRET);
  return `${payloadB64}.${signature}`;
}

function verifySession(token) {
  if (!isAuthConfigured()) return null;
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, signature] = parts;
  if (!payloadB64 || !signature) return null;

  const expected = signPayload(payloadB64, config.SESSION_SECRET);
  const given = Buffer.from(signature);
  const want = Buffer.from(expected);
  if (given.length !== want.length) return null;
  let valid;
  try {
    valid = crypto.timingSafeEqual(given, want);
  } catch (err) {
    return null;
  }
  if (!valid) return null;

  let payload;
  try {
    payload = JSON.parse(base64urlDecode(payloadB64).toString("utf8"));
  } catch (err) {
    return null;
  }
  if (!payload || typeof payload.exp !== "number" || Date.now() > payload.exp) {
    return null;
  }
  return payload;
}

// --- Cookie helpers --------------------------------------------------------------

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: config.isProduction,
    path: "/",
  };
}

function parseCookies(header) {
  const out = {};
  if (typeof header !== "string" || header.length === 0) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch (err) {
      out[key] = value;
    }
  }
  return out;
}

function setSessionCookie(res, user) {
  const token = createSession({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });
  const options = cookieOptions();
  options.maxAge = config.SESSION_TTL_HOURS * 60 * 60 * 1000;
  res.cookie(config.SESSION_COOKIE_NAME, token, options);
}

function clearSessionCookie(res) {
  res.clearCookie(config.SESSION_COOKIE_NAME, cookieOptions());
}

// --- Middleware ------------------------------------------------------------------

function requireLogin(req, res, next) {
  if (!isAuthConfigured()) {
    return res.status(503).json({ error: "Authentication is not configured." });
  }
  const cookies = parseCookies(req.headers && req.headers.cookie);
  const token = cookies[config.SESSION_COOKIE_NAME];
  const payload = verifySession(token);
  if (!payload) {
    return res.status(401).json({ error: "Authentication required." });
  }
  req.user = {
    id: payload.id,
    email: payload.email,
    name: payload.name,
    role: payload.role,
  };
  return next();
}

// --- User lookup -----------------------------------------------------------------

function findByEmail(email) {
  if (typeof email !== "string") return null;
  const target = email.trim().toLowerCase();
  if (!target) return null;
  const users = database.read("users");
  if (!Array.isArray(users)) return null;
  return (
    users.find(
      (u) => u && typeof u.email === "string" && u.email.toLowerCase() === target
    ) || null
  );
}

module.exports = {
  hashPassword,
  verifyPassword,
  createSession,
  verifySession,
  setSessionCookie,
  clearSessionCookie,
  requireLogin,
  findByEmail,
  isAuthConfigured,
  parseCookies,
};
