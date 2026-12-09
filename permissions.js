"use strict";

// Server-side role-based access control. These are POLICY DEFINITIONS only:
// a role is never trusted from a browser-supplied value - it always comes from
// the verified session payload.

const { requireLogin } = require("./authentication");

const permissions = {
  "Owner & Chairman": ["*"],
  Executive: ["reports:read", "finance:read", "decisions:manage", "meetings:read"],
  Administrator: [
    "users:manage",
    "roles:manage",
    "system:manage",
    "audit:read",
    "security:read",
    "content:moderate",
    "backup:manage",
    "sync:run",
  ],
  HR: ["hr:read", "hr:manage", "applications:read"],
  Trainer: ["training:read", "training:manage", "assessments:manage"],
  Staff: ["staff:self", "schedule:read", "attendance:self"],
  "Flight Host": ["host:manage", "flights:read"],
  Partnership: ["partnership:read", "partnership:manage"],
  Board: ["board:read", "reports:read"],
  Member: ["self:read", "bookings:self"],
  Passenger: ["flights:read", "bookings:create", "bookings:self"],
};

// Returns true if the given role is granted the permission. "*" grants all.
function can(role, permission) {
  if (typeof role !== "string" || typeof permission !== "string") return false;
  const granted = permissions[role];
  if (!Array.isArray(granted)) return false;
  if (granted.indexOf("*") !== -1) return true;
  return granted.indexOf(permission) !== -1;
}

// Middleware factory. Runs the (fail-closed) login check, then enforces the
// permission against the authenticated role.
function requirePermission(permission) {
  return function (req, res, next) {
    requireLogin(req, res, function () {
      if (!can(req.user.role, permission)) {
        return res.status(403).json({ error: "Forbidden." });
      }
      return next();
    });
  };
}

module.exports = { permissions, can, requirePermission };
