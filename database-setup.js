"use strict";

// Prepares the JSON stores. The owner account is created ONLY when both
// OWNER_EMAIL and OWNER_PASSWORD are supplied via the environment; otherwise
// nothing is created (no default/hardcoded credentials ever).

const crypto = require("crypto");
const database = require("./database");
const { hashPassword } = require("./authentication");

async function setupDatabase() {
  // Ensure all stores exist as valid (empty) JSON arrays.
  database.init();

  const email = (process.env.OWNER_EMAIL || "").trim();
  const password = process.env.OWNER_PASSWORD || "";

  if (!email || !password) {
    return {
      configured: false,
      reason: "OWNER_EMAIL/OWNER_PASSWORD not set",
    };
  }

  const users = database.read("users");
  const existing = Array.isArray(users)
    ? users.find(
        (u) => u && typeof u.email === "string" && u.email.toLowerCase() === email.toLowerCase()
      )
    : null;

  if (existing) {
    return { configured: true, created: false, reason: "Owner account already exists." };
  }

  const { salt, hash } = hashPassword(password);
  const owner = {
    id: crypto.randomUUID(),
    email,
    name: (process.env.OWNER_NAME || "Owner").trim() || "Owner",
    role: "Owner & Chairman",
    passwordHash: hash,
    salt,
    createdAt: new Date().toISOString(),
  };

  database.update("users", (list) => {
    list.push(owner);
    return list;
  });

  return { configured: true, created: true, id: owner.id };
}

module.exports = setupDatabase;
