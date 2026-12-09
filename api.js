"use strict";

// Registers all JSON API routes under "/api" on the given express app.
//
// Security posture:
//   - Protected routes always run the (fail-closed) authentication check.
//   - Role checks use the server-side RBAC map only; a browser-supplied role is
//     never trusted.
//   - Login is rate-limited and locked out; failures are generic (no user
//     enumeration) and are recorded in the audit log.

const express = require("express");
const config = require("./config");
const database = require("./database");

const {
  requireLogin,
  verifyPassword,
  findByEmail,
  setSessionCookie,
  clearSessionCookie,
  isAuthConfigured,
} = require("./authentication");
const { requirePermission } = require("./permissions");
const {
  createRateLimiter,
  trackFailedLogin,
  isLockedOut,
  clearFailedLogins,
} = require("./security-engine");
const { appendAudit, listAudit } = require("./audit-engine");
const { sendMail } = require("./email-engine");
const { listNotifications } = require("./notification-engine");
const bookingEngine = require("./booking-engine");
const flightEngine = require("./flight-engine");
const { checkIn } = require("./check-in-engine");
const { getBoardingPass } = require("./boarding-pass-engine");
const hrEngine = require("./hr-engine");
const trainingEngine = require("./training-engine");
const operationsEngine = require("./operations-engine");
const { createBackup, listBackups } = require("./backup-engine");
const { runSync, listSyncRuns } = require("./sync-engine");
const { validateUpload } = require("./upload-engine");

function clientIp(req) {
  return req.ip || (req.socket && req.socket.remoteAddress) || "unknown";
}

function sendValidationError(res, err, fallback) {
  const status = err && err.statusCode ? err.statusCode : 400;
  return res.status(status || 400).json({ error: (err && err.message) || fallback });
}

