"use strict";

// Per-user notifications persisted to notifications.json. The store is empty by
// default; nothing is fabricated.

const crypto = require("crypto");
const database = require("./database");

function bad(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

function createNotification({ userId, title, body } = {}) {
  if (typeof userId !== "string" || !userId.trim()) throw bad("A userId is required.");
  if (typeof title !== "string" || !title.trim()) throw bad("A title is required.");
  if (body !== undefined && typeof body !== "string") throw bad("Body must be a string.");

  const record = {
    id: crypto.randomUUID(),
    type: "notification",
    userId: userId.trim(),
    title: title.trim(),
    body: typeof body === "string" ? body : "",
    read: false,
    createdAt: new Date().toISOString(),
  };
  database.update("notifications", (list) => {
    list.push(record);
    return list;
  });
  return record;
}

function listNotifications(userId) {
  const all = database.read("notifications");
  if (!Array.isArray(all)) return [];
  return all.filter((n) => n && n.type === "notification" && n.userId === userId);
}

module.exports = { createNotification, listNotifications };
