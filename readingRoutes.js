/* ============================================================================
 * routes/readingRoutes.js - Step 4: API routes
 * Author : Mohand BETTIOUI - Web Technologies, Problem Set 5, Part 3
 *
 * Mounted in server.js with  app.use("/api", readingRoutes) :
 *
 *   Method  Endpoint                      Description
 *   POST    /api/readings/fetch-now       Fetch and store a new reading (on demand)
 *   GET     /api/readings/current         Get the latest reading
 *   GET     /api/readings/last24          Get the readings of the last 24 hours
 *   GET     /api/readings                 Get all readings
 *   DELETE  /api/readings/:id             Delete one reading
 * ========================================================================== */

"use strict";

const express = require("express");
const mongoose = require("mongoose");
const Reading = require("../models/Reading");
const fetchWeather = require("../utils/fetchWeather");

const router = express.Router();

const DAY_MS = 24 * 60 * 60 * 1000;

/** Sends a clear JSON error and logs unexpected ones. */
function sendError(res, err, status = 500) {
  if (status >= 500) {
    console.error(err.message);
  }
  res.status(status).json({ error: status === 500 ? "Server error" : err.message });
}

// POST /api/readings/fetch-now - fetch and store a new reading (on demand)
router.post("/readings/fetch-now", async (req, res) => {
  let data;
  try {
    data = await fetchWeather();
  } catch (err) {
    return sendError(res, err, 502);                      // 502 Bad Gateway: the weather API failed
  }
  try {
    const reading = await Reading.create({ ...data, source: "manual" });
    res.status(201).json(reading);
  } catch (err) {
    sendError(res, err, err.name === "ValidationError" ? 400 : 500);
  }
});

// GET /api/readings/current - the latest reading
router.get("/readings/current", async (req, res) => {
  try {
    const reading = await Reading.findOne().sort({ timestamp: -1 });
    if (!reading) {
      return res.status(404).json({ error: "No reading yet: click Fetch Now" });
    }
    res.json(reading);
  } catch (err) {
    sendError(res, err);
  }
});

// GET /api/readings/last24 - the readings of the last 24 hours (newest first)
router.get("/readings/last24", async (req, res) => {
  try {
    const since = new Date(Date.now() - DAY_MS);
    const readings = await Reading.find({ timestamp: { $gte: since } }).sort({ timestamp: -1 });
    res.json(readings);
  } catch (err) {
    sendError(res, err);
  }
});

// GET /api/readings - all the stored readings (newest first)
router.get("/readings", async (req, res) => {
  try {
    const readings = await Reading.find().sort({ timestamp: -1 });
    res.json(readings);
  } catch (err) {
    sendError(res, err);
  }
});

// DELETE /api/readings/:id - delete one reading
router.delete("/readings/:id", async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.id)) {
    return res.status(400).json({ error: "Invalid reading id" });
  }
  try {
    const reading = await Reading.findByIdAndDelete(req.params.id);
    if (!reading) {
      return res.status(404).json({ error: "Reading not found" });
    }
    res.json({ message: "Reading deleted", reading });
  } catch (err) {
    sendError(res, err);
  }
});

module.exports = router;
