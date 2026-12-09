"use strict";

require("dotenv").config();

const path = require("path");
const express = require("express");
const helmet = require("helmet");

const config = require("./config");
const database = require("./database");
const setupDatabase = require("./database-setup");
const registerApi = require("./api");

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", true);

// Security headers. The CSP is kept permissive only for the inline <style>/
// <script> used by the existing static pages and the images served from
// core-normal.trae.ai; everything else is locked to 'self'.
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", "data:", "https://core-normal.trae.ai"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        scriptSrcAttr: ["'unsafe-inline'"],
        fontSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        upgradeInsecureRequests: null,
      },
    },
  })
);

// JSON body parsing (with a 1mb cap). Parse errors are handled by the error
// handler below and returned as 400 (never a crash).
app.use(express.json({ limit: "1mb" }));

// Static assets and pages.
app.use("/assets", express.static(path.join(__dirname, "assets")));
app.use(express.static(path.join(__dirname, "html")));

app.get("/", (req, res) => res.sendFile(path.join(__dirname, "html", "index.html")));
app.get("/health", (req, res) => res.json({ status: "online", time: new Date().toISOString() }));

// API.
registerApi(app);

// Generic 404 for any unmatched route.
app.use((req, res) => {
  res.status(404).json({ error: "Not found." });
});

// Error handler. Never leaks stack traces in production.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err && (err.type === "entity.parse.failed" || (err instanceof SyntaxError && "body" in err))) {
    return res.status(400).json({ error: "Invalid JSON body." });
  }
  const status = (err && (err.statusCode || err.status)) || 500;
  if (config.isProduction) {
    return res.status(status).json({ error: "Server error." });
  }
  return res.status(status).json({ error: (err && err.message) || "Server error." });
});

async function start() {
  database.init();
  await setupDatabase();

  if (!config.SESSION_SECRET) {
    if (config.isProduction) {
      console.error(
        "[fatal] SESSION_SECRET is not set. Refusing to start; authentication would be fail-closed."
      );
      process.exit(1);
    }
    console.warn(
      "[startup] SESSION_SECRET is not set. Authentication is DISABLED (fail-closed): " +
        "protected routes will respond 503 until SESSION_SECRET is configured."
    );
  }

  const port = config.PORT;
  app.listen(port, () => {
    console.log(`Singapore Airlines PTFS server running at http://localhost:${port}`);
  });
}

start().catch((err) => {
  console.error("[fatal] Failed to start server:", err && err.message ? err.message : err);
  process.exit(1);
});
