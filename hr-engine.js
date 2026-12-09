"use strict";

// HR service. Applications live in applications.json and staff records are the
// users store. Both start empty; nothing is fabricated.

const crypto = require("crypto");
const database = require("./database");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function bad(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

function listApplications() {
  const apps = database.read("applications");
  return Array.isArray(apps) ? apps : [];
}

function getApplication(id) {
  if (typeof id !== "string" || !id.trim()) return null;
  return (
    listApplications().find((a) => a && (a.id === id || a.ref === id)) || null
  );
}

function createApplication(payload = {}) {
  const name =
    typeof payload.name === "string" && payload.name.trim()
      ? payload.name.trim()
      : typeof payload.fullName === "string"
        ? payload.fullName.trim()
        : "";
  const email = typeof payload.email === "string" ? payload.email.trim() : "";

  if (!name) throw bad("A full name is required.");
  if (!EMAIL_RE.test(email)) throw bad("A valid email address is required.");

  const application = {
    id: crypto.randomUUID(),
    ref: `APP-${Date.now().toString(36).toUpperCase()}`,
    name,
    email,
    position: typeof payload.position === "string" ? payload.position.trim() : "",
    callsign: typeof payload.callsign === "string" ? payload.callsign.trim() : "",
    hours: Number.isFinite(payload.hours) ? payload.hours : null,
    message: typeof payload.message === "string" ? payload.message.slice(0, 4000) : "",
    status: "received",
    createdAt: new Date().toISOString(),
  };

  database.update("applications", (list) => {
    list.push(application);
    return list;
  });
  return application;
}

function updateApplicationStatus(id, status) {
  if (typeof id !== "string" || !id.trim()) throw bad("An application id is required.");
  if (typeof status !== "string" || !status.trim()) throw bad("A status is required.");
  let updated = null;
  database.update("applications", (list) => {
    for (const app of list) {
      if (app && app.id === id) {
        app.status = status.trim();
        app.updatedAt = new Date().toISOString();
        updated = app;
      }
    }
    return list;
  });
  return updated;
}

function listStaff() {
  const users = database.read("users");
  if (!Array.isArray(users)) return [];
  // Never expose password material.
  return users.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    createdAt: u.createdAt,
  }));
}

module.exports = {
  listApplications,
  getApplication,
  createApplication,
  updateApplicationStatus,
  listStaff,
};
