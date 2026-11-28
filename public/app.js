(function () {
  var AGE = "nl21";
  var SPOT = "nl-spot";
  var API = document.body.getAttribute("data-api") || "/api";
  var gate = document.getElementById("gate");
  var app = document.getElementById("app");
  var locate = document.getElementById("locate");
  var board = document.getElementById("board");
  var respot = document.getElementById("respot");
  var map;
  var markers = [];
  var you;
  var heatReady = false;
  var fitted = "";
  var spot = null;
  var pendingRooms = null;
  var pendingPlace = null;
  var radiusMi = 1.6;
  var timer = 0;
  var ac = null;
  var markerSig = "";
  var lastRooms = [];

  function finePointer() {
    return !!(window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches);
  }

  function milesBetween(lat1, lon1, lat2, lon2) {
    var r = 3958.8;
    var p1 = (lat1 * Math.PI) / 180;
    var p2 = (lat2 * Math.PI) / 180;
    var dLat = ((lat2 - lat1) * Math.PI) / 180;
    var dLon = ((lon2 - lon1) * Math.PI) / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(p1) * Math.cos(p2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * r * Math.asin(Math.min(1, Math.sqrt(a)));
  }

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function readSpot() {
    try {
      var raw = localStorage.getItem(SPOT);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || typeof data.lat !== "number" || typeof data.lon !== "number") return null;
      if (data.lat === 0 && data.lon === 0) return null;
      return data;
    } catch (err) {
      return null;
    }
  }

  function saveSpot(next) {
    next.confirmed = true;
    spot = next;
    try { localStorage.setItem(SPOT, JSON.stringify(next)); } catch (err) { /* private mode */ }
    fitted = "";
    showBoard();
  }

  function showApp() {
    try { localStorage.setItem(AGE, "1"); } catch (err) { /* private mode */ }
    if (gate) gate.hidden = true;
    if (app) app.hidden = false;
    var saved = readSpot();
    if (saved && finePointer() && !saved.confirmed && !(saved.accuracy > 0 && saved.accuracy <= 1500)) {
      enterLocate();
      offerSaved(saved);
      return;
    }
    if (saved) saveSpot(saved);
    else enterLocate();
  }

  function offerSaved(saved) {
    var roughBtn = document.getElementById("use-rough");
    var msg = document.getElementById("locate-msg");
    if (roughBtn) {
      roughBtn.hidden = false;
      roughBtn.textContent = saved.label ? "Use " + saved.label : "Use last fix";
      roughBtn.setAttribute("data-lat", String(saved.lat));
      roughBtn.setAttribute("data-lon", String(saved.lon));
      roughBtn.setAttribute("data-acc", saved.accuracy == null ? "" : String(saved.accuracy));
    }
    if (msg) {
      msg.textContent = saved.label
        ? "Last time this landed on " + saved.label + ". Type the neighborhood if that was the wrong town."
        : "The last fix had no precise spot. Type the neighborhood, or use the last fix.";
    }
  }

  function enterLocate() {
    if (timer) clearInterval(timer);
    timer = 0;
    if (ac) ac.abort();
    ac = null;
    if (locate) locate.hidden = false;
    if (board) board.hidden = true;
    if (respot) respot.hidden = true;
    var eyebrow = document.getElementById("eyebrow");
    if (eyebrow) eyebrow.textContent = "World";
    suggestIp();
  }

  function confirmedAge() {
    try {
      var raw = localStorage.getItem("nl-age");
      if (raw != null && raw !== "") {
        var n = Number(raw);
        if (Number.isFinite(n)) return n;
      }
      if (localStorage.getItem(AGE) === "1") return 21;
    } catch (err) { /* private mode */ }
    return 0;
  }

  var agePlace = null;
  function placeAllowed(place) {
    if (!place) return true;
    if (place.banned) return false;
    var need = Number(place.age);
    if (!Number.isFinite(need)) return true;
    return confirmedAge() >= need;
  }

  function showAgeGate(place) {
    agePlace = place || {};
    if (timer) clearInterval(timer);
    timer = 0;
    if (ac) ac.abort();
    ac = null;
    if (app) app.hidden = true;
    if (gate) gate.hidden = false;
    var need = Number(agePlace.age);
    var kicker = document.getElementById("age-kicker");
    var yesBtn = document.getElementById("yes");
    var noBtn = document.getElementById("no");
    var note = document.getElementById("age-note");
    if (agePlace.banned) {
      if (gate) gate.hidden = true;
      if (app) app.hidden = false;
      enterLocate();
      var msg = document.getElementById("locate-msg");
      if (msg) msg.textContent = "Alcohol isn’t sold there. Pick another town.";
      return;
    }
    if (!Number.isFinite(need)) need = 21;
    if (kicker) kicker.textContent = need + "+";
    if (yesBtn) {
      yesBtn.hidden = false;
      yesBtn.textContent = "I am " + need + " or older";
    }
    if (noBtn) {
      noBtn.hidden = false;
      noBtn.textContent = "I am under " + need;
    }
    if (note) {
      note.hidden = true;
      note.textContent = "You need to be " + need + ". This check is on you.";
    }
  }

  var yes = document.getElementById("yes");
  if (yes) yes.addEventListener("click", function () {
    var need = agePlace && Number.isFinite(Number(agePlace.age)) ? Number(agePlace.age) : 21;
    var next = Math.max(confirmedAge(), need);
    try {
      localStorage.setItem("nl-age", String(next));
      if (next >= 21) localStorage.setItem(AGE, "1");
    } catch (err) { /* private mode */ }
    if (gate) gate.hidden = true;
    if (app) app.hidden = false;
    showBoard();
  });
  var no = document.getElementById("no");
  if (no) {
    no.addEventListener("click", function () {
      var note = document.getElementById("age-note");
      if (note) note.hidden = false;
    });
  }
  if (respot) {
    respot.addEventListener("click", function () {
      try { localStorage.removeItem(SPOT); } catch (err) { /* private mode */ }
      spot = null;
      enterLocate();
    });
  }

  function nearConnection(lat, lon) {
    if (!ipBtn || ipBtn.hidden) return false;
    var ilat = Number(ipBtn.getAttribute("data-lat"));
    var ilon = Number(ipBtn.getAttribute("data-lon"));
    if (!Number.isFinite(ilat) || !Number.isFinite(ilon)) return false;
    return milesBetween(lat, lon, ilat, ilon) < 8;
  }

  function takeFix(pos) {
    var msg = document.getElementById("locate-msg");
    var roughBtn = document.getElementById("use-rough");
    var lat = pos.coords.latitude;
    var lon = pos.coords.longitude;
    var acc = pos.coords.accuracy;
    var rough =
      !Number.isFinite(acc) ||
      acc > 1500 ||
      (finePointer() && nearConnection(lat, lon) && acc > 80);
    if (!rough) {
      if (roughBtn) roughBtn.hidden = true;
      saveSpot({ lat: lat, lon: lon, label: "", accuracy: acc });
      return;
    }
    if (roughBtn) {
      roughBtn.hidden = false;
      roughBtn.textContent = "Use this fix";
      roughBtn.setAttribute("data-lat", String(lat));
      roughBtn.setAttribute("data-lon", String(lon));
      roughBtn.setAttribute("data-acc", String(acc || ""));
    }
    var width = Number.isFinite(acc) ? Math.max(1, Math.round(acc / 1609.344)) : null;
    if (msg) {
      msg.textContent = width
        ? "This fix is about " + width + " mile" + (width === 1 ? "" : "s") + " wide. Type the neighborhood, or use the fix."
        : "This fix didn’t include a width. Type the neighborhood, or use the fix.";
    }
  }

  var geo = document.getElementById("geo");
  if (geo) {
    geo.addEventListener("click", function () {
      var msg = document.getElementById("locate-msg");
      if (!navigator.geolocation) {
        if (msg) msg.textContent = "This browser won’t share a location. Type a city.";
        return;
      }
      geo.disabled = true;
      if (msg) msg.textContent = "Finding you…";
      var settled = false;
      function succeed(pos) {
        if (settled) return;
        settled = true;
        geo.disabled = false;
        takeFix(pos);
      }
      function giveUp() {
        if (settled) return;
        settled = true;
        geo.disabled = false;
        if (msg) msg.textContent = "Location blocked. Type a city.";
      }
      navigator.geolocation.getCurrentPosition(succeed, function (err) {
        if (err && err.code === 1) {
          settled = true;
          geo.disabled = false;
          if (msg) msg.textContent = "Location is blocked. Type a city or zip.";
          return;
        }
        navigator.geolocation.getCurrentPosition(succeed, giveUp, {
          enableHighAccuracy: false,
          timeout: 8000,
          maximumAge: 0,
        });
      }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 });
    });
  }

  var roughBtn = document.getElementById("use-rough");
  if (roughBtn) {
    roughBtn.addEventListener("click", function () {
      var lat = Number(roughBtn.getAttribute("data-lat"));
      var lon = Number(roughBtn.getAttribute("data-lon"));
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
      var acc = Number(roughBtn.getAttribute("data-acc"));
      saveSpot({ lat: lat, lon: lon, label: "", accuracy: Number.isFinite(acc) ? acc : null });
    });
  }

  var ipBtn = document.getElementById("ip");
  if (ipBtn) {
    ipBtn.addEventListener("click", function () {
      var lat = Number(ipBtn.getAttribute("data-lat"));
      var lon = Number(ipBtn.getAttribute("data-lon"));
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
      saveSpot({ lat: lat, lon: lon, label: ipBtn.getAttribute("data-label") || "" });
    });
  }

  function suggestIp() {
    if (!ipBtn) return;
    fetch(API + "/here", { cache: "no-store" })
      .then(function (res) { return res.json(); })
      .then(function (data) {
        if (!data || data.lat == null) return;
        ipBtn.hidden = false;
        ipBtn.setAttribute("data-lat", String(data.lat));
        ipBtn.setAttribute("data-lon", String(data.lon));
        ipBtn.setAttribute("data-label", data.label || "");
        ipBtn.textContent = data.label ? "Connection says " + data.label : "Use this connection";
        var msg = document.getElementById("locate-msg");
        if (msg && data.label && finePointer() && /dot draws the map|connection says/i.test(msg.textContent)) {
          msg.textContent = "Your connection says " + data.label + ". That is often the network, not the block you’re on.";
        }
      })
      .catch(function () {});
  }

  var hits = document.getElementById("hits");
  var q = document.getElementById("q");
  var searchTimer = 0;
  var searchGen = 0;
  function choosePlace(place) {
    if (!place) return;
    saveSpot({
      lat: place.lat,
      lon: place.lon,
      label: place.label,
      countryCode: place.countryCode || "",
      region: place.region || "",
      age: place.age,
      banned: !!place.banned,
    });
  }
  function runSearch(submit) {
    if (!q || !hits) return;
    var text = q.value.trim();
    var gen = ++searchGen;
    if (text.length < 2) {
      hits.innerHTML = "";
      return;
    }
    var zip = /^\d{5}(?:-\d{4})?$/.test(text);
    if (submit || zip) hits.innerHTML = '<p class="hint">Loading</p>';
    fetch(API + "/places?q=" + encodeURIComponent(text), { cache: "no-store" })
      .then(function (res) {
        if (!res.ok) throw new Error("search failed");
        return res.json();
      })
      .then(function (data) {
        if (gen !== searchGen) return;
        if (!data || data.ok === false) throw new Error("search failed");
        var places = data.places || [];
        if (!places.length) {
          hits.innerHTML = "<p class=\"hint\">" + (zip ? "No place by that code." : "No town by that name.") + "</p>";
          return;
        }
        if ((submit || zip) && places.length === 1) {
          choosePlace(places[0]);
          return;
        }
        hits.innerHTML = places
          .map(function (p, i) {
            return '<button type="button" class="hit" data-i="' + i + '">' + esc(p.label) + "</button>";
          })
          .join("");
        hits.querySelectorAll(".hit").forEach(function (btn) {
          btn.addEventListener("click", function () {
            choosePlace(places[Number(btn.getAttribute("data-i"))]);
          });
        });
      })
      .catch(function () {
        if (gen !== searchGen) return;
        hits.innerHTML = '<p class="hint">Search failed. Try again.</p>';
      });
  }
  if (q) {
    q.addEventListener("input", function () {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () { runSearch(false); }, 280);
    });
  }
  var form = document.getElementById("search");
  if (form) {
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      clearTimeout(searchTimer);
      runSearch(true);
    });
  }

  function paintLoading() {
    var best = document.getElementById("best");
    var label = spot && spot.label ? spot.label : "This spot";
    if (best) {
      best.className = "best";
      best.innerHTML = '<p class="kicker">Loading</p><h2>' + esc(label) + "</h2>";
    }
    var signals = document.getElementById("signals");
    if (signals) signals.innerHTML = "";
    var list = document.getElementById("list");
    if (list) list.innerHTML = "";
    var eyebrow = document.getElementById("eyebrow");
    if (eyebrow) eyebrow.textContent = label;
    markers.forEach(function (m) { m.remove(); });
    markers = [];
    if (map && heatReady && map.getSource("heat")) {
      map.getSource("heat").setData({ type: "FeatureCollection", features: [] });
    }
    pendingRooms = null;
    pendingPlace = null;
  }

  function showBoard() {
    if (spot && !placeAllowed(spot)) {
      showAgeGate(spot);
      return;
    }
    if (locate) locate.hidden = true;
    if (board) board.hidden = false;
    if (respot) respot.hidden = false;
    paintLoading();
    if (!window.maplibregl) {
      var mapEl = document.getElementById("map");
      if (mapEl && !mapEl.querySelector(".map-miss")) {
        var miss = document.createElement("p");
        miss.className = "map-miss";
        miss.textContent = "Map didn’t load.";
        mapEl.appendChild(miss);
      }
    } else if (!map && spot) bootMap();
    else if (map && spot) {
      map.resize();
      map.jumpTo({ center: [spot.lon, spot.lat], zoom: 13 });
    }
    setYou();
    load();
    if (timer) clearInterval(timer);
    timer = setInterval(load, 60000);
  }

  function nightStyle() {
    return {
      version: 8,
      sources: {
        satellite: {
          type: "raster",
          tiles: [window.NL_IMAGERY],
          tileSize: 256,
          maxzoom: 18,
          attribution: window.NL_ATTRIB_IMAGERY || "",
        },
        labels: {
          type: "raster",
          tiles: [window.NL_PLACES],
          tileSize: 256,
          maxzoom: 16,
          attribution: window.NL_ATTRIB_PLACES || "",
        },
      },
      layers: [
        { id: "sat", type: "raster", source: "satellite", paint: window.NL_NIGHT || {} },
        { id: "names", type: "raster", source: "labels", paint: { "raster-opacity": 0.78 } },
      ],
    };
  }

  function liftTownCredit() {
    var attrib = document.querySelector("#map .maplibregl-ctrl-bottom-left");
    if (!attrib) return;
    var node = attrib.querySelector(".maplibregl-ctrl-attrib");
    if (node && !node.title) node.title = node.textContent.replace(/\s+/g, " ").trim();
    if (window.innerWidth > 860) {
      attrib.style.bottom = "";
      return;
    }
    var sheet = document.querySelector(".sheet");
    var h = sheet ? Math.ceil(sheet.getBoundingClientRect().height) : 120;
    attrib.style.bottom = Math.max(8, h + 8) + "px";
  }

  function bootMap() {
    if (!window.NL_IMAGERY) {
      var mapEl = document.getElementById("map");
      if (mapEl && !mapEl.querySelector(".map-miss")) {
        var miss = document.createElement("p");
        miss.className = "map-miss";
        miss.textContent = "Map didn’t load.";
        mapEl.appendChild(miss);
      }
      return;
    }
    map = new maplibregl.Map({
      container: "map",
      style: nightStyle(),
      center: [spot.lon, spot.lat],
      zoom: 13,
      fadeDuration: 0,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      attributionControl: false,
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
    map.addControl(new maplibregl.AttributionControl({ compact: true }), "bottom-left");
    map.on("movestart", function () {
      markers.forEach(function (marker) {
        var label = marker.getElement().querySelector("b");
        if (label) label.style.visibility = "hidden";
      });
    });
    map.on("moveend", function () {
      syncLook();
      settleLabels();
    });
    map.on("load", function () {
      map.addSource("heat", {
        type: "geojson",
        data: { type: "FeatureCollection", features: [] },
      });
      map.addLayer({
        id: "rooms-heat",
        type: "heatmap",
        source: "heat",
        paint: {
          "heatmap-weight": ["get", "w"],
          "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 11, 0.6, 14, 0.8, 16, 1],
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 11, 12, 13, 18, 15, 30, 17, 22],
          "heatmap-opacity": 0.95,
          "heatmap-color": [
            "interpolate",
            ["linear"],
            ["heatmap-density"],
            0, "rgba(0,0,0,0)",
            0.14, "rgba(255,255,255,0.22)",
            0.30, "rgba(255,255,255,0.8)",
            0.44, "rgba(255,225,74,0.9)",
            0.58, "rgba(255,138,30,0.94)",
            0.72, "rgba(255,78,18,0.96)",
            0.84, "rgba(227,25,55,0.98)",
            0.93, "rgba(255,48,32,1)",
            1, "rgba(255,122,74,1)",
          ],
        },
      }, "names");
      map.addLayer({
        id: "people",
        type: "circle",
        source: "heat",
        filter: ["!=", ["get", "est"], 1],
        paint: {
          "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 2.2, 15, 3.4],
          "circle-color": [
            "interpolate", ["linear"], ["get", "h"],
            0, "#ffffff",
            0.39, "#ffffff",
            0.4, "#ffe14a",
            0.6, "#ff8a1e",
            0.85, "#e31937",
            1, "#ff7a4a",
          ],
          "circle-opacity": ["interpolate", ["linear"], ["zoom"], 11, 0.62, 14, 0.84, 16, 0.94],
          "circle-stroke-width": 0,
        },
      }, "names");
      heatReady = true;
      liftTownCredit();
      if (pendingRooms) renderMap(pendingRooms, pendingPlace);
    });
    map.on("resize", liftTownCredit);
  }

  function setYou() {
    if (!map || !spot) return;
    if (you) you.remove();
    var el = document.createElement("div");
    el.className = "you";
    you = new maplibregl.Marker({ element: el }).setLngLat([spot.lon, spot.lat]).addTo(map);
  }

  async function load() {
    if (!spot) return;
    if (ac) ac.abort();
    ac = new AbortController();
    var signal = ac.signal;
    if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function" && typeof AbortSignal.any === "function") {
      signal = AbortSignal.any([ac.signal, AbortSignal.timeout(20000)]);
    }
    var qs = "lat=" + encodeURIComponent(spot.lat) + "&lon=" + encodeURIComponent(spot.lon);
    if (spot.label) qs += "&label=" + encodeURIComponent(spot.label);
    if (spot.countryCode) qs += "&cc=" + encodeURIComponent(spot.countryCode);
    if (spot.region) qs += "&region=" + encodeURIComponent(spot.region);
    try {
      var res = await fetch(API + "/snapshot?" + qs, { cache: "no-store", signal: signal });
      var data = await res.json();
      if (signal.aborted) return;
      if (!res.ok || !data || !data.ok) {
        fail("Couldn’t read the block. Try again in a minute.");
        return;
      }
      if (data.place && data.place.label && !spot.label) {
        spot.label = data.place.label;
        try { localStorage.setItem(SPOT, JSON.stringify(spot)); } catch (err) { /* private mode */ }
      }
      render(data);
    } catch (err) {
      if (ac && ac.signal.aborted) return;
      fail("Couldn’t read the block. Try again.");
    }
  }

  function fail(text) {
    var best = document.getElementById("best");
    if (!best) return;
    best.className = "best idle";
    best.innerHTML =
      '<p class="kicker">Couldn’t load</p><h2>' +
      esc(text) +
      '</h2><button type="button" class="ghost" id="retry">Try again</button>';
    var retry = document.getElementById("retry");
    if (retry) {
      retry.addEventListener("click", function () {
        paintLoading();
        load();
      });
    }
  }

  function render(snapshot) {
    var where = snapshot.place || {};
    if (!placeAllowed(where)) {
      if (spot) {
        spot.age = where.age;
        spot.banned = !!where.banned;
        if (where.countryCode) spot.countryCode = where.countryCode;
        if (where.region) spot.region = where.region;
        try { localStorage.setItem(SPOT, JSON.stringify(spot)); } catch (err) { /* private mode */ }
      }
      showAgeGate(where);
      return;
    }
    var rooms = snapshot.rooms || [];
    var eyebrow = document.getElementById("eyebrow");
    if (eyebrow && snapshot.place) eyebrow.textContent = snapshot.place.label;
    radiusMi = snapshot.place && snapshot.place.radiusMi ? snapshot.place.radiusMi : 1.6;
    renderBest(snapshot);
    renderSignals(snapshot);
    renderList(rooms);
    renderMap(rooms, snapshot.place);
  }

  function renderBest(snapshot) {
    var el = document.getElementById("best");
    if (!el) return;
    var local = snapshot.local;
    var clock = local
      ? local.weekday + " " + String(local.hour).padStart(2, "0") + ":" + String(local.minute).padStart(2, "0") + (local.tz ? " " + local.tz : "")
      : "";
    if (snapshot.notice && !(snapshot.rooms && snapshot.rooms.length)) {
      el.innerHTML = esc(snapshot.notice) + (clock ? "<div class='meta'>" + esc(clock) + "</div>" : "");
      return;
    }
    var best = snapshot.best;
    if (!best) {
      var roomsNow = snapshot.rooms || [];
      var openNow = roomsNow.filter(function (r) { return r.open; }).length;
      var later = roomsNow.filter(function (r) {
        return !r.open && /^opens /.test(r.hoursLabel || "");
      }).length;
      var unposted = roomsNow.filter(function (r) { return (r.hoursLabel || "") === "hours not posted"; }).length;
      var knownClosed = roomsNow.length - openNow - later - unposted;
      var place = (snapshot.place && snapshot.place.label) || "This spot";
      var kicker = "Closed";
      var line = "Everything’s locked.";
      if (openNow) {
        kicker = place;
        line = openNow + " open. Estimates only — no live headcount.";
      } else if (later) {
        kicker = "Later";
        line = "Nothing open yet.";
      } else if (unposted) {
        kicker = "Hours";
        line = "Hours aren’t posted.";
      } else if (!roomsNow.length) {
        kicker = "Empty";
        line = "Nothing on the map.";
      }
      var extra = [];
      if (openNow && later) extra.push(later + " open later");
      if (unposted) extra.push(unposted + " left off the map");
      if (!openNow && !later && !unposted && knownClosed > 0) extra.push("That’s a night in.");
      if (clock) extra.push(clock);
      var games = snapshot.world && snapshot.world.games;
      if (games && games.local && games.note) extra.push(games.note);
      el.className = "best idle";
      el.innerHTML =
        '<p class="kicker">' + esc(kicker) + "</p>" +
        "<h2>" + esc(line) + "</h2>" +
        (extra.length ? "<p class='meta'>" + esc(extra.join(" · ")) + "</p>" : "");
      return;
    }
    var later = (snapshot.rooms || []).filter(function (r) {
      return !r.open && /^opens /.test(r.hoursLabel || "");
    }).length;
    var counted = best.live && best.source === "counted";
    var ratio = heatRatio(best.score, best.capacity, best.source, best.live);
    var quiet = ratio < 0.4;
    el.className = "best" + (ratio >= 0.85 ? " hot" : "");
    var specLabel = counted ? "people" : "estimated";
    var specVal = counted ? best.score : (best.band || "estimated");
    el.innerHTML =
      '<p class="kicker">' + (quiet ? "Quiet" : "Go") + (counted ? "" : " · Estimated") + "</p>" +
      "<h2>" + esc(best.name) + "</h2>" +
      '<p class="spec"><b style="color:' + heatColor(best.score, true, best.capacity, best.source, best.live) + '">' + esc(String(specVal)) + "</b><span>" + specLabel + "</span></p>" +
      '<p class="meta">' +
      esc(best.miles) +
      " mi · " +
      esc(best.hoursLabel) +
      (clock ? " · " + esc(clock) : "") +
      (snapshot.world && snapshot.world.games && snapshot.world.games.local && snapshot.world.games.note
        ? " · " + esc(snapshot.world.games.note)
        : "") +
      (quiet && later ? " · " + later + " open later" : "") +
      "</p>";
  }

  function chip(text, cls) {
    return '<span class="chip' + (cls ? " " + cls : "") + '">' + esc(text) + "</span>";
  }

  function renderSignals(snapshot) {
    var el = document.getElementById("signals");
    if (!el) return;
    var world = snapshot.world || {};
    var bits = [];
    var w = world.weather || {};
    var metric = w.units === "metric" || (snapshot.place && snapshot.place.units === "metric");
    var temp = w.tempF == null ? null : metric ? Math.round((w.tempF - 32) * 5 / 9) : Math.round(w.tempF);
    var wind = w.windMph == null ? null : metric ? Math.round(w.windMph * 1.60934) : Math.round(w.windMph);
    if (temp != null) bits.push(chip(temp + (metric ? "°C" : "°F") + (w.summary ? " · " + w.summary : ""), w.rainNext3h > 0.05 ? "bad" : ""));
    if (wind != null) bits.push(chip("wind " + wind + (metric ? " km/h" : " mph"), wind >= (metric ? 35 : 22) ? "bad" : ""));
    if (world.alerts && world.alerts[0] && world.alerts[0].event) bits.push(chip(world.alerts[0].event, "bad"));
    el.innerHTML = bits.join("");
  }

  function syncDock() {
    var sheet = document.querySelector(".sheet");
    if (!sheet || !board) return;
    var h = Math.ceil(sheet.getBoundingClientRect().height);
    if (h > 0) board.style.setProperty("--dock", h + 12 + "px");
    liftTownCredit();
  }

  function syncRoomsChrome() {
    var sheet = document.querySelector(".sheet");
    var btn = document.getElementById("rooms-btn");
    var names = document.getElementById("dock-names");
    var expanded = !!(sheet && sheet.classList.contains("open"));
    var openRows = lastRooms.filter(function (r) { return r.open; });
    if (btn) {
      btn.setAttribute("aria-expanded", expanded ? "true" : "false");
      btn.textContent = expanded ? "Map" : "Rooms · " + openRows.length + " open";
    }
    if (names) names.textContent = openRows.slice(0, 3).map(function (r) { return r.short; }).join(" · ");
  }

  function openRooms(force) {
    var sheet = document.querySelector(".sheet");
    if (!sheet) return;
    var open = typeof force === "boolean" ? force : !sheet.classList.contains("open");
    sheet.classList.toggle("open", open);
    if (board) board.classList.toggle("rooms-open", open);
    syncRoomsChrome();
    syncDock();
    liftTownCredit();
    if (map) requestAnimationFrame(function () { map.resize(); settleLabels(); });
  }

  var roomsBtn = document.getElementById("rooms-btn");
  if (roomsBtn) roomsBtn.addEventListener("click", function () { openRooms(); });
  window.addEventListener("resize", function () {
    syncDock();
    liftTownCredit();
    if (map) map.resize();
  });

  function fullness(score, capacity) {
    var cap = Number(capacity);
    if (!Number.isFinite(cap) || cap <= 0) cap = 40;
    var s = Number(score) || 0;
    if (s <= 0) return 0;
    return s / cap;
  }

  function isCounted(source, live) {
    return live === true && source === "counted";
  }

  function heatRatio(score, capacity, source, live) {
    var s = Number(score) || 0;
    if (s <= 0) return 0;
    if (isCounted(source, live)) return fullness(s, capacity);
    return Math.max(0, Math.min(1, s / 100));
  }

  function heatColor(score, open, capacity, source, live) {
    if (!open) return "#3a3a3a";
    var s = Number(score) || 0;
    if (s <= 0) return "#3a3a3a";
    var ratio = heatRatio(s, capacity, source, live);
    if (ratio >= 1) return "#ff7a4a";
    if (ratio >= 0.85) return "#e31937";
    if (ratio >= 0.6) return "#ff8a1e";
    if (ratio >= 0.4) return "#ffe14a";
    return "#ffffff";
  }

  function sortOpenRows(rows) {
    return rows.slice().sort(function (a, b) {
      var ac = isCounted(a.source, a.live);
      var bc = isCounted(b.source, b.live);
      if (ac !== bc) return ac ? -1 : 1;
      return (Number(b.score) || 0) - (Number(a.score) || 0);
    });
  }

  function renderList(rooms) {
    lastRooms = rooms || [];
    var el = document.getElementById("list");
    if (!el) return;
    var groups = [
      { title: "Open", rows: sortOpenRows(lastRooms.filter(function (r) { return r.open; })) },
      { title: "Opens later", rows: lastRooms.filter(function (r) { return !r.open && /^opens /.test(r.hoursLabel || ""); }) },
      { title: "Hours not posted", rows: lastRooms.filter(function (r) { return (r.hoursLabel || "") === "hours not posted"; }) },
      {
        title: "Closed",
        rows: lastRooms.filter(function (r) {
          return !r.open && !/^opens /.test(r.hoursLabel || "") && (r.hoursLabel || "") !== "hours not posted";
        }),
      },
    ];
    el.innerHTML = groups
      .filter(function (group) { return group.rows.length; })
      .map(function (group) {
        return (
          '<p class="kicker group">' +
          esc(group.title) +
          "</p>" +
          group.rows
            .map(function (r) {
              var counted = r.open && isCounted(r.source, r.live);
              var estimated = r.open && !counted && r.source === "estimated" && r.score > 0;
              var color = (counted || estimated) ? heatColor(r.score, true, r.capacity, r.source, r.live) : "#3a3a3a";
              var meter = counted ? r.score : estimated ? "est." : "—";
              return (
                '<button type="button" class="room" data-id="' +
                esc(r.id) +
                '">' +
                '<span class="meter"><b style="color:' +
                color +
                '">' +
                meter +
                "</b></span>" +
                "<span>" +
                "<h3>" +
                esc(r.short) +
                "</h3>" +
                '<p class="meta">' +
                esc(r.miles) +
                " mi · " +
                esc(r.hoursLabel) +
                "</p>" +
                (r.why && r.why.length ? '<p class="why">' + esc(r.why.join(" · ")) + "</p>" : "") +
                "</span></button>"
              );
            })
            .join("")
        );
      })
      .join("");
    syncRoomsChrome();

    el.querySelectorAll(".room").forEach(function (node) {
      node.addEventListener("click", function () {
        var id = node.getAttribute("data-id");
        var room = rooms.find(function (x) { return x.id === id; });
        if (room && map) map.flyTo({ center: [room.lon, room.lat], zoom: 15.4, duration: 700 });
      });
    });
  }

  function renderMap(rooms, place) {
    pendingRooms = rooms;
    pendingPlace = place || null;
    if (!map) return;
    setYou();
    var features = crowdFeatures(rooms);
    if (heatReady && map.getSource("heat")) {
      map.getSource("heat").setData({ type: "FeatureCollection", features: features });
    }
    var sig = rooms
      .map(function (r) {
        return [r.id, r.open, r.hoursLabel, r.lat, r.lon, r.live, r.source, r.score].join(":");
      })
      .join("|");
    if (sig !== markerSig || !markers.length) {
      markerSig = sig;
      markers.forEach(function (m) { m.remove(); });
      markers = [];
      rooms.forEach(function (r) {
        var counted = r.open && isCounted(r.source, r.live);
        var estimated = r.open && !counted && r.source === "estimated";
        var estimatedHot = estimated && r.score > 0;
        var later = !r.open && /^opens /.test(r.hoursLabel || "");
        if (!r.open && !later) return;
        var el = document.createElement("div");
        el.className = later ? "pin pin-later" : (counted || estimatedHot) ? "pin" : "pin pin-unread";
        el.style.zIndex = String(Math.round(Math.max(1, 2000 - r.miles * 100)));
        el.setAttribute("role", "button");
        el.tabIndex = 0;
        el.setAttribute("aria-label", r.name);
        var dot = document.createElement("i");
        if (counted || estimatedHot) {
          var tone = heatColor(r.score, true, r.capacity, r.source, r.live);
          dot.style.background = tone;
          dot.style.boxShadow = "0 0 0 3px " + tone + "55";
        }
        var label = document.createElement("b");
        label.textContent = r.short;
        el.appendChild(dot);
        el.appendChild(label);
        var popupLine = counted
          ? esc(String(r.score)) + " people"
          : estimated && r.score > 0
            ? "Estimated · " + esc(r.band || "quiet")
            : estimated
              ? "open · no estimate"
              : r.open
                ? "open"
                : "later";
        var marker = new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([r.lon, r.lat]).setPopup(
          new maplibregl.Popup({ offset: 12 }).setHTML(
            "<strong>" + esc(r.name) + "</strong><br/>" + popupLine + "<br/>" + esc(r.miles) + " mi · " + esc(r.hoursLabel),
          ),
        );
        el.addEventListener("keydown", function (ev) {
          if (ev.key !== "Enter" && ev.key !== " ") return;
          ev.preventDefault();
          marker.togglePopup();
        });
        marker.addTo(map);
        markers.push(marker);
      });
    }
    var key = place ? place.lat + "," + place.lon : "";
    if (place && heatReady && fitted !== key && rooms.length) {
      fitted = key;
      var bounds = new maplibregl.LngLatBounds([place.lon, place.lat], [place.lon, place.lat]);
      rooms.forEach(function (r) { bounds.extend([r.lon, r.lat]); });
      var phone = window.innerWidth <= 860;
      var sheet = document.querySelector(".sheet");
      var dock = sheet ? Math.ceil(sheet.getBoundingClientRect().height) : 180;
      map.fitBounds(bounds, {
        padding: phone
          ? { top: 78, bottom: Math.max(150, dock + 28), left: 28, right: 28 }
          : { top: 80, bottom: 48, left: 56, right: 460 },
        maxZoom: 15,
        duration: 600,
      });
    }
    syncLook();
    requestAnimationFrame(function () {
      syncDock();
      settleLabels();
    });
  }

  function settleLabels() {
    if (!map) return;
    var box = map.getContainer().getBoundingClientRect();
    var sheet = document.querySelector(".sheet");
    var sheetBox = sheet ? sheet.getBoundingClientRect() : null;
    var pins = markers.map(function (marker) { return marker.getElement(); });
    pins.sort(function (a, b) {
      return (parseInt(b.style.zIndex, 10) || 0) - (parseInt(a.style.zIndex, 10) || 0);
    });
    var placed = [];
    pins.forEach(function (pin) {
      var label = pin.querySelector("b");
      if (!label) return;
      var rect = label.getBoundingClientRect();
      var onMap = rect.width > 1 && rect.bottom > box.top + 8 && rect.top < box.bottom - 8 && rect.right > box.left + 8 && rect.left < box.right - 8;
      var underSheet = false;
      if (sheetBox && sheetBox.width > 1) {
        var cx = rect.left + rect.width / 2;
        var cy = rect.top + rect.height / 2;
        underSheet = cx > sheetBox.left && cx < sheetBox.right && cy > sheetBox.top && cy < sheetBox.bottom;
      }
      var crowded = placed.some(function (other) {
        return rect.left < other.right + 6 && rect.right > other.left - 6 && rect.top < other.bottom + 4 && rect.bottom > other.top - 4;
      });
      if (!onMap || underSheet || crowded) {
        label.style.visibility = "hidden";
        return;
      }
      label.style.visibility = "visible";
      placed.push(rect);
    });
  }

  function syncLook() {
    var btn = document.getElementById("look");
    if (!btn || !map || !spot) return;
    var center = map.getCenter();
    var away = milesBetween(center.lat, center.lng, spot.lat, spot.lon);
    var radius = radiusMi || 1.6;
    btn.hidden = away < Math.max(2, radius);
  }

  var lookBtn = document.getElementById("look");
  if (lookBtn) {
    lookBtn.addEventListener("click", function () {
      if (!map) return;
      var center = map.getCenter();
      saveSpot({ lat: center.lat, lon: center.lng, label: "" });
    });
  }

  function hashId(id) {
    var h = 2166136261;
    var s = String(id);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function unit(n) {
    var x = Math.sin(n) * 10000;
    return x - Math.floor(x);
  }

  function crowdFeatures(rooms) {
    var features = [];
    rooms.forEach(function (room) {
      if (!room.open || !(room.score > 0)) return;
      if (room.band === "closed") return;
      var counted = isCounted(room.source, room.live);
      var ratio = heatRatio(room.score, room.capacity, room.source, room.live);
      var count = counted
        ? Math.max(1, Math.min(36, Math.round(room.score)))
        : Math.max(1, Math.min(24, Math.round(ratio * 18)));
      var seed = hashId(room.id);
      var spread = 0.00016 + Math.min(count, 24) / 24 * 0.00014;
      var cos = Math.cos((room.lat * Math.PI) / 180) || 1;
      var h = Math.max(0, Math.min(1, ratio));
      var w = 0.25 + Math.min(1.4, ratio) * 0.55;
      for (var i = 0; i < count; i++) {
        var ang = unit(seed + i * 17.13) * Math.PI * 2;
        var rad = Math.sqrt(unit(seed * 0.37 + i * 91.7)) * spread;
        features.push({
          type: "Feature",
          geometry: {
            type: "Point",
            coordinates: [room.lon + (Math.cos(ang) * rad) / cos, room.lat + Math.sin(ang) * rad],
          },
          properties: { w: w, h: h, est: counted ? 0 : 1 },
        });
      }
    });
    return features;
  }

  function querySpot() {
    var params;
    try { params = new URLSearchParams(window.location.search); }
    catch (err) { return null; }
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

  (function boot() {
    if (gate) gate.hidden = true;
    if (app) app.hidden = false;
    var fromEarth = querySpot();
    if (fromEarth) {
      try { history.replaceState(null, "", location.pathname); } catch (err) { /* keep the query */ }
      try { localStorage.setItem(SPOT, JSON.stringify(fromEarth)); } catch (err) { /* private mode */ }
      spot = fromEarth;
      if (!placeAllowed(fromEarth)) {
        showAgeGate(fromEarth);
        return;
      }
      showBoard();
      return;
    }
    var saved = readSpot();
    if (saved && finePointer() && !saved.confirmed && !(saved.accuracy > 0 && saved.accuracy <= 1500)) {
      enterLocate();
      offerSaved(saved);
      return;
    }
    if (!saved) {
      enterLocate();
      return;
    }
    spot = saved;
    if (!placeAllowed(saved)) {
      showAgeGate(saved);
      return;
    }
    showBoard();
  })();

  document.addEventListener("visibilitychange", function () {
    if (document.hidden) {
      if (timer) clearInterval(timer);
      timer = 0;
      return;
    }
    if (spot && board && !board.hidden) {
      load();
      if (timer) clearInterval(timer);
      timer = setInterval(load, 60000);
    }
  });
})();
