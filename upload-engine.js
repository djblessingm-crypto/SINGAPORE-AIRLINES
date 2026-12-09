"use strict";

// Safe upload validation helper. Enforces allowed extensions and a maximum
// size, and returns a sanitised basename with no directory components (no path
// traversal, no "..").

const path = require("path");
const config = require("./config");

const DEFAULT_ALLOWED_EXT = ["jpg", "jpeg", "png", "pdf"];

function validateUpload({ filename, size, allowedExt } = {}) {
  const allowed = (
    Array.isArray(allowedExt) && allowedExt.length ? allowedExt : DEFAULT_ALLOWED_EXT
  ).map((e) => String(e).toLowerCase().replace(/^\./, ""));

  if (typeof filename !== "string" || !filename.trim()) {
    return { ok: false, reason: "A filename is required." };
  }

  // Drop any directory component (handles both separators) and control chars.
  let base = filename.replace(/\\/g, "/").split("/").pop() || "";
  base = base.replace(/[\u0000-\u001f]/g, "").trim().replace(/^\.+/, "");

  if (!base || base === "." || base.indexOf("..") !== -1) {
    return { ok: false, reason: "Invalid filename." };
  }

  const ext = path.extname(base).toLowerCase().replace(/^\./, "");
  if (!ext || allowed.indexOf(ext) === -1) {
    return { ok: false, reason: `File type not allowed. Allowed: ${allowed.join(", ")}.` };
  }

  if (typeof size !== "number" || !Number.isFinite(size) || size <= 0) {
    return { ok: false, reason: "A valid file size is required." };
  }
  if (size > config.MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      reason: `File exceeds the maximum size of ${config.MAX_UPLOAD_BYTES} bytes.`,
    };
  }

  const safeBase = base.replace(/[^a-zA-Z0-9._-]/g, "_");
  return { ok: true, filename: safeBase };
}

module.exports = { validateUpload, DEFAULT_ALLOWED_EXT };
