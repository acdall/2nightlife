import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";

const src = fs.readFileSync(new URL("../public/app.js", import.meta.url), "utf8");

function querySpotFromSearch(search) {
  var params;
  try {
    params = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
  } catch (err) {
    return null;
  }
  if (!params.has("lat") || !params.has("lon")) return null;
  var latRaw = String(params.get("lat") || "").trim();
  var lonRaw = String(params.get("lon") || "").trim();
  if (!latRaw || !lonRaw) return null;
  var lat = Number(latRaw);
  var lon = Number(lonRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  var label = params.get("label") || "";
  label = label.replace(/[\r\n]/g, " ").slice(0, 80);
  return { lat: lat, lon: lon, label: label, confirmed: true };
}

function readSpotFromData(data) {
  if (!data || typeof data.lat !== "number" || typeof data.lon !== "number") return null;
  if (data.lat === 0 && data.lon === 0) return null;
  return data;
}

test("app.js contains the querySpot and readSpot Null Island guards", () => {
  assert.match(src, /if \(!params\.has\("lat"\) \|\| !params\.has\("lon"\)\) return null;/);
  assert.match(src, /String\(params\.get\("lat"\) \|\| ""\)\.trim\(\)/);
  assert.match(src, /String\(params\.get\("lon"\) \|\| ""\)\.trim\(\)/);
  assert.match(src, /if \(!latRaw \|\| !lonRaw\) return null;/);
  assert.match(src, /if \(data\.lat === 0 && data\.lon === 0\) return null;/);
});

test("empty query is not a spot, so the homepage can show locate", () => {
  assert.equal(querySpotFromSearch(""), null);
  assert.equal(querySpotFromSearch("?"), null);
  assert.equal(querySpotFromSearch("?label=Portland"), null);
});

test("lat and lon must both be present and non-empty", () => {
  assert.equal(querySpotFromSearch("?lat=45.52345"), null);
  assert.equal(querySpotFromSearch("?lon=-122.67621"), null);
  assert.equal(querySpotFromSearch("?lat=45.52345&lon="), null);
  assert.equal(querySpotFromSearch("?lat=&lon=-122.67621"), null);
});

test("whitespace-only lat or lon is rejected", () => {
  assert.equal(querySpotFromSearch("?lat=%20&lon=%20"), null);
  assert.equal(querySpotFromSearch("?lat=   &lon=   "), null);
  assert.equal(querySpotFromSearch("?lat=\t&lon=1"), null);
  assert.equal(querySpotFromSearch("?lat=0&lon=  "), null);
});

test("a real deep link still works, including padded numbers", () => {
  assert.deepEqual(
    querySpotFromSearch("?lat=45.52345&lon=-122.67621&label=Portland,%20Oregon"),
    { lat: 45.52345, lon: -122.67621, label: "Portland, Oregon", confirmed: true }
  );
  assert.deepEqual(
    querySpotFromSearch("?lat=%2045.19%20&lon=%20-123.83%20"),
    { lat: 45.19, lon: -123.83, label: "", confirmed: true }
  );
});

test("equator or meridian values still work, and explicit 0,0 is accepted from the query", () => {
  assert.deepEqual(querySpotFromSearch("?lat=0&lon=1"), { lat: 0, lon: 1, label: "", confirmed: true });
  assert.deepEqual(querySpotFromSearch("?lat=1&lon=0"), { lat: 1, lon: 0, label: "", confirmed: true });
  assert.deepEqual(querySpotFromSearch("?lat=0&lon=0"), { lat: 0, lon: 0, label: "", confirmed: true });
});

test("non-numeric or out-of-range values are rejected", () => {
  assert.equal(querySpotFromSearch("?lat=abc&lon=-122"), null);
  assert.equal(querySpotFromSearch("?lat=91&lon=0"), null);
});

test("readSpot ignores a saved 0,0 Null Island spot and keeps any other saved coordinate", () => {
  assert.equal(readSpotFromData({ lat: 0, lon: 0, label: "Your spot", confirmed: true }), null);
  assert.deepEqual(
    readSpotFromData({ lat: 45.19, lon: -123.83, label: "Astoria", confirmed: true }),
    { lat: 45.19, lon: -123.83, label: "Astoria", confirmed: true }
  );
  assert.deepEqual(readSpotFromData({ lat: 0, lon: 1 }), { lat: 0, lon: 1 });
  assert.deepEqual(readSpotFromData({ lat: 1, lon: 0 }), { lat: 1, lon: 0 });
  assert.equal(readSpotFromData(null), null);
  assert.equal(readSpotFromData({ lat: "0", lon: "0" }), null);
});
