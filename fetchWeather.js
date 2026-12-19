/* ============================================================================
 * utils/fetchWeather.js - Step 2: the weather fetcher (IoT sensor simulation)
 * Author : Mohand BETTIOUI - Web Technologies, Problem Set 5, Part 3
 *
 * Calls the public Open-Meteo API (free, no API key), extracts the current
 * temperature and relative humidity, and returns:
 *     { temperature, humidity, timestamp }
 *
 * Request sent (equivalent of the example of the statement, with the newer
 * "current" parameter that returns temperature AND humidity together):
 *   https://api.open-meteo.com/v1/forecast?latitude=36.75&longitude=3.06
 *        &current=temperature_2m,relative_humidity_2m&timezone=GMT
 * ========================================================================== */

"use strict";

const axios = require("axios");

// The URL can be replaced (used by the automatic tests to simulate the API)
const API_URL = process.env.WEATHER_API_URL || "https://api.open-meteo.com/v1/forecast";

/**
 * Reads one measurement from Open-Meteo.
 * @returns {Promise<{temperature: number, humidity: number, timestamp: Date}>}
 * @throws  {Error} if the API cannot be reached or returns unexpected data
 */
async function fetchWeather() {
  const latitude = Number(process.env.LATITUDE) || 36.75;
  const longitude = Number(process.env.LONGITUDE) || 3.06;

  let response;
  try {
    response = await axios.get(API_URL, {
      params: {
        latitude,
        longitude,
        current: "temperature_2m,relative_humidity_2m",
        timezone: "GMT",
      },
      timeout: 10000,                                   // 10 s maximum
    });
  } catch (err) {
    const reason = err.response ? `HTTP ${err.response.status}` : err.code || err.message;
    throw new Error(`Weather API unreachable (${reason})`);
  }

  const current = response.data && response.data.current;
  const temperature = current ? Number(current.temperature_2m) : NaN;
  const humidity = current ? Number(current.relative_humidity_2m) : NaN;

  if (!Number.isFinite(temperature) || !Number.isFinite(humidity)) {
    throw new Error("Weather API returned no temperature/humidity values");
  }

  return {
    temperature,                                        // °C
    humidity,                                           // %
    timestamp: new Date(),                              // moment of the reading
  };
}

module.exports = fetchWeather;
