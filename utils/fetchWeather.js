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
 *
 * Robustness (needed once deployed on a shared cloud server):
 *   - if Open-Meteo answers HTTP 429 (too many requests from the shared IP
 *     address of the host) or a 5xx error, the request is retried once;
 *   - if Open-Meteo is still unavailable, the same two values are read from
 *     a second free public API without key (MET Norway, api.met.no), so the
 *     "sensor" keeps producing readings. Open-Meteo stays the main source.
 * ========================================================================== */

"use strict";

const axios = require("axios");

// The URL can be replaced (used by the automatic tests to simulate the API).
// When it is replaced, the backup source is disabled so that tests stay offline.
const CUSTOM_URL = process.env.WEATHER_API_URL;
const API_URL = CUSTOM_URL || "https://api.open-meteo.com/v1/forecast";
const BACKUP_URL = "https://api.met.no/weatherapi/locationforecast/2.0/compact";
const RETRY_DELAY_MS = 3000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Builds a short, readable reason from an axios error. */
function describe(err) {
  if (!err.response) return err.code || err.message;
  const data = err.response.data;
  const detail = data && typeof data === "object" && data.reason ? `: ${data.reason}` : "";
  return `HTTP ${err.response.status}${detail}`;
}

/** Main source: Open-Meteo. */
async function fromOpenMeteo(latitude, longitude) {
  const response = await axios.get(API_URL, {
    params: {
      latitude,
      longitude,
      current: "temperature_2m,relative_humidity_2m",
      timezone: "GMT",
    },
    timeout: 10000,                                     // 10 s maximum
  });
  const current = response.data && response.data.current;
  return {
    temperature: current ? Number(current.temperature_2m) : NaN,
    humidity: current ? Number(current.relative_humidity_2m) : NaN,
  };
}

/** Backup source: MET Norway (free, no key, needs an identifying User-Agent). */
async function fromMetNorway(latitude, longitude) {
  const response = await axios.get(BACKUP_URL, {
    params: { lat: latitude.toFixed(4), lon: longitude.toFixed(4) },
    headers: { "User-Agent": "IoT-Weather-Station/1.0 (USTHB student project, Mohand BETTIOUI)" },
    timeout: 10000,
  });
  const series = response.data && response.data.properties && response.data.properties.timeseries;
  const details = series && series[0] && series[0].data.instant.details;
  return {
    temperature: details ? Number(details.air_temperature) : NaN,
    humidity: details ? Number(details.relative_humidity) : NaN,
  };
}

const valid = (v) => Number.isFinite(v.temperature) && Number.isFinite(v.humidity);

/**
 * Reads one measurement.
 * @returns {Promise<{temperature: number, humidity: number, timestamp: Date}>}
 * @throws  {Error} if no source can be reached or the data is unexpected
 */
async function fetchWeather() {
  const latitude = Number(process.env.LATITUDE) || 36.75;
  const longitude = Number(process.env.LONGITUDE) || 3.06;

  let values = null;
  let reason = "";

  // 1) Open-Meteo, with one retry on 429 / 5xx
  for (let attempt = 1; attempt <= 2 && !values; attempt++) {
    try {
      values = await fromOpenMeteo(latitude, longitude);
    } catch (err) {
      reason = describe(err);
      const status = err.response && err.response.status;
      const retryable = status === 429 || (status >= 500 && status < 600);
      if (attempt === 1 && retryable) await wait(RETRY_DELAY_MS);
      else break;
    }
  }

  if (values && !valid(values)) {
    throw new Error("Weather API returned no temperature/humidity values");
  }

  // 2) Backup source (only with the real API, never during the tests)
  if (!values && !CUSTOM_URL) {
    try {
      const backup = await fromMetNorway(latitude, longitude);
      if (valid(backup)) {
        console.warn(`Open-Meteo unavailable (${reason}) -> reading taken from MET Norway`);
        values = backup;
      }
    } catch (err) {
      reason += ` / backup: ${describe(err)}`;
    }
  }

  if (!values) throw new Error(`Weather API unreachable (${reason})`);

  return {
    temperature: values.temperature,                    // °C
    humidity: values.humidity,                          // %
    timestamp: new Date(),                              // moment of the reading
  };
}

module.exports = fetchWeather;
