/* ============================================================================
 * server.js - Step 5: entry point of the IoT Weather Monitoring application
 * Author : Mohand BETTIOUI - Web Technologies, Problem Set 5, Part 3
 *
 *   - connects to MongoDB (local WeatherDB, or MongoDB Atlas once deployed);
 *   - serves the frontend (public/) and the REST API (/api/...);
 *   - collects a new reading automatically every hour (IoT simulation).
 *
 * Configuration (environment variables, see .env.example):
 *   MONGO_URI, PORT, LATITUDE, LONGITUDE, LOCATION_NAME, FETCH_INTERVAL_MINUTES
 * Locally they are read from the file .env; on Render they are entered in the
 * dashboard (the password of the database is never written in the code).
 * ========================================================================== */

"use strict";

// 1. Imports (dotenv loads .env when it exists; on Render the variables already exist)
require("dotenv").config({ quiet: true });
const express = require("express");
const mongoose = require("mongoose");
const path = require("path");

const Reading = require("./models/Reading");
const readingRoutes = require("./routes/readingRoutes");
const fetchWeather = require("./utils/fetchWeather");

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/WeatherDB";
const INTERVAL_MINUTES = Number(process.env.FETCH_INTERVAL_MINUTES) || 60;
const INTERVAL_MS = INTERVAL_MINUTES * 60 * 1000;

// State of the automatic collection (shown by GET /api/health)
const autoState = { lastRun: null, lastError: null, nextRun: null };

/* ----------------------------------------------------------------------------
 * Middlewares
 * -------------------------------------------------------------------------- */

// 3. JSON parsing
app.use(express.json());

// Short log of each API request (method, URL, status, duration)
app.use("/api", (req, res, next) => {
  const start = Date.now();
  res.on("finish", () => console.log(`${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start} ms)`));
  next();
});

// 4. Serve the frontend
app.use(express.static(path.join(__dirname, "public")));

// Information for the frontend and for monitoring (also used to keep the
// free Render instance awake with an external "ping" service)
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    database: mongoose.connection.readyState === 1 ? "connected" : "disconnected",
    location: {
      name: process.env.LOCATION_NAME || "Alger",
      latitude: Number(process.env.LATITUDE) || 36.75,
      longitude: Number(process.env.LONGITUDE) || 3.06,
    },
    autoFetch: { intervalMinutes: INTERVAL_MINUTES, ...autoState },
    uptimeSeconds: Math.round(process.uptime()),
  });
});

// 5. Reading routes, under the prefix /api
app.use("/api", readingRoutes);

// Unknown API route -> JSON 404
app.use("/api", (req, res) => {
  res.status(404).json({ error: `Unknown API route: ${req.method} ${req.originalUrl}` });
});

// Invalid JSON body or unexpected error -> JSON answer
app.use((err, req, res, next) => {
  const status = err.status || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: status >= 500 ? "Server error" : "Invalid request body" });
});

/* ----------------------------------------------------------------------------
 * 6. Periodic task (IoT simulation): a new reading every hour
 * -------------------------------------------------------------------------- */
async function fetchAndStore(source = "auto") {
  try {
    const data = await fetchWeather();
    const reading = await Reading.create({ ...data, source });
    autoState.lastRun = reading.timestamp;
    autoState.lastError = null;
    console.log(`[${source}] ${reading.temperature} °C, ${reading.humidity} % stored at ${reading.timestamp.toISOString()}`);
    return reading;
  } catch (err) {
    autoState.lastError = err.message;
    console.error(`[${source}] collection failed: ${err.message}`);
    return null;
  } finally {
    autoState.nextRun = new Date(Date.now() + INTERVAL_MS);
  }
}

/**
 * On start-up, take a reading at once if the last one is older than the
 * period (first start, or a free Render instance that was asleep), then
 * collect a new reading every INTERVAL_MINUTES.
 */
async function startAutoCollection() {
  const last = await Reading.findOne().sort({ timestamp: -1 });
  if (!last || Date.now() - last.timestamp.getTime() >= INTERVAL_MS) {
    await fetchAndStore("auto");
  } else {
    autoState.lastRun = last.timestamp;
    autoState.nextRun = new Date(Date.now() + INTERVAL_MS);
  }
  setInterval(fetchAndStore, INTERVAL_MS);             // setInterval(fetchAndStore, 60 * 60 * 1000)
  console.log(`Automatic collection every ${INTERVAL_MINUTES} min`);
}

/* ----------------------------------------------------------------------------
 * 2. Connect to MongoDB, then 7. start the server
 * -------------------------------------------------------------------------- */
async function start() {
  try {
    await mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    console.log(`Connected to MongoDB: ${mongoose.connection.name}`);
  } catch (err) {
    console.error("Cannot connect to MongoDB:", err.message);
    console.error("Check MONGO_URI (local MongoDB service, or Atlas user/password and Network Access).");
    process.exit(1);
  }

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT} (http://localhost:${PORT})`);
  });

  await startAutoCollection();
}

start();
