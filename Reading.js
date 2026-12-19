/* ============================================================================
 * models/Reading.js - Step 3: Mongoose schema and model
 * Author : Mohand BETTIOUI - Web Technologies, Problem Set 5, Part 3
 *
 * Each document of the collection "readings" represents ONE sensor reading.
 * ========================================================================== */

"use strict";

const mongoose = require("mongoose");

const readingSchema = new mongoose.Schema({
  // Air temperature at 2 m, in °C
  temperature: {
    type: Number,
    required: [true, "The temperature is required"],
    min: [-90, "Temperature too low"],
    max: [60, "Temperature too high"],
  },

  // Relative humidity at 2 m, in %
  humidity: {
    type: Number,
    required: [true, "The humidity is required"],
    min: [0, "The humidity must be between 0 and 100"],
    max: [100, "The humidity must be between 0 and 100"],
  },

  // Date and time of the reading
  timestamp: {
    type: Date,
    required: [true, "The timestamp is required"],
  },

  // How the reading was collected: "auto" (every hour) or "manual" (Fetch Now)
  source: {
    type: String,
    enum: ["auto", "manual"],
    default: "manual",
  },
});

// Index on the date: the "latest reading" and "last 24 hours" queries stay fast
readingSchema.index({ timestamp: -1 });

// Model "Reading" -> collection "readings"
module.exports = mongoose.model("Reading", readingSchema);
