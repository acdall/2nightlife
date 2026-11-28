(function () {
  var gate = document.getElementById("gate");
  var earthEl = document.getElementById("earth");
  var copy = document.getElementById("earth-copy");
  var note = document.getElementById("earth-note");
  var countLine = document.getElementById("earth-count");
  var cities = document.getElementById("earth-cities");
  var yes = document.getElementById("yes");
  var no = document.getElementById("no");
  var ageNote = document.getElementById("age-note");
  var map = null;
  var timer = 0;
  var ac = null;
  var metros = null;
  var metrosPromise = null;
  var lastCells = [];
  var going = false;

  function say(text, lead) {
    if (!note) return;
    note.textContent = text;
    note.classList.toggle("lead", !!lead);
  }

  function setCount(n) {
    if (!countLine) return;
    if (n > 0) {
      countLine.hidden = false;
      countLine.textContent = n + " counted.";
    } else {
      countLine.hidden = true;
      countLine.textContent = "";
    }
  }

  function passed() {
    try {
      if (localStorage.getItem("nl21") === "1") return true;
      var age = Number(localStorage.getItem("nl-age"));
      if (Number.isFinite(age) && age >= 18) return true;
    } catch (err) { /* private mode */ }
    try {
      if (sessionStorage.getItem("nl-earth") === "1") return true;
    } catch (err) { /* private mode */ }
    return false;
  }

  function showGate() {
    if (gate) gate.hidden = false;
    if (earthEl) earthEl.hidden = true;
    if (copy) copy.hidden = true;
  }

  function loadMetros() {
    if (metros) return Promise.resolve(metros);
    if (metrosPromise) return metrosPromise;
    metrosPromise = fetch("/metros.json")
      .then(function (res) { return res.json(); })
      .then(function (rows) {
        metros = Array.isArray(rows) ? rows : [];
        return metros;
      })
      .catch(function () {
        metros = [];
        return metros;
      });
    return metrosPromise;
  }

  function millions(pop) {
    var m = pop / 1e6;
    if (m >= 10) return String(Math.round(m));
    return String(Math.round(m * 10) / 10);
  }

  function near(aLat, aLon, bLat, bLon) {
    return Math.abs(aLat - bLat) < 0.5 && Math.abs(aLon - bLon) < 0.5;
  }

  function openTown(city) {
    if (!city || going) return;
    if (!Number.isFinite(city.lat) || !Number.isFinite(city.lon)) return;
    going = true;
    var label = String(city.name || "").replace(/[\r\n]/g, " ").slice(0, 80);
    var url = "/?lat=" + encodeURIComponent(city.lat) + "&lon=" + encodeURIComponent(city.lon) + "&label=" + encodeURIComponent(label);
    if (!map) {
      location.href = url;
      return;
    }
    var left = false;
    function leave() {
      if (left) return;
      left = true;
      location.href = url;
    }
    map.flyTo({
      center: [city.lon, city.lat],
      zoom: Math.max(map.getZoom(), 4.2),
      speed: 0.85,
      curve: 1.3,
      essential: true,
    });
    map.once("moveend", leave);
    setTimeout(leave, 1600);
  }

  function paint(data) {
    if (!map || !map.getSource("heat")) return;
    var base = metros || [];
    var cells = (data && data.cells) || [];
    lastCells = cells;
    var features = base.map(function (city) {
      var counted = 0;
      cells.forEach(function (cell) {
        if (near(city.lat, city.lon, cell.lat, cell.lon)) counted += cell.people;
      });
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [city.lon, city.lat] },
        properties: { millions: city.pop / 1e6, counted: counted, label: city.name, pop: city.pop },
      };
    });
    cells.forEach(function (cell) {
      var covered = base.some(function (city) { return near(city.lat, city.lon, cell.lat, cell.lon); });
      if (covered) return;
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [cell.lon, cell.lat] },
        properties: { millions: 0, counted: cell.people, label: cell.label || "Counted city", pop: 0 },
      });
    });
    map.getSource("heat").setData({ type: "FeatureCollection", features: features });
    if (cities) {
      cities.replaceChildren();
      var countedRows = cells.filter(function (cell) { return cell.people > 0; }).slice(0, 4);
      var lines = countedRows.map(function (cell) {
        return {
          text: (cell.label || "Counted city") + " · " + cell.people + " counted",
          city: { name: cell.label || "Counted city", lat: cell.lat, lon: cell.lon },
        };
      });
      base.slice().sort(function (a, b) { return b.pop - a.pop; }).forEach(function (city) {
        if (lines.length >= 6) return;
        var already = cells.some(function (cell) { return near(city.lat, city.lon, cell.lat, cell.lon); });
        if (already) return;
        lines.push({
          text: city.name + " · " + millions(city.pop) + "m",
          city: { name: city.name, lat: city.lat, lon: city.lon },
        });
      });
      lines.forEach(function (line) {
        var li = document.createElement("li");
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "earth-city";
        btn.textContent = line.text;
        btn.addEventListener("click", function () { openTown(line.city); });
        li.appendChild(btn);
        cities.appendChild(li);
      });
    }
    if (!base.length && (!data || data.ok === false)) {
      say("The heat didn’t load.", false);
      setCount(0);
      return;
    }
    var countedPeople = cells.reduce(function (sum, cell) { return sum + (cell.people || 0); }, 0);
    say("Where the people are.", true);
    setCount(countedPeople);
  }

  async function load() {
    if (!map) return;
    if (ac) ac.abort();
    ac = new AbortController();
    try {
      var pending = await Promise.all([
        loadMetros(),
        fetch("/api/globe", { cache: "no-store", signal: ac.signal }).then(function (res) {
          return res.json().then(function (body) { return { ok: res.ok, body: body }; });
        }),
      ]);
      var globe = pending[1];
      paint(globe.ok ? globe.body : { ok: false, cells: [] });
    } catch (err) {
      if (err && err.name === "AbortError") return;
      paint({ ok: false, cells: [] });
    }
  }

  function candidates() {
    var rows = (metros || []).map(function (city) {
      return { name: city.name, lat: city.lat, lon: city.lon };
    });
    lastCells.forEach(function (cell) {
      rows.push({ name: cell.label || "Counted city", lat: cell.lat, lon: cell.lon });
    });
    return rows;
  }

  function pickCity(point) {
    if (!map) return null;
    var ranked = [];
    candidates().forEach(function (city) {
      if (!Number.isFinite(city.lat) || !Number.isFinite(city.lon)) return;
      var projected = map.project([city.lon, city.lat]);
      var back = map.unproject([projected.x, projected.y]);
      if (Math.abs(back.lng - city.lon) > 1.5 || Math.abs(back.lat - city.lat) > 1.5) return;
      ranked.push({ city: city, d: Math.hypot(projected.x - point.x, projected.y - point.y) });
    });
    ranked.sort(function (a, b) { return a.d - b.d; });
    if (!ranked.length) return null;
    var zoom = map.getZoom();
    var slop = zoom < 3 ? 26 : zoom < 5 ? 36 : 22;
    if (ranked[0].d > slop) return null;
    var next = ranked[1];
    if (next && zoom < 4 && next.d < ranked[0].d + 12) {
      var a = ranked[0].city;
      var b = next.city;
      if (Math.abs(a.lat - b.lat) > 0.4 || Math.abs(a.lon - b.lon) > 0.4) return null;
    }
    return ranked[0].city;
  }

  function bootMap() {
    if (!earthEl) return;
    if (!window.maplibregl || !window.NL_IMAGERY) {
      say("The earth didn’t load.", false);
      if (copy) copy.hidden = false;
      return;
    }
    var ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    map = new maplibregl.Map({
      container: earthEl,
      antialias: false,
      fadeDuration: 0,
      pixelRatio: ratio,
      refreshExpiredTiles: false,
      attributionControl: false,
      center: [-28, 16],
      zoom: window.innerWidth >= 900 ? 1.85 : 1.35,
      minZoom: 0.55,
      maxZoom: 16,
      maxPitch: 60,
      projection: { type: "globe" },
      renderWorldCopies: false,
      style: {
        version: 8,
        projection: { type: "globe" },
        sky: {
          "sky-color": "#000000",
          "horizon-color": "#2f5f8a",
          "sky-horizon-blend": 0.55,
          "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 4, 0.85, 7, 0],
        },
        sources: {
          satellite: {
            type: "raster",
            tiles: [window.NL_IMAGERY],
            tileSize: 256,
            maxzoom: 18,
            attribution: window.NL_ATTRIB_IMAGERY,
          },
          labels: {
            type: "raster",
            tiles: [window.NL_PLACES],
            tileSize: 256,
            maxzoom: 12,
            attribution: window.NL_ATTRIB_PLACES,
          },
          heat: { type: "geojson", data: { type: "FeatureCollection", features: [] } },
        },
        layers: [
          { id: "sat", type: "raster", source: "satellite", paint: window.NL_NIGHT },
          {
            id: "heat",
            type: "heatmap",
            source: "heat",
            paint: {
              "heatmap-weight": [
                "+",
                ["interpolate", ["linear"], ["coalesce", ["get", "millions"], 0], 0, 0, 1, 0.28, 4, 0.5, 10, 0.75, 20, 0.92, 36, 1],
                ["interpolate", ["linear"], ["coalesce", ["get", "counted"], 0], 0, 0, 12, 0.6, 50, 0.9, 140, 1.15],
              ],
              "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 0, 0.95, 2, 1, 4, 1.05, 7, 0.9],
              "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 0, 42, 2, 36, 4, 26, 7, 18, 11, 12],
              "heatmap-color": [
                "interpolate",
                ["linear"],
                ["heatmap-density"],
                0, "rgba(255,255,255,0)",
                0.08, "rgba(255,255,255,0.45)",
                0.2, "#ffe14a",
                0.38, "#ff8a1e",
                0.58, "#e31937",
                1, "#ff7a4a",
              ],
              "heatmap-opacity": 0.78,
            },
          },
          { id: "names", type: "raster", source: "labels", minzoom: 1.2, paint: { "raster-opacity": 0.85 } },
        ],
      },
    });
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showCompass: true }), "top-left");
    map.addControl(new maplibregl.AttributionControl({
      compact: true,
      customAttribution: "Cities © Natural Earth",
    }), "bottom-right");
    map.on("resize", liftCopy);
    function liftCopy() {
      if (!copy) return;
      var attrib = document.querySelector(".maplibregl-ctrl-attrib");
      if (attrib && !attrib.title) attrib.title = attrib.textContent.replace(/\s+/g, " ").trim();
      if (!attrib || window.innerWidth > 860) {
        copy.style.bottom = "";
        return;
      }
      copy.style.bottom = Math.ceil(attrib.getBoundingClientRect().height) + 18 + "px";
    }
    map.on("mousemove", function (event) {
      var canvas = map.getCanvas();
      if (canvas) canvas.style.cursor = pickCity(event.point) ? "pointer" : "";
    });
    map.on("click", function (event) {
      var city = pickCity(event.point);
      if (city) openTown(city);
    });
    map.on("load", function () {
      map.resize();
      liftCopy();
      setTimeout(liftCopy, 500);
      load();
      if (timer) clearInterval(timer);
      timer = setInterval(load, 60000);
    });
    map.on("error", function (event) {
      var message = event && event.error && event.error.message ? event.error.message : "";
      if (/raster|image|ajax|tile/i.test(message)) return;
      if (!map.loaded() && /style|projection|globe/i.test(message)) say("The earth didn’t load.", false);
    });
  }

  function showGlobe() {
    if (gate) gate.hidden = true;
    if (earthEl) earthEl.hidden = false;
    if (copy) copy.hidden = false;
    say("Loading the earth.", false);
    setCount(0);
    loadMetros();
    requestAnimationFrame(bootMap);
  }

  if (yes) {
    yes.addEventListener("click", function () {
      try { sessionStorage.setItem("nl-earth", "1"); } catch (err) { /* private mode */ }
      showGlobe();
    });
  }
  if (no) {
    no.addEventListener("click", function () {
      if (yes) yes.hidden = true;
      if (ageNote) ageNote.hidden = false;
    });
  }

  document.addEventListener("visibilitychange", function () {
    if (!map) return;
    if (document.hidden) {
      if (ac) ac.abort();
      if (timer) clearInterval(timer);
      timer = 0;
      return;
    }
    load();
    timer = setInterval(load, 60000);
  });

  if (passed()) showGlobe();
  else showGate();
})();
