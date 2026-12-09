"use strict";

// Email is NOT transported: no SMTP is configured. sendMail validates the
// inputs, records the message in the notifications.json outbox for later
// inspection, and truthfully reports that it was not sent. It never claims an
// email was delivered.

const crypto = require("crypto");
const database = require("./database");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function sendMail({ to, subject, body } = {}) {
  const recipient = typeof to === "string" ? to.trim() : "";
  if (!EMAIL_RE.test(recipient)) {
    return { queued: false, reason: "A valid recipient address is required." };
  }
  if (typeof subject !== "string" || !subject.trim()) {
    return { queued: false, reason: "A subject is required." };
  }
  if (typeof body !== "string" || !body.trim()) {
    return { queued: false, reason: "A message body is required." };
  }

  const record = {
    id: crypto.randomUUID(),
    type: "email",
    outbox: true,
    to: recipient,
    subject: subject.trim(),
    body,
    status: "not-sent",
    createdAt: new Date().toISOString(),
  };

  database.update("notifications", (list) => {
    list.push(record);
    return list;
  });

  console.warn(
    `[email-engine] Email transport is not configured; message to ${record.to} was NOT sent.`
  );

  return { queued: false, reason: "Email transport is not configured." };
}

module.exports = { sendMail };
