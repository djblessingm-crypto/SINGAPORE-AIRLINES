"use strict";

// Boarding passes are NOT issued yet. Honest by design: a boarding pass is only
// ever produced for a genuinely existing, matching booking.

const { getBooking } = require("./booking-engine");

function getBoardingPass({ bookingRef, lastName } = {}) {
  const booking = getBooking(bookingRef);
  if (!booking) {
    return { ok: false, reason: "No boarding pass is available." };
  }

  const target = typeof lastName === "string" ? lastName.trim().toLowerCase() : "";
  const passenger =
    Array.isArray(booking.passengers) && target
      ? booking.passengers.find(
          (p) => p && typeof p.name === "string" && p.name.trim().toLowerCase().endsWith(target)
        )
      : null;

  if (!passenger) {
    return { ok: false, reason: "No boarding pass is available." };
  }

  // Boarding-pass issuance is not implemented; do not fabricate a document.
  return { ok: false, reason: "No boarding pass is available." };
}

module.exports = { getBoardingPass };
