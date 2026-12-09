"use strict";

// Online check-in is NOT implemented yet. This is honest by design: unless a
// matching booking genuinely exists it reports that check-in is unavailable
// (bookings.json starts empty, so in practice it never finds one).

const { getBooking } = require("./booking-engine");

function checkIn({ bookingRef, lastName } = {}) {
  const booking = getBooking(bookingRef);
  if (!booking) {
    return { ok: false, reason: "Check-in is not yet available." };
  }

  const target = typeof lastName === "string" ? lastName.trim().toLowerCase() : "";
  const match =
    target &&
    Array.isArray(booking.passengers) &&
    booking.passengers.some(
      (p) => p && typeof p.name === "string" && p.name.trim().toLowerCase().endsWith(target)
    );

  if (!match) {
    return { ok: false, reason: "No matching booking was found." };
  }

  return { ok: false, reason: "Check-in is not yet available." };
}

module.exports = { checkIn };
