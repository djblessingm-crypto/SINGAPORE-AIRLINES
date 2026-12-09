"use strict";

// Training service. Read methods are backed by JSON stores that start empty;
// write methods validate their input and never fabricate records.

const crypto = require("crypto");
const database = require("./database");

const STORE = "training";
const TYPES = ["course", "assessment"];

function bad(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

function readByType(type) {
  const all = database.read(STORE);
  if (!Array.isArray(all)) return [];
  return all.filter((r) => r && r.type === type);
}

function createRecord(type, payload = {}) {
  if (TYPES.indexOf(type) === -1) throw bad("Unknown training record type.");
  const title = typeof payload.title === "string" ? payload.title.trim() : "";
  if (!title) throw bad("A title is required.");

  const record = {
    id: crypto.randomUUID(),
    type,
    title,
    description:
      typeof payload.description === "string" ? payload.description.slice(0, 4000) : "",
    module: typeof payload.module === "string" ? payload.module.trim() : "",
    status: "draft",
    createdAt: new Date().toISOString(),
  };
  database.update(STORE, (list) => {
    list.push(record);
    return list;
  });
  return record;
}

function listCourses() {
  return readByType("course");
}

function listAssessments() {
  return readByType("assessment");
}

function createCourse(payload) {
  return createRecord("course", payload);
}

function createAssessment(payload) {
  return createRecord("assessment", payload);
}

function listTrainees() {
  const users = database.read("users");
  if (!Array.isArray(users)) return [];
  return users.map((u) => ({ id: u.id, name: u.name, role: u.role }));
}

module.exports = {
  listCourses,
  listAssessments,
  createCourse,
  createAssessment,
  listTrainees,
};
