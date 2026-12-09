"use strict";

// Operations service. Read methods are backed by JSON stores that start empty;
// write methods validate their input and never fabricate records.

const crypto = require("crypto");
const database = require("./database");

const STORE = "operations";

function bad(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

function listOperations() {
  const all = database.read(STORE);
  return Array.isArray(all) ? all : [];
}

function getOperation(id) {
  if (typeof id !== "string" || !id.trim()) return null;
  return listOperations().find((o) => o && o.id === id) || null;
}

function createOperation(payload = {}) {
  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  if (!title) throw bad("A title is required.");

  const operation = {
    id: crypto.randomUUID(),
    title,
    kind: typeof payload.kind === "string" ? payload.kind.trim() : "general",
    flightRef: typeof payload.flightRef === "string" ? payload.flightRef.trim() : "",
    notes: typeof payload.notes === "string" ? payload.notes.slice(0, 4000) : "",
    status: "open",
    createdAt: new Date().toISOString(),
  };
  database.update(STORE, (list) => {
    list.push(operation);
    return list;
  });
  return operation;
}

module.exports = { listOperations, getOperation, createOperation };
