"use strict";

// Flight service. Nothing is published unless explicitly created through the
// API by a permitted role; the store starts empty.

const crypto = require("crypto");
const database = require("./database");

function bad(message) {
  const err = new Error(message);
  err.statusCode = 400;
  return err;
}

function listFlights() {
  const flights = database.read("flights");
  return Array.isArray(flights) ? flights : [];
}

function getFlight(ref) {
  if (typeof ref !== "string" || !ref.trim()) return null;
  const target = ref.trim().toUpperCase();
  return (
    listFlights().find(
      (f) =>
        f &&
        ((typeof f.ref === "string" && f.ref.toUpperCase() === target) ||
          (typeof f.flightNumber === "string" && f.flightNumber.toUpperCase() === target))
    ) || null
  );
}

function createFlight(payload = {}) {
  const flightNumber =
    typeof payload.flightNumber === "string" ? payload.flightNumber.trim() : "";
  const origin = typeof payload.origin === "string" ? payload.origin.trim() : "";
  const destination =
    typeof payload.destination === "string" ? payload.destination.trim() : "";

  if (!flightNumber) throw bad("A flight number is required.");
  if (!origin) throw bad("An origin is required.");
  if (!destination) throw bad("A destination is required.");

  const flight = {
    id: crypto.randomUUID(),
    ref: flightNumber.toUpperCase(),
    flightNumber: flightNumber.toUpperCase(),
    origin: origin.toUpperCase(),
    destination: destination.toUpperCase(),
    aircraft: typeof payload.aircraft === "string" ? payload.aircraft.trim() : "",
    departure: typeof payload.departure === "string" ? payload.departure.trim() : "",
    arrival: typeof payload.arrival === "string" ? payload.arrival.trim() : "",
    status: "scheduled",
    createdAt: new Date().toISOString(),
  };

  database.update("flights", (list) => {
    list.push(flight);
    return list;
  });
  return flight;
}

module.exports = { listFlights, getFlight, createFlight };
