"use strict";

// Booking service. All validation is performed server-side and the store
// starts empty (no seed bookings).

const crypto = require("crypto");
const database = require("./database");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_PASSENGERS = 9;
const REF_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function bad(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

function generateRef() {
  const bytes = crypto.randomBytes(6);
  let ref = "SA";
  for (let i = 0; i < 6; i += 1) {
    ref += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  }
  return ref;
}

function createBooking({ userId, flightRef, passengers, contact } = {}) {
  if (typeof userId !== "string" || !userId.trim()) {
    throw bad("A valid user is required.");
  }
  if (typeof flightRef !== "string" || !flightRef.trim()) {
    throw bad("A flight reference is required.");
  }
  if (!Array.isArray(passengers) || passengers.length < 1 || passengers.length > MAX_PASSENGERS) {
    throw bad(`Passengers must be an array of 1 to ${MAX_PASSENGERS}.`);
  }

  const normalisedPassengers = passengers.map((p) => {
    if (!p || typeof p !== "object") throw bad("Each passenger must be an object.");
    const name = typeof p.name === "string" ? p.name.trim() : "";
    if (!name) throw bad("Each passenger requires a name.");
    return {
      name,
      type: typeof p.type === "string" && p.type ? p.type : "Adult",
      seat: typeof p.seat === "string" && p.seat ? p.seat : null,
    };
  });

  if (!contact || typeof contact !== "object") {
    throw bad("Contact details are required.");
  }
  const email = typeof contact.email === "string" ? contact.email.trim() : "";
  if (!EMAIL_RE.test(email)) {
    throw bad("A valid contact email is required.");
  }
  const phone = typeof contact.phone === "string" ? contact.phone.trim() : "";
  const contactName = typeof contact.name === "string" ? contact.name.trim() : "";

  const existing = database.read("bookings");
  const taken = new Set(
    (Array.isArray(existing) ? existing : []).map((b) => (b && b.ref) || "")
  );
  let ref = generateRef();
  let guard = 0;
  while (taken.has(ref) && guard < 10) {
    ref = generateRef();
    guard += 1;
  }

  const now = new Date().toISOString();
  const booking = {
    id: crypto.randomUUID(),
    ref,
    userId: userId.trim(),
    flightRef: flightRef.trim(),
    passengers: normalisedPassengers,
    contact: { email, phone, name: contactName },
    status: "confirmed",
    createdAt: now,
    updatedAt: now,
  };

  database.update("bookings", (list) => {
    list.push(booking);
    return list;
  });

  return booking;
}

function getBooking(ref) {
  if (typeof ref !== "string" || !ref.trim()) return null;
  const target = ref.trim().toUpperCase();
  const bookings = database.read("bookings");
  if (!Array.isArray(bookings)) return null;
  return (
    bookings.find(
      (b) => b && typeof b.ref === "string" && b.ref.toUpperCase() === target
    ) || null
  );
}

function listBookingsByUser(userId) {
  if (typeof userId !== "string") return [];
  const bookings = database.read("bookings");
  if (!Array.isArray(bookings)) return [];
  return bookings.filter((b) => b && b.userId === userId);
}

module.exports = { createBooking, getBooking, listBookingsByUser };
