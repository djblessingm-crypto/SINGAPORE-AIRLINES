"use strict";

// Backup service. Copies each root JSON store into
// UPLOAD_DIR/../backups/<timestamp>/. Source files are only ever read, never
// overwritten.

const fs = require("fs");
const path = require("path");
const config = require("./config");
const database = require("./database");

function backupsRoot() {
  return path.join(config.UPLOAD_DIR, "..", "backups");
}

function createBackup() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const dir = path.join(backupsRoot(), stamp);
  fs.mkdirSync(dir, { recursive: true });

  const copied = [];
  for (const name of database.KNOWN_COLLECTIONS) {
    const src = path.join(config.DATA_DIR, `${name}.json`);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(dir, `${name}.json`));
      copied.push(`${name}.json`);
    }
  }

  return {
    id: stamp,
    dir,
    files: copied,
    createdAt: new Date().toISOString(),
  };
}

function listBackups() {
  const root = backupsRoot();
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => {
      const dir = path.join(root, d.name);
      let files = [];
      try {
        files = fs.readdirSync(dir);
      } catch (err) {
        files = [];
      }
      return { id: d.name, dir, files };
    });
}

module.exports = { createBackup, listBackups };