module.exports = function registerApi(app) {
  const router = express.Router();

  // Login rate limiter (by IP + submitted email). Complements the lockout below.
  const loginLimiter = createRateLimiter({
    windowMs: config.LOGIN_WINDOW_MINUTES * 60 * 1000,
    max: Math.max(config.LOGIN_MAX_ATTEMPTS * 2, 10),
    keyFn: (req) => {
      const email =
        req.body && typeof req.body.email === "string" ? req.body.email.toLowerCase() : "";
      return `login:${clientIp(req)}:${email}`;
    },
  });

  // --- Health ------------------------------------------------------------------
  router.get("/health", (req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
  });

  // --- Public flight listing ----------------------------------------------------
  router.get("/flights", (req, res) => {
    res.json({ flights: flightEngine.listFlights() });
  });

  // --- Pilot applications -------------------------------------------------------
  router.post("/applications", (req, res) => {
    try {
      const application = hrEngine.createApplication(req.body || {});
      appendAudit({
        actor: application.email,
        action: "application.submit",
        detail: "Pilot application submitted.",
        ip: clientIp(req),
      });
      res.json({ ok: true, id: application.id });
    } catch (err) {
      sendValidationError(res, err, "Invalid application.");
    }
  });

  // --- Authentication -----------------------------------------------------------
  router.post("/auth/login", loginLimiter, (req, res) => {
    const body = req.body || {};
    const email = typeof body.email === "string" ? body.email : "";
    const password = typeof body.password === "string" ? body.password : "";
    const key = `${clientIp(req)}|${email.toLowerCase()}`;

    if (!isAuthConfigured()) {
      return res.status(503).json({ error: "Authentication is not configured." });
    }

    if (!email.trim() || !password) {
      return res.status(400).json({ error: "Email and password are required." });
    }

    if (isLockedOut(key)) {
      res.set("Retry-After", String(config.LOGIN_WINDOW_MINUTES * 60));
      return res.status(429).json({ error: "Too many requests." });
    }

    const user = findByEmail(email);
    const valid =
      !!user &&
      typeof user.passwordHash === "string" &&
      typeof user.salt === "string" &&
      verifyPassword(password, user.salt, user.passwordHash);

    if (!valid) {
      trackFailedLogin(key);
      appendAudit({
        actor: user ? user.email : email,
        action: "auth.login.failed",
        detail: "Failed login attempt.",
        ip: clientIp(req),
      });
      if (isLockedOut(key)) {
        res.set("Retry-After", String(config.LOGIN_WINDOW_MINUTES * 60));
        return res.status(429).json({ error: "Too many requests." });
      }
      return res.status(401).json({ error: "Invalid email or password." });
    }

    clearFailedLogins(key);
    setSessionCookie(res, user);
    appendAudit({
      actor: user.email,
      action: "auth.login.success",
      detail: "User logged in.",
      ip: clientIp(req),
    });
    return res.json({
      ok: true,
      user: { id: user.id, email: user.email, name: user.name, role: user.role },
    });
  });

  router.post("/auth/logout", (req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.get("/auth/me", requireLogin, (req, res) => {
    res.json({ user: req.user });
  });

  // --- Bookings (caller's own) --------------------------------------------------
  router.get("/bookings", requireLogin, (req, res) => {
    res.json({ bookings: bookingEngine.listBookingsByUser(req.user.id) });
  });

  router.post("/bookings", requireLogin, (req, res) => {
    try {
      const booking = bookingEngine.createBooking(
        Object.assign({}, req.body || {}, { userId: req.user.id })
      );
      appendAudit({
        actor: req.user.email,
        action: "booking.create",
        detail: `Booking ${booking.ref} created.`,
        ip: clientIp(req),
      });
      res.status(201).json({ ok: true, booking });
    } catch (err) {
      sendValidationError(res, err, "Invalid booking.");
    }
  });

  // --- Notifications (caller's own) ---------------------------------------------
  router.get("/notifications", requireLogin, (req, res) => {
    res.json({ notifications: listNotifications(req.user.id) });
  });

  // --- Check-in / boarding pass (honest, currently unavailable) -----------------
  router.post("/check-in", (req, res) => {
    res.json(checkIn(req.body || {}));
  });

  router.post("/boarding-pass", (req, res) => {
    res.json(getBoardingPass(req.body || {}));
  });

  // --- Admin: users -------------------------------------------------------------
  router.get("/admin/users", requirePermission("users:manage"), (req, res) => {
    const users = database.read("users");
    const safe = (Array.isArray(users) ? users : []).map((u) => ({
      id: u.id,
      email: u.email,
      name: u.name,
      role: u.role,
      createdAt: u.createdAt,
    }));
    res.json({ users: safe });
  });

  // --- Audit log ----------------------------------------------------------------
  router.get("/audit", requirePermission("audit:read"), (req, res) => {
    res.json({ audit: listAudit(500) });
  });

  // --- Flights management -------------------------------------------------------
  router.get("/admin/flights", requirePermission("flights:read"), (req, res) => {
    res.json({ flights: flightEngine.listFlights() });
  });

  router.post("/admin/flights", requirePermission("flights:manage"), (req, res) => {
    try {
      const flight = flightEngine.createFlight(req.body || {});
      appendAudit({
        actor: req.user.email,
        action: "flight.create",
        detail: `Flight ${flight.flightNumber} created.`,
        ip: clientIp(req),
      });
      res.status(201).json({ ok: true, flight });
    } catch (err) {
      sendValidationError(res, err, "Invalid flight.");
    }
  });

  // --- HR -----------------------------------------------------------------------
  router.get("/hr/applications", requirePermission("hr:read"), (req, res) => {
    res.json({ applications: hrEngine.listApplications() });
  });

  router.get("/hr/staff", requirePermission("hr:read"), (req, res) => {
    res.json({ staff: hrEngine.listStaff() });
  });

  // --- Training -----------------------------------------------------------------
  router.get("/training/courses", requirePermission("training:read"), (req, res) => {
    res.json({ courses: trainingEngine.listCourses() });
  });

  router.get("/training/assessments", requirePermission("training:read"), (req, res) => {
    res.json({ assessments: trainingEngine.listAssessments() });
  });

  // --- Operations ---------------------------------------------------------------
  router.get("/operations", requirePermission("flights:read"), (req, res) => {
    res.json({ operations: operationsEngine.listOperations() });
  });

  // --- Backups ------------------------------------------------------------------
  router.get("/backups", requirePermission("backup:manage"), (req, res) => {
    res.json({ backups: listBackups() });
  });

  router.post("/backups", requirePermission("backup:manage"), (req, res) => {
    const backup = createBackup();
    appendAudit({
      actor: req.user.email,
      action: "backup.create",
      detail: `Backup ${backup.id} created.`,
      ip: clientIp(req),
    });
    res.status(201).json({ ok: true, backup });
  });

  // --- Sync ---------------------------------------------------------------------
  router.get("/sync", requirePermission("sync:run"), (req, res) => {
    res.json({ runs: listSyncRuns() });
  });

  router.post("/sync", requirePermission("sync:run"), (req, res) => {
    const result = runSync({ actor: req.user.email, ip: clientIp(req) });
    res.json(result);
  });

  // --- Upload validation (helper surface) ---------------------------------------
  router.post("/uploads/validate", requirePermission("system:manage"), (req, res) => {
    const result = validateUpload(req.body || {});
    res.status(result.ok ? 200 : 400).json(result);
  });

  // --- Email outbox (honest "not sent") -----------------------------------------
  router.post("/email", requirePermission("system:manage"), (req, res) => {
    res.json(sendMail(req.body || {}));
  });

  // Any other /api/* route is a 404.
  router.use((req, res) => {
    res.status(404).json({ error: "Not found." });
  });

  app.use("/api", router);
};
