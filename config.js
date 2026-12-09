"use strict";

const path = require("path");

// --- Environment parsing helpers -------------------------------------------------

function toInt(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

const NODE_ENV = process.env.NODE_ENV || "development";
const isProduction = NODE_ENV === "production";

// --- Configuration ---------------------------------------------------------------

const config = {
  // Airline metadata (this project is an INDEPENDENT virtual airline).
  airlineName: "Singapore Airlines PTFS",
  ownerTitle: "Owner & Chairman",
  independentVirtualAirline: true,

  // Environment-driven settings. Every value has a safe default and is never
  // hardcoded to a real secret.
  PORT: toInt(process.env.PORT, 3000),
  NODE_ENV,
  SESSION_SECRET: process.env.SESSION_SECRET || "",
  DATA_DIR: process.env.DATA_DIR || __dirname,
  SESSION_COOKIE_NAME: process.env.SESSION_COOKIE_NAME || "sia_session",
  SESSION_TTL_HOURS: toInt(process.env.SESSION_TTL_HOURS, 12),
  LOGIN_MAX_ATTEMPTS: toInt(process.env.LOGIN_MAX_ATTEMPTS, 5),
  LOGIN_WINDOW_MINUTES: toInt(process.env.LOGIN_WINDOW_MINUTES, 15),
  UPLOAD_DIR: process.env.UPLOAD_DIR || path.join(__dirname, "uploads"),
  MAX_UPLOAD_BYTES: toInt(process.env.MAX_UPLOAD_BYTES, 5 * 1024 * 1024),
};

config.isProduction = isProduction;

module.exports = config;
