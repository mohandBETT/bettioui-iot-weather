/* ============================================================================
 * script.js - Step 6: frontend logic (Fetch API)
 * Author : Mohand BETTIOUI - Web Technologies, Problem Set 5, Part 3
 *
 *   1. fetch("/api/readings/current")       -> display the current reading
 *   2. fetch("/api/readings/last24")        -> display the last 24 hours
 *   3. "Fetch Now": POST /api/readings/fetch-now, then refresh the page data
 * Only RELATIVE paths are used (no absolute server address): the same code works locally
 * and once deployed on Render.
 * ========================================================================== */

"use strict";

const $ = (id) => document.getElementById(id);
const DAY_MS = 24 * 60 * 60 * 1000;
const REFRESH_MS = 60 * 1000;                           // automatic refresh of the page data

/* ---------------------------------------------------------------------------
 * Helpers
 * ------------------------------------------------------------------------- */

/** Calls the API and returns the JSON, or throws an Error with the server message. */
async function api(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (networkError) {
    throw new Error("The server cannot be reached");
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function showMessage(text, kind) {
  $("message").textContent = text;
  $("message").className = `message ${kind || ""}`;
}

const formatDate = (date) => new Date(date).toLocaleString(undefined, {
  day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
});
const formatHour = (date) => new Date(date).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
const fixed = (n, d = 1) => Number(n).toFixed(d);

function sourceBadge(source) {
  const span = document.createElement("span");
  span.className = `badge badge-${source === "auto" ? "auto" : "manual"}`;
  span.textContent = source === "auto" ? "Automatic" : "Fetch Now";
  return span;
}

/* ---------------------------------------------------------------------------
 * 1. Current reading
 * ------------------------------------------------------------------------- */
async function loadCurrent() {
  try {
    const r = await api("/api/readings/current");
    $("curTemp").textContent = fixed(r.temperature);
    $("curHum").textContent = Math.round(r.humidity);
    $("humBar").style.width = `${Math.min(100, Math.max(0, r.humidity))}%`;
    $("curTime").textContent = formatDate(r.timestamp);
    const badge = $("curSource");
    badge.className = `badge badge-${r.source === "auto" ? "auto" : "manual"}`;
    badge.textContent = r.source === "auto" ? "Automatic" : "Fetch Now";
  } catch (error) {
    if (error.status === 404) {                         // empty database
      $("curTemp").textContent = "–";
      $("curHum").textContent = "–";
      $("humBar").style.width = "0";
      $("curTime").textContent = "No reading yet";
      $("curSource").textContent = "";
      $("curSource").className = "badge";
    } else {
      showMessage(error.message, "error");
    }
  }
}

/* ---------------------------------------------------------------------------
 * 2. Last 24 hours (statistics, charts, table) and all readings
 * ------------------------------------------------------------------------- */
function fillTable(tbody, readings, highlightId) {
  tbody.textContent = "";
  for (const r of readings) {
    const row = document.createElement("tr");
    if (r._id === highlightId) row.className = "new";

    const cells = [formatDate(r.timestamp), fixed(r.temperature), fixed(r.humidity, 0)];
    cells.forEach((text, i) => {
      const td = document.createElement("td");
      td.textContent = text;
      if (i > 0) td.className = "num";
      row.append(td);
    });

    const sourceCell = document.createElement("td");
    sourceCell.append(sourceBadge(r.source));
    row.append(sourceCell);

    const actions = document.createElement("td");
    actions.className = "actions";
    const del = document.createElement("button");
    del.type = "button";
    del.className = "btn btn-delete";
    del.textContent = "Delete";
    del.addEventListener("click", () => deleteReading(r));
    actions.append(del);
    row.append(actions);

    tbody.append(row);
  }
}

function fillStats(readings) {
  $("stCount").textContent = readings.length;
  if (readings.length === 0) {
    ["stMin", "stMax", "stHum"].forEach((id) => { $(id).textContent = "–"; });
    return;
  }
  const temps = readings.map((r) => r.temperature);
  const hums = readings.map((r) => r.humidity);
  $("stMin").textContent = fixed(Math.min(...temps));
  $("stMax").textContent = fixed(Math.max(...temps));
  $("stHum").textContent = fixed(hums.reduce((a, b) => a + b, 0) / hums.length, 0);
}

/**
 * Draws a simple line chart in an <svg> (no external library).
 * x axis: the last 24 hours; y axis: the values, with 4 grid lines.
 */
function drawChart(svg, readings, field, kind) {
  const W = 600, H = 200, left = 42, right = 12, top = 12, bottom = 28;
  const NS = "http://www.w3.org/2000/svg";
  svg.textContent = "";
  const el = (name, attrs, text) => {
    const node = document.createElementNS(NS, name);
    for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
    if (text !== undefined) node.textContent = text;
    svg.append(node);
    return node;
  };

  if (readings.length === 0) {
    el("text", { x: W / 2, y: H / 2, "text-anchor": "middle", class: "no-data" }, "No data for the last 24 hours");
    return;
  }

  const now = Date.now();
  const x0 = now - DAY_MS;
  const values = readings.map((r) => r[field]);
  let min = Math.min(...values), max = Math.max(...values);
  const pad = Math.max(1, (max - min) * 0.15);
  min = Math.floor(min - pad);
  max = Math.ceil(max + pad);
  if (field === "humidity") { min = Math.max(0, min); max = Math.min(100, max); }
  max = min + Math.ceil((max - min) / 4) * 4;          // 4 equal steps with round labels

  const sx = (t) => left + ((t - x0) / DAY_MS) * (W - left - right);
  const sy = (v) => top + (1 - (v - min) / (max - min)) * (H - top - bottom);

  // grid and y labels
  for (let i = 0; i <= 4; i++) {
    const v = min + ((max - min) * i) / 4;
    el("line", { x1: left, x2: W - right, y1: sy(v), y2: sy(v), stroke: "#e9eef2" });
    el("text", { x: left - 6, y: sy(v) + 4, "text-anchor": "end", class: "axis-label", fill: "#64707d", "font-size": 12 }, fixed(v, 0));
  }
  // x labels every 6 hours
  for (let i = 0; i <= 4; i++) {
    const t = x0 + (DAY_MS * i) / 4;
    el("text", { x: sx(t), y: H - 8, "text-anchor": i === 0 ? "start" : i === 4 ? "end" : "middle", fill: "#64707d", "font-size": 12 },
      i === 4 ? "now" : formatHour(t));
  }

  const points = readings
    .map((r) => [new Date(r.timestamp).getTime(), r[field]])
    .sort((a, b) => a[0] - b[0]);
  el("polyline", { points: points.map(([t, v]) => `${sx(t).toFixed(1)},${sy(v).toFixed(1)}`).join(" "), class: `line-${kind}` });
  for (const [t, v] of points) {
    const dot = el("circle", { cx: sx(t), cy: sy(v), r: 3.5, class: `dot-${kind}` });
    const title = document.createElementNS(NS, "title");
    title.textContent = `${formatDate(t)}: ${fixed(v, field === "humidity" ? 0 : 1)}${field === "humidity" ? " %" : " °C"}`;
    dot.append(title);
  }
}

async function loadLast24(highlightId) {
  try {
    const readings = await api("/api/readings/last24");
    fillStats(readings);
    drawChart($("chartTemp"), readings, "temperature", "temp");
    drawChart($("chartHum"), readings, "humidity", "hum");
    fillTable($("dayBody"), readings, highlightId);
    $("dayEmpty").hidden = readings.length > 0;
  } catch (error) {
    showMessage(error.message, "error");
  }
}

async function loadAll(highlightId) {
  try {
    const readings = await api("/api/readings");
    $("allCount").textContent = readings.length;
    fillTable($("allBody"), readings, highlightId);
  } catch (error) {
    showMessage(error.message, "error");
  }
}

async function loadHealth() {
  try {
    const h = await api("/api/health");
    $("location").textContent = `${h.location.name} (${h.location.latitude}° N, ${h.location.longitude}° E)`;
    $("dbStatus").textContent = h.database === "connected" ? "Database connected" : "Database disconnected";
    $("dbStatus").className = `status-pill ${h.database === "connected" ? "ok" : "ko"}`;
    const next = h.autoFetch.nextRun ? ` Next automatic reading: ${formatDate(h.autoFetch.nextRun)}.` : "";
    $("autoInfo").textContent = `A new reading is collected automatically every ${h.autoFetch.intervalMinutes} min.${next}`;
  } catch (error) {
    $("dbStatus").textContent = "Server unreachable";
    $("dbStatus").className = "status-pill ko";
  }
}

/** Reloads everything shown on the page. */
async function refreshAll(highlightId) {
  await Promise.all([loadHealth(), loadCurrent(), loadLast24(highlightId), loadAll(highlightId)]);
}

/* ---------------------------------------------------------------------------
 * 3. Fetch Now, and deletion of a reading
 * ------------------------------------------------------------------------- */
$("fetchBtn").addEventListener("click", async () => {
  const btn = $("fetchBtn");
  btn.disabled = true;
  btn.textContent = "Fetching…";
  showMessage("");
  try {
    const r = await api("/api/readings/fetch-now", { method: "POST" });
    showMessage(`New reading stored: ${fixed(r.temperature)} °C, ${Math.round(r.humidity)} %.`, "success");
    await refreshAll(r._id);
  } catch (error) {
    showMessage(`Error: ${error.message}`, "error");
  } finally {
    btn.disabled = false;
    btn.textContent = "Fetch Now";
  }
});

async function deleteReading(r) {
  if (!confirm(`Delete the reading of ${formatDate(r.timestamp)} (${fixed(r.temperature)} °C)?`)) {
    return;
  }
  try {
    await api(`/api/readings/${r._id}`, { method: "DELETE" });
    showMessage("Reading deleted.", "success");
    await refreshAll();
  } catch (error) {
    showMessage(`Error: ${error.message}`, "error");
  }
}

$("refreshBtn").addEventListener("click", () => refreshAll());

// First load, then automatic refresh (so the hourly readings appear by themselves)
refreshAll();
setInterval(() => refreshAll(), REFRESH_MS);
