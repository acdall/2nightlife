import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import vm from "node:vm";
import { pathToFileURL } from "node:url";

const src = fs.readFileSync(new URL("../src/index.js", import.meta.url), "utf8");

function extractFn(name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`missing ${name}`);
  const brace = src.indexOf("{", start);
  let depth = 0;
  for (let i = brace; i < src.length; i++) {
    if (src[i] === "{") depth++;
    else if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`unclosed ${name}`);
}

function loadScorer() {
  const code = [
    "function __name(fn, name) { try { Object.defineProperty(fn, 'name', { value: name, configurable: true }); } catch {} return fn; }",
    "function milesBetween(aLat, aLon, bLat, bLon) {",
    "  const toRad = (d) => d * Math.PI / 180;",
    "  const dLat = toRad(bLat - aLat), dLon = toRad(bLon - aLon);",
    "  const s = Math.sin(dLat/2)**2 + Math.cos(toRad(aLat))*Math.cos(toRad(bLat))*Math.sin(dLon/2)**2;",
    "  return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(s)));",
    "}",
    "function bandFor(count, capacity) {",
    "  const cap = capacity > 0 ? capacity : 40;",
    "  const ratio = count / cap;",
    "  if (ratio >= 1) return 'packed';",
    "  if (ratio >= 0.85) return 'stools';",
    "  if (ratio >= 0.6) return 'lively';",
    "  if (count > 0) return 'ok';",
    "  return 'dead';",
    "}",
    "function openWindow(venue, t) {",
    "  if (venue._forcedWindow) return venue._forcedWindow;",
    "  return { open: true, label: 'open' };",
    "}",
    extractFn("clamp"),
    extractFn("hardWet"),
    extractFn("typical"),
    extractFn("estimateVenues"),
    extractFn("scoreVenues"),
    extractFn("bestBet"),
    "globalThis.clamp = clamp; globalThis.hardWet = hardWet; globalThis.typical = typical;",
    "globalThis.estimateVenues = estimateVenues; globalThis.scoreVenues = scoreVenues; globalThis.bestBet = bestBet;",
  ].join("\n");
  const ctx = { Math, Boolean, Number, String, Date, Object, Map, console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return ctx;
}

const api = loadScorer();

function fridayEvening(overrides = {}) {
  return {
    weekday: "Fri",
    dow: 5,
    hour: 21,
    minute: 0,
    minutes: 1260,
    isFriday: true,
    isWeekend: false,
    date: "2026-11-27",
    ...overrides,
  };
}

function night(local, extras = {}) {
  return {
    local,
    weather: { tempF: 60, feelsF: 60, precipIn: 0, snowIn: 0, rainNext3h: 0, windMph: 5, gustMph: 7 },
    aqi: { usAqi: 20, pollen: null },
    games: { live: 0, soon: 0, fightNight: false },
    holidays: [],
    calendar: { payday: false, firstFriday: false },
    sun: { isDark: true, moon: 0.2 },
    feeds: { barNights: [], homeGames: [], forecast: null, metar: null, pollen: null, quake: null, wiki: null, marine: null, buzz: { score: 0, hits: [] }, gulfCarnival: false },
    ...extras,
    weather: { tempF: 60, feelsF: 60, precipIn: 0, snowIn: 0, rainNext3h: 0, windMph: 5, gustMph: 7, ...(extras.weather || {}) },
    feeds: { barNights: [], homeGames: [], forecast: null, metar: null, pollen: null, quake: null, wiki: null, marine: null, buzz: { score: 0, hits: [] }, gulfCarnival: false, ...(extras.feeds || {}) },
  };
}

function venue(id, kind, extra = {}) {
  return {
    id,
    name: id,
    short: id,
    address: "",
    lat: 46.19,
    lon: -123.83,
    kind,
    deck: false,
    local: 0.5,
    tourist: 0.5,
    sports: false,
    music: false,
    capacity: 40,
    ...extra,
  };
}

const origin = { lat: 46.19, lon: -123.83 };

test("typical is deterministic and Friday night is busier than Monday afternoon", () => {
  const fri = api.typical("dive", fridayEvening());
  const mon = api.typical("dive", { weekday: "Mon", dow: 1, hour: 15, minute: 0, isFriday: false, isWeekend: false });
  assert.equal(fri, api.typical("dive", fridayEvening()));
  assert.ok(fri > mon, `expected Friday ${fri} > Monday ${mon}`);
});

test("typical and fused scores are bounded 0..99", () => {
  for (const kind of ["brewery", "taproom", "cocktail", "dive", "late", "wine", "hotel", "unknown"]) {
    for (const hour of [0, 8, 11, 17, 21, 23]) {
      const v = api.typical(kind, fridayEvening({ hour, minutes: hour * 60 }));
      assert.ok(v >= 0 && v <= 92, `typical ${kind} ${hour}: ${v}`);
    }
  }
  const rooms = api.scoreVenues(
    [venue("x", "late", { deck: true, tourist: 1, local: 1, sports: true, music: true })],
    night(fridayEvening(), {
      weather: { tempF: 30, feelsF: 20, precipIn: 1, snowIn: 2, rainNext3h: 1, windMph: 40, gustMph: 50 },
      aqi: { usAqi: 200 },
      games: { live: 4, soon: 2, fightNight: true },
      holidays: [{ today: true, name: "New Year's Eve" }],
      calendar: { payday: true, firstFriday: true },
      sun: { isDark: true, moon: 1 },
      feeds: { barNights: ["New Year's Eve"], homeGames: [{ name: "Blazers", live: true }], buzz: { score: 20, hits: ["packed"] }, wiki: { deltaPct: 80 }, marine: { waveFt: 12 }, quake: { mag: 5, miles: 10 }, gulfCarnival: true },
    }),
    origin
  );
  assert.equal(rooms[0].source, "estimated");
  assert.ok(rooms[0].score >= 0 && rooms[0].score <= 99);
});

test("closed rooms stay at score 0, band closed, and out of the heat", () => {
  const v = venue("closed", "dive", { _forcedWindow: { open: false, label: "closed today" } });
  const rooms = api.scoreVenues([v], night(fridayEvening()), origin);
  assert.equal(rooms[0].open, false);
  assert.equal(rooms[0].score, 0);
  assert.equal(rooms[0].band, "closed");
  assert.equal(rooms[0].live, false);
  assert.equal(rooms[0].source, "estimated");
  assert.equal(api.bestBet(rooms), null);
});

test("a fresh staff headcount overrides the estimate and is the only live source", () => {
  const v = venue("bar", "dive");
  const estimated = api.scoreVenues([v], night(fridayEvening()), origin);
  assert.equal(estimated[0].source, "estimated");
  assert.equal(estimated[0].live, false);
  assert.ok(estimated[0].score > 0);
  const counts = new Map([["bar", 12]]);
  const counted = api.scoreVenues([v], night(fridayEvening()), origin, counts);
  assert.equal(counted[0].source, "counted");
  assert.equal(counted[0].live, true);
  assert.equal(counted[0].score, 12);
  assert.ok(counted[0].why[0].includes("staff count"));
  // closed rooms cannot be marked live even with a count
  const shut = venue("bar", "dive", { _forcedWindow: { open: false, label: "closed" } });
  const ignored = api.scoreVenues([shut], night(fridayEvening()), origin, counts);
  assert.equal(ignored[0].live, false);
  assert.equal(ignored[0].score, 0);
  assert.equal(ignored[0].band, "closed");
});

test("missing signals degrade gracefully instead of throwing", () => {
  const sparse = {
    local: fridayEvening(),
    weather: {},
    aqi: {},
    games: {},
    holidays: [],
    calendar: {},
    sun: {},
    feeds: {},
  };
  const rooms = api.scoreVenues([venue("bar", "dive")], sparse, origin);
  assert.equal(rooms[0].source, "estimated");
  assert.ok(Number.isFinite(rooms[0].score));
  assert.ok(rooms[0].score >= 0 && rooms[0].score <= 99);
  assert.ok(rooms[0].why[0].startsWith("typical Fri"));
});

test("app.js labels estimates and no longer says None counted", () => {
  const app = fs.readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  assert.doesNotMatch(app, /None counted/);
  assert.match(app, /Estimates only — no live headcount/);
  assert.match(app, /isCounted/);
  assert.match(app, /heatRatio/);
  assert.match(app, /Estimated/);
});

test("worker still has COUNT_KEY, snapshot, and the 15-minute cron hooks", () => {
  assert.match(src, /env\.COUNT_KEY/);
  assert.match(src, /async function snapshot/);
  assert.match(src, /pruneCounts\(env\.DB\)/);
  assert.match(src, /ctx\.waitUntil\(loadGames\(ctx\)\)/);
});


function loadUi() {
  const app = fs.readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  function extractFn(name) {
    const start = app.indexOf(`function ${name}(`);
    if (start < 0) throw new Error("missing " + name);
    const brace = app.indexOf("{", start);
    let depth = 0;
    for (let i = brace; i < app.length; i++) {
      if (app[i] === "{") depth++;
      else if (app[i] === "}") {
        depth--;
        if (depth === 0) return app.slice(start, i + 1);
      }
    }
    throw new Error("unclosed " + name);
  }
  const code = [
    extractFn("isCounted"),
    extractFn("fullness"),
    extractFn("heatRatio"),
    extractFn("hashId"),
    extractFn("unit"),
    extractFn("crowdFeatures"),
    extractFn("sortOpenRows"),
    "globalThis.isCounted = isCounted;",
    "globalThis.crowdFeatures = crowdFeatures;",
    "globalThis.sortOpenRows = sortOpenRows;",
  ].join("\n");
  const ctx = { Math, Number, String, Boolean, Object, console };
  ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  return ctx;
}

test("index.html honestly describes estimates, not a counts-only map", () => {
  const html = fs.readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  assert.doesNotMatch(html, /heat map stays dark until a room has a real count/i);
  assert.doesNotMatch(html, /A number shows up only when someone counted the room/i);
  assert.match(html, /based on typical nights for that kind of place, adjusted for hours, weather, games and similar signals/);
  assert.match(html, /A room shows a real number only when someone counts it/);
});

test("people layer filters out estimates, and crowdFeatures marks them est:1", () => {
  const app = fs.readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  assert.match(app, /id: "people"/);
  assert.match(app, /filter: \["!=", \["get", "est"\], 1\]/);
  const ui = loadUi();
  const rooms = [
    { id: "c", name: "Counted", open: true, score: 12, capacity: 40, source: "counted", live: true, band: "ok", lat: 46.19, lon: -123.83 },
    { id: "e", name: "Estimated", open: true, score: 64, capacity: 40, source: "estimated", live: false, band: "lively", lat: 46.2, lon: -123.84 },
    { id: "z", name: "Closed", open: false, score: 0, capacity: 40, source: "estimated", live: false, band: "closed", lat: 46.21, lon: -123.85 },
  ];
  const features = ui.crowdFeatures(rooms);
  const est = features.filter((f) => f.properties.est === 1);
  const counted = features.filter((f) => f.properties.est === 0);
  assert.ok(est.length > 0, "estimates still feed the heatmap");
  assert.ok(counted.length > 0, "counted rooms still have person dots");
  assert.equal(counted.length, 12);
  assert.ok(features.every((f) => f.properties.est === 0 || f.properties.est === 1));
});

test("open rooms with a zero estimate say 'open · no estimate', and popup values are escaped", () => {
  const app = fs.readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
  assert.doesNotMatch(app, /estimated soon/);
  assert.match(app, /open · no estimate/);
  assert.match(app, /esc\(String\(r\.score\)\)/);
  assert.match(app, /esc\(r\.band \|\| "quiet"\)/);
});

test("counted rooms sort ahead of estimates in the open list", () => {
  const ui = loadUi();
  const rows = [
    { id: "e1", source: "estimated", live: false, score: 80, open: true },
    { id: "c1", source: "counted", live: true, score: 8, open: true },
    { id: "e2", source: "estimated", live: false, score: 50, open: true },
    { id: "c2", source: "counted", live: true, score: 20, open: true },
  ];
  const sorted = ui.sortOpenRows(rows).map((r) => r.id);
  assert.deepEqual(sorted, ["c2", "c1", "e1", "e2"]);
});

test("wrangler config has no raw database id", () => {
  const cfg = fs.readFileSync(new URL("../wrangler.jsonc", import.meta.url), "utf8");
  assert.match(cfg, /REPLACE_WITH_EXISTING_BUSYBAR_D1_ID/);
  assert.doesNotMatch(cfg, /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/);
});

test("no UUID-shaped database_id appears anywhere in the tree", () => {
  const root = new URL("..", import.meta.url);
  const skip = new Set(["vendor", "node_modules", ".git", ".wrangler"]);
  const uuid = /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/;
  const key = /["']?database_id["']?\s*:\s*["']([^"']+)["']/;
  const hits = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      if (skip.has(ent.name)) continue;
      const p = new URL(ent.name + (ent.isDirectory() ? "/" : ""), dir);
      if (ent.isDirectory()) {
        walk(p);
        continue;
      }
      let text;
      try { text = fs.readFileSync(p, "utf8"); } catch { continue; }
      for (const line of text.split(/\n/)) {
        const m = line.match(key);
        if (m && uuid.test(m[1])) hits.push(p.pathname);
      }
    }
  }
  walk(root);
  assert.equal(hits.length, 0, "UUID-shaped database_id found in tree");
});
