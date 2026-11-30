/* =====================================================================
   Celestial Big Three — application UI layer (hardened build).
   Depends on astro-core.js (constants, astronomy engine, city/timezone
   helpers, celebrity + synastry models), which must be loaded first.
   This file owns everything that touches the DOM: form validation,
   rendering, tabs, modals, share studio, hash routing.
   ===================================================================== */
(function () {
  "use strict";

  /* Constants, astronomy engine, timezone/city helpers and geocoding
     live in astro-core.js, loaded before this file. */
  function populateCityList() {
    const list = document.getElementById("cityList");
    if (!list) return;
    const frag = document.createDocumentFragment();
    for (const city of CITIES) {
      const opt = document.createElement("option");
      opt.value = city.n + ", " + city.c;
      frag.appendChild(opt);
    }
    list.appendChild(frag);
  }
  function populateTimezoneSelect() {
    const sel = document.getElementById("timezone");
    if (!sel) return;
    const frag = document.createDocumentFragment();
    const auto = document.createElement("option");
    auto.value = "__auto__";
    auto.textContent = "Auto-detect from birth city";
    frag.appendChild(auto);
    const groups = {};
    for (const tz of TIMEZONES) {
      const region = tz.split("/")[0] || "Other";
      (groups[region] || (groups[region] = [])).push(tz);
    }
    const order = ["Asia","Europe","Africa","America","Australia","Pacific","UTC"];
    for (const region of order) {
      if (!groups[region]) continue;
      const og = document.createElement("optgroup");
      og.label = region === "UTC" ? "Universal" : region;
      for (const tz of groups[region]) {
        const o = document.createElement("option");
        o.value = tz; o.textContent = tz.replace(/_/g, " ");
        og.appendChild(o);
      }
      frag.appendChild(og);
    }
    for (const region of Object.keys(groups)) {
      if (order.includes(region)) continue;
      const og = document.createElement("optgroup");
      og.label = region;
      for (const tz of groups[region]) {
        const o = document.createElement("option");
        o.value = tz; o.textContent = tz.replace(/_/g, " ");
        og.appendChild(o);
      }
      frag.appendChild(og);
    }
    sel.appendChild(frag);
  }

  /* ===================================================================
     4. VALIDATION
     =================================================================== */

  const MESSAGES = {
    birthDate: "Please enter a valid birth date.",
    futureDate: "Birth date cannot be in the future.",
    birthTime: "Please enter your birth time.",
    birthPlace: "Please enter your birthplace."
  };
  function setFieldError(fieldName, message) {
    const field = document.querySelector('[data-field="' + fieldName + '"]');
    if (!field) return;
    const input = field.querySelector("input, select");
    const errorEl = field.querySelector(".error");
    if (message) {
      field.classList.add("has-error");
      if (input) input.setAttribute("aria-invalid", "true");
      if (errorEl) { errorEl.textContent = message; errorEl.classList.add("is-visible"); }
    } else {
      field.classList.remove("has-error");
      if (input) input.removeAttribute("aria-invalid");
      if (errorEl) { errorEl.textContent = ""; errorEl.classList.remove("is-visible"); }
    }
  }
  function clearAllErrors() {
    ["name","birthDate","birthTime","birthPlace","timezone"].forEach((f) => setFieldError(f, ""));
  }
  function validateBirthDate(showErrors) {
    const input = document.getElementById("birthDate");
    const value = input.value;
    if (!value) { if (showErrors) setFieldError("birthDate", MESSAGES.birthDate); return false; }
    const parts = value.split("-").map(Number);
    const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    if (isNaN(d.getTime()) || d.getUTCFullYear() !== parts[0]) {
      if (showErrors) setFieldError("birthDate", MESSAGES.birthDate);
      return false;
    }
    const today = new Date();
    const todayUTC = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
    if (d.getTime() > todayUTC) { if (showErrors) setFieldError("birthDate", MESSAGES.futureDate); return false; }
    if (parts[0] < 1600 || parts[0] > today.getFullYear()) {
      if (showErrors) setFieldError("birthDate", "Supported range: 1600 to " + today.getFullYear() + ".");
      return false;
    }
    if (showErrors) setFieldError("birthDate", "");
    return true;
  }
  function validateForm() { return validateBirthDate(true); }

  /* ===================================================================
     5. URL STATE
     =================================================================== */

  function encodeState(input) {
    const p = new URLSearchParams();
    p.set("d", input.date);
    if (input.unknownTime) p.set("u", "1");
    else if (input.time) p.set("t", input.time);
    if (input.place) p.set("c", input.place);
    if (input.timezone && input.timezone !== "__auto__") p.set("tz", input.timezone);
    if (input.manualLat !== null && input.manualLat !== undefined) p.set("lat", input.manualLat);
    if (input.manualLon !== null && input.manualLon !== undefined) p.set("lon", input.manualLon);
    if (input.name) p.set("n", input.name);
    if (input.houseSystem) p.set("h", input.houseSystem);
    return p.toString();
  }
  function decodeState() {
    if (!window.location.search) return null;
    const p = new URLSearchParams(window.location.search);
    if (!p.has("d")) return null;
    return {
      date: p.get("d") || "",
      time: p.get("t") || "",
      unknownTime: p.get("u") === "1",
      place: p.get("c") || "",
      timezone: p.get("tz") || "__auto__",
      manualLat: p.has("lat") ? parseFloat(p.get("lat")) : null,
      manualLon: p.has("lon") ? parseFloat(p.get("lon")) : null,
      name: p.get("n") || "",
      houseSystem: p.get("h") || "whole"
    };
  }
  function updateURL(input) {
    const qs = encodeState(input);
    const url = window.location.pathname + (qs ? "?" + qs : "") + window.location.hash;
    try { window.history.replaceState(null, "", url); } catch (e) {}
  }

  /* ===================================================================
     6. UI RENDERING
     =================================================================== */

  const state = {
    result: null, input: null, activeSignIndex: null,
    forcedDSTOffset: null, synastry: null, resolvedCity: null,
    challengerInput: null, _wheelImg: null, _videoBlob: null, _videoUrl: null,
    _geoToken: 0, _synGeoToken: 0,
    bodyVisibility: { chiron: false, lilith: false, vertex: false, pof: false }
  };
  const $ = (sel) => document.querySelector(sel);

  function safeRender(fn, label) {
    try { fn(); }
    catch (e) {
      console.error("Render failed:", label, e);
    }
  }

  function announce(message) {
    const el = $("#srAnnounce");
    if (!el) return;
    el.textContent = "";
    setTimeout(() => { el.textContent = message; }, 60);
  }
  function showToast(message, type) {
    const stack = $("#toastStack");
    if (!stack) return;
    const toast = document.createElement("div");
    toast.className = "toast toast--" + (type || "info");
    toast.setAttribute("role", "status");
    const icon = document.createElement("span");
    icon.className = "toast-icon";
    icon.setAttribute("aria-hidden", "true");
    icon.textContent = type === "success" ? "✓" : type === "error" ? "!" : "✦";
    const text = document.createElement("span");
    text.textContent = message;
    toast.appendChild(icon); toast.appendChild(text);
    stack.appendChild(toast);
    setTimeout(() => {
      toast.classList.add("is-out");
      setTimeout(() => toast.remove(), 320);
    }, 3000);
  }
  function formatDegree(deg) {
    if (deg === null || deg === undefined || isNaN(deg)) return "";
    const d = Math.floor(deg);
    const m = Math.floor((deg - d) * 60);
    return d + "° " + String(m).padStart(2, "0") + "'";
  }
  function formatOrb(deg) {
    if (isNaN(deg)) return "";
    const d = Math.floor(deg);
    const m = Math.round((deg - d) * 60);
    return d + "° " + String(m).padStart(2, "0") + "'";
  }
  function buildResultCard(slot, sign, degree, tagline, description, index, opts) {
    const card = document.createElement("article");
    card.className = "glass result-card";
    card.style.setProperty("--card-accent", sign.color);
    card.dataset.slot = slot;
    const label = document.createElement("p");
    label.className = "result-label";
    label.textContent = slot === "rising" ? "RISING" : slot.toUpperCase();
    const symbol = document.createElement("div");
    symbol.className = "result-symbol";
    symbol.setAttribute("aria-hidden", "true");
    symbol.textContent = slot === "sun" ? "☉" : slot === "moon" ? "☽" : "ASC";
    const signName = document.createElement("h3");
    signName.className = "result-sign";
    signName.textContent = sign.name;
    const degreeEl = document.createElement("p");
    degreeEl.className = "result-degree";
    degreeEl.textContent = formatDegree(degree);
    const tag = document.createElement("p");
    tag.className = "result-tagline";
    tag.textContent = tagline;
    const badges = document.createElement("div");
    badges.className = "badge-row";
    const eb = document.createElement("span");
    eb.className = "badge badge--element badge--" + sign.element.toLowerCase();
    eb.textContent = sign.element;
    const mb = document.createElement("span");
    mb.className = "badge badge--" + sign.modality.toLowerCase();
    mb.textContent = sign.modality;
    badges.appendChild(eb); badges.appendChild(mb);
    if (opts && opts.approx) {
      const ab = document.createElement("span");
      ab.className = "badge badge--approx";
      ab.textContent = "approx.";
      badges.appendChild(ab);
    }
    const keywords = document.createElement("div");
    keywords.className = "keyword-row";
    for (const kw of sign.keywords) {
      const chip = document.createElement("span");
      chip.className = "keyword";
      chip.textContent = kw;
      keywords.appendChild(chip);
    }
    const desc = document.createElement("p");
    desc.className = "result-desc";
    desc.textContent = description;
    const learnBtn = document.createElement("button");
    learnBtn.type = "button";
    learnBtn.className = "link-btn";
    learnBtn.innerHTML = '<span>Learn more about ' + sign.name + '</span><span aria-hidden="true">→</span>';
    learnBtn.addEventListener("click", () => openSignModal(sign.name));
    card.appendChild(label); card.appendChild(symbol); card.appendChild(signName);
    card.appendChild(degreeEl); card.appendChild(tag); card.appendChild(badges);
    card.appendChild(keywords); card.appendChild(desc); card.appendChild(learnBtn);
    setTimeout(() => card.classList.add("is-in"), 120 + index * 150);
    return card;
  }
  function hasTime(input) {
    return !!(input && input.time && input.time.trim() && !input.unknownTime);
  }
  function hasPlace(input) {
    if (!input) return false;
    if (input.manualLat !== null && input.manualLat !== undefined &&
        input.manualLon !== null && input.manualLon !== undefined) return true;
    return !!(input.place && input.place.trim());
  }

  function renderResults() {
    const grid = $("#resultGrid");
    const greeting = $("#resultsGreeting");
    const section = $("#results");
    const upsell = $("#upsellCta");
    if (!grid || !state.result) return;
    const { sun, moon, rising, degrees } = state.result;
    const name = state.input.name ? state.input.name.trim() : "";
    const timeKnown = hasTime(state.input);
    const placeKnown = hasPlace(state.input);
    grid.innerHTML = "";
    greeting.textContent = name ? "Welcome, " + name + " ✦" : "Here is your cosmic blueprint ✦";
    grid.appendChild(buildResultCard("sun", sun, degrees.sun, "Your core identity", sun.sun, 0));
    grid.appendChild(buildResultCard("moon", moon, degrees.moon, "Your emotional world", moon.moon, 1, { approx: !timeKnown }));
    if (rising) {
      grid.appendChild(buildResultCard("rising", rising, degrees.rising, "Your outer expression", rising.rising, 2));
    }
    if (upsell) {
      if (!timeKnown || !placeKnown) {
        upsell.hidden = false;
        const title = upsell.querySelector("#upsellTitle");
        const text = upsell.querySelector("#upsellText");
        if (!timeKnown && !placeKnown) {
          title.textContent = "Unlock your Rising sign";
          text.textContent = "Add your exact birth time and birthplace to reveal your Ascendant, house cusps, full chart wheel and chart patterns.";
        } else if (!timeKnown) {
          title.textContent = "Add your birth time";
          text.textContent = "Your Rising sign and house cusps depend on the exact minute of birth. Add a time to complete your chart.";
        } else {
          title.textContent = "Add your birthplace";
          text.textContent = "The Ascendant depends heavily on latitude and longitude. Add your city to reveal your Rising sign.";
        }
      } else {
        upsell.hidden = true;
      }
    }
    const chironNote = $("#chironNote");
    if (chironNote) {
      const y = state.result.year || 2000;
      chironNote.hidden = !(y < 1900 || y > 2100);
    }
    section.hidden = false;
    $("#actions").hidden = false;
    $("#synastry").hidden = false;
    $("#celebrities").hidden = false;
    announce("Your Sun, Moon and Rising signs have been calculated.");
    const rarityBlock = $("#rarityBlock");
    const resultGrid = $("#resultGrid");
    if (rarityBlock && resultGrid && rarityBlock.nextElementSibling !== resultGrid) {
      resultGrid.parentNode.insertBefore(rarityBlock, resultGrid);
    }
    safeRender(() => renderTagline(sun, moon, rising), "tagline");
    safeRender(() => renderRarity(state.result), "rarity");
    safeRender(renderCelebrityMatcher, "celebrity-matcher");
    setTimeout(() => section.scrollIntoView({ behavior: "smooth", block: "start" }), 180);
  }

  function renderChartWheel() {
    const wrap = $("#chartSvgWrap");
    if (!wrap || !state.result) return;
    const { planets, cusps } = state.result;
    if (!planets || planets.length === 0) { wrap.innerHTML = ""; return; }
    const ascLon = state.result.raw.rising;
    if (ascLon === null) { wrap.innerHTML = ""; return; }
    const size = 640;
    const cx = size / 2, cy = size / 2;
    const rOuter = 300, rSignInner = 268, rPlanet = 232, rCusp = 200, rAspect = 168;
    function toScreenAngle(lon) { return toRad(180 + (lon - ascLon)); }
    function pt(r, angleRad) { return { x: cx + r * Math.cos(angleRad), y: cy - r * Math.sin(angleRad) }; }
    const parts = [];
    parts.push('<svg class="chart-svg" viewBox="0 0 ' + size + ' ' + size + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Natal chart wheel">');
    parts.push('<circle class="ring-outer" cx="' + cx + '" cy="' + cy + '" r="' + rOuter + '"/>');
    parts.push('<circle class="ring-mid" cx="' + cx + '" cy="' + cy + '" r="' + rSignInner + '"/>');
    parts.push('<circle class="ring-inner" cx="' + cx + '" cy="' + cy + '" r="' + rCusp + '"/>');
    parts.push('<circle class="ring-inner" cx="' + cx + '" cy="' + cy + '" r="' + rAspect + '"/>');
    for (let i = 0; i < 12; i++) {
      const lon = i * 30;
      const angle = toScreenAngle(lon);
      const p1 = pt(rSignInner, angle), p2 = pt(rOuter, angle);
      parts.push('<line class="sign-line" x1="' + p1.x.toFixed(1) + '" y1="' + p1.y.toFixed(1) +
                 '" x2="' + p2.x.toFixed(1) + '" y2="' + p2.y.toFixed(1) + '"/>');
      const midAngle = toScreenAngle(lon + 15);
      const gp = pt((rSignInner + rOuter) / 2, midAngle);
      const sign = SIGNS[i];
      const isUserSign = state.result.sun.name === sign.name ||
                        state.result.moon.name === sign.name ||
                        (state.result.rising && state.result.rising.name === sign.name);
      parts.push('<text class="sign-glyph' + (isUserSign ? " user" : "") + '" x="' + gp.x.toFixed(1) +
                 '" y="' + gp.y.toFixed(1) + '">' + sign.symbol + '</text>');
    }
    if (cusps) {
      for (let i = 0; i < 12; i++) {
        const cuspLon = cusps[i];
        const angle = toScreenAngle(cuspLon);
        const isMajor = i === 0 || i === 3 || i === 6 || i === 9;
        const p1 = pt(rAspect, angle), p2 = pt(rSignInner, angle);
        parts.push('<line class="cusp-line' + (isMajor ? " major" : "") +
                   '" x1="' + p1.x.toFixed(1) + '" y1="' + p1.y.toFixed(1) +
                   '" x2="' + p2.x.toFixed(1) + '" y2="' + p2.y.toFixed(1) + '"/>');
        const nextLon = cusps[(i + 1) % 12];
        const midAngle = toScreenAngle(cuspLon + norm360(nextLon - cuspLon) / 2);
        const np = pt((rCusp + rAspect) / 2, midAngle);
        parts.push('<text class="cusp-num" x="' + np.x.toFixed(1) + '" y="' + np.y.toFixed(1) + '">' + (i + 1) + '</text>');
      }
    }
    const ascAngle = toScreenAngle(ascLon);
    const ascLabelPt = pt(rOuter - 22, ascAngle);
    parts.push('<text class="axis-label" x="' + ascLabelPt.x.toFixed(1) + '" y="' + ascLabelPt.y.toFixed(1) + '">ASC</text>');
    if (state.result.raw.mc !== null && state.result.raw.mc !== undefined) {
      const mcAngle = toScreenAngle(state.result.raw.mc);
      const mcLabelPt = pt(rOuter - 22, mcAngle);
      parts.push('<text class="axis-label" x="' + mcLabelPt.x.toFixed(1) + '" y="' + mcLabelPt.y.toFixed(1) + '">MC</text>');
    }
    if (state.result.aspects) {
      const lonByKey = {};
      for (const p of planets) lonByKey[p.key] = p.lon;
      const nameToKey = {};
      for (const p of planets) nameToKey[p.name] = p.key;
      for (const asp of state.result.aspects) {
        const keyA = nameToKey[asp.a];
        const keyB = nameToKey[asp.b];
        if (keyA === undefined || keyB === undefined) continue;
        const p1 = pt(rAspect, toScreenAngle(lonByKey[keyA]));
        const p2 = pt(rAspect, toScreenAngle(lonByKey[keyB]));
        const opacity = Math.max(0.15, 0.9 - asp.orb / 8);
        parts.push('<line class="aspect-line" stroke="' + asp.color + '" stroke-opacity="' + opacity.toFixed(2) +
                   '" x1="' + p1.x.toFixed(1) + '" y1="' + p1.y.toFixed(1) +
                   '" x2="' + p2.x.toFixed(1) + '" y2="' + p2.y.toFixed(1) + '"/>');
      }
    }
    const visiblePlanets = planets.filter((p) => {
      if (p.key === "asc" || p.key === "mc") return false;
      if (!p.optional) return true;
      return state.bodyVisibility[p.key];
    });
    const sortedPlanets = visiblePlanets.slice().sort((a, b) => a.lon - b.lon);
    const positions = [];
    const minSep = 14;
    for (const p of sortedPlanets) {
      let lon = p.lon;
      let tries = 0;
      while (tries < 20) {
        const clash = positions.find((pos) => {
          const d = Math.abs(pos - lon);
          return Math.min(d, 360 - d) < minSep;
        });
        if (clash === undefined) break;
        lon = norm360(lon + 6);
        tries++;
      }
      positions.push(lon);
      const gp = pt(rPlanet, toScreenAngle(lon));
      const realPt = pt(rPlanet - 22, toScreenAngle(p.lon));
      parts.push('<line class="sign-line" x1="' + realPt.x.toFixed(1) + '" y1="' + realPt.y.toFixed(1) +
                 '" x2="' + gp.x.toFixed(1) + '" y2="' + gp.y.toFixed(1) + '"/>');
      const tickInner = pt(rPlanet - 4, toScreenAngle(p.lon));
      const tickOuter = pt(rPlanet + 4, toScreenAngle(p.lon));
      parts.push('<line stroke="' + p.color + '" stroke-width="1" x1="' + tickInner.x.toFixed(1) +
                 '" y1="' + tickInner.y.toFixed(1) + '" x2="' + tickOuter.x.toFixed(1) +
                 '" y2="' + tickOuter.y.toFixed(1) + '"/>');
      parts.push('<text class="planet-glyph" fill="' + p.color + '" x="' + gp.x.toFixed(1) +
                 '" y="' + gp.y.toFixed(1) + '">' + p.glyph + '</text>');
      parts.push('<text class="planet-label" x="' + gp.x.toFixed(1) + '" y="' + (gp.y + 14).toFixed(1) + '">' + Math.floor(p.degree) + '°</text>');
      if (p.retrograde) {
        parts.push('<text class="retro-label" x="' + (gp.x + 11).toFixed(1) + '" y="' + (gp.y - 9).toFixed(1) + '">℞</text>');
      }
    }
    parts.push('</svg>');
    wrap.innerHTML = parts.join("");
    const svgEl = wrap.querySelector(".chart-svg");
    if (svgEl) {
      svgEl.classList.add("is-revealing");
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          svgEl.classList.add("is-revealed");
          setTimeout(() => svgEl.classList.remove("is-revealing"), 50);
        });
      });
    }
  }

  function renderPlanetsTable() {
    const tbody = document.querySelector("#planetsTable tbody");
    if (!tbody || !state.result) return;
    tbody.innerHTML = "";
    for (const p of state.result.planets) {
      if (p.key === "asc" || p.key === "mc" || p.key === "vertex") continue;
      if (p.optional && !state.bodyVisibility[p.key]) continue;
      const motion = p.retrograde
        ? '<span class="tag tag--retro">℞ Retrograde</span>'
        : '<span class="tag">Direct</span>';
      const tr = document.createElement("tr");
      tr.innerHTML =
        '<td class="glyph" style="color:' + p.color + '">' + p.glyph + '</td>' +
        '<td>' + p.name + (p.isPoint ? ' <span class="tag">Point</span>' : '') + '</td>' +
        '<td><span style="color:' + p.sign.color + '">' + p.sign.symbol + '</span> ' + p.sign.name + '</td>' +
        '<td class="deg">' + formatDegree(p.degree) + '</td>' +
        '<td>' + (p.house ? 'House ' + p.house : '—') + '</td>' +
        '<td>' + motion + '</td>';
      tbody.appendChild(tr);
    }
    const asc = state.result.planets.find((p) => p.key === "asc");
    const mc  = state.result.planets.find((p) => p.key === "mc");
    const vx  = state.result.planets.find((p) => p.key === "vertex");
    if (asc) {
      const tr = document.createElement("tr");
      tr.innerHTML =
        '<td class="glyph" style="color:' + asc.color + '">ASC</td>' +
        '<td>Ascendant <span class="tag">Angle</span></td>' +
        '<td><span style="color:' + asc.sign.color + '">' + asc.sign.symbol + '</span> ' + asc.sign.name + '</td>' +
        '<td class="deg">' + formatDegree(asc.degree) + '</td>' +
        '<td>House 1</td><td><span class="tag">—</span></td>';
      tbody.appendChild(tr);
    }
    if (mc) {
      const tr = document.createElement("tr");
      tr.innerHTML =
        '<td class="glyph" style="color:' + mc.color + '">MC</td>' +
        '<td>Midheaven <span class="tag">Angle</span></td>' +
        '<td><span style="color:' + mc.sign.color + '">' + mc.sign.symbol + '</span> ' + mc.sign.name + '</td>' +
        '<td class="deg">' + formatDegree(mc.degree) + '</td>' +
        '<td>House 10</td><td><span class="tag">—</span></td>';
      tbody.appendChild(tr);
    }
    if (vx && state.bodyVisibility.vertex) {
      const tr = document.createElement("tr");
      tr.innerHTML =
        '<td class="glyph" style="color:' + vx.color + '">Vx</td>' +
        '<td>Vertex <span class="tag">Point</span></td>' +
        '<td><span style="color:' + vx.sign.color + '">' + vx.sign.symbol + '</span> ' + vx.sign.name + '</td>' +
        '<td class="deg">' + formatDegree(vx.degree) + '</td>' +
        '<td>' + (vx.house ? 'House ' + vx.house : '—') + '</td><td><span class="tag">—</span></td>';
      tbody.appendChild(tr);
    }
  }

  function renderHousesTable() {
    const tbody = document.querySelector("#housesTable tbody");
    if (!tbody || !state.result) return;
    tbody.innerHTML = "";
    if (!state.result.cusps) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center;color:var(--text-muted);padding:2rem">Birth time and birthplace required to calculate houses.</td></tr>';
      return;
    }
    for (let i = 0; i < 12; i++) {
      const cuspLon = state.result.cusps[i];
      const sign = SIGNS[Math.floor(cuspLon / 30)];
      const degree = cuspLon % 30;
      const tr = document.createElement("tr");
      tr.innerHTML =
        '<td><strong>House ' + (i + 1) + '</strong></td>' +
        '<td class="deg">' + formatDegree(cuspLon) + '</td>' +
        '<td><span style="color:' + sign.color + '">' + sign.symbol + '</span> ' + sign.name + '</td>' +
        '<td class="deg">' + formatDegree(degree) + '</td>' +
        '<td>' + sign.ruler + '</td>';
      tbody.appendChild(tr);
    }
    const note = document.getElementById("houseSystem");
    if (note && note.value !== state.result.houseSystem) note.value = state.result.houseSystem;
  }

  function renderAspects() {
    const grid = $("#aspectsGrid");
    if (!grid || !state.result) return;
    grid.innerHTML = "";
    if (!state.result.aspects || state.result.aspects.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No major aspects within the standard orbs.";
      grid.appendChild(empty);
      return;
    }
    const sorted = state.result.aspects.slice().sort((a, b) => a.orb - b.orb);
    for (const asp of sorted) {
      const chip = document.createElement("div");
      chip.className = "aspect-chip";
      chip.style.setProperty("--aspect-color", asp.color);
      chip.innerHTML =
        '<span class="a-sym" aria-hidden="true">' + asp.symbol + '</span>' +
        '<div class="a-body">' +
          '<div class="a-name">' + asp.a + ' ' + asp.aspect + ' ' + asp.b + '</div>' +
          '<div class="a-sub">' + asp.aspect + ' · exact angle ' + asp.angle + '°</div>' +
        '</div>' +
        '<span class="a-orb">' + formatOrb(asp.orb) + '</span>';
      grid.appendChild(chip);
    }
  }

  function renderPatterns() {
    const grid = $("#patternsGrid");
    const section = $("#patterns");
    if (!grid || !state.result) return;
    grid.innerHTML = "";
    if (!state.result.patterns || state.result.patterns.length === 0) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.style.gridColumn = "1 / -1";
      empty.textContent = "No major chart patterns detected in this configuration.";
      grid.appendChild(empty);
    } else {
      const order = { "Grand Cross": 0, "Grand Trine": 1, "T-Square": 2, "Yod": 3, "Stellium": 4 };
      const sorted = state.result.patterns.slice().sort((a, b) => (order[a.type] ?? 99) - (order[b.type] ?? 99));
      for (const pat of sorted) {
        const card = document.createElement("article");
        card.className = "pattern-card";
        card.style.setProperty("--pattern-color", pat.color);
        card.innerHTML =
          '<div class="pattern-head">' +
            '<span class="pattern-symbol" aria-hidden="true">' + pat.symbol + '</span>' +
            '<span class="pattern-name">' + pat.type + '</span>' +
          '</div>' +
          '<p class="pattern-desc">' + pat.description + '</p>' +
          '<div class="pattern-planets">' +
            pat.planets.map((n) => '<span class="pattern-planet">' + n + '</span>').join("") +
          '</div>';
        grid.appendChild(card);
      }
    }
    section.hidden = false;
  }

  function renderElementBalance() {
    const wrap = $("#elementBars");
    if (!wrap || !state.result) return;
    const counts = { Fire:0, Earth:0, Air:0, Water:0 };
    const { sun, moon, rising } = state.result;
    counts[sun.element]++; counts[moon.element]++;
    if (rising) counts[rising.element]++;
    wrap.innerHTML = "";
    for (const element of ELEMENTS) {
      const count = counts[element];
      const pct = Math.round((count / 3) * 100);
      const row = document.createElement("div");
      row.className = "bar-row";
      const name = document.createElement("span");
      name.className = "bar-name";
      name.textContent = element;
      const track = document.createElement("div");
      track.className = "bar-track";
      const fill = document.createElement("div");
      fill.className = "bar-fill bar--" + element.toLowerCase();
      track.appendChild(fill);
      const value = document.createElement("span");
      value.className = "bar-value";
      value.textContent = count + "/3";
      row.appendChild(name); row.appendChild(track); row.appendChild(value);
      wrap.appendChild(row);
      requestAnimationFrame(() => setTimeout(() => { fill.style.width = pct + "%"; }, 80));
    }
  }

  function renderModalityBalance() {
    const donut = $("#modalityDonut");
    const legend = $("#modalityLegend");
    if (!donut || !legend || !state.result) return;
    const counts = { Cardinal:0, Fixed:0, Mutable:0 };
    const { sun, moon, rising } = state.result;
    counts[sun.modality]++; counts[moon.modality]++;
    if (rising) counts[rising.modality]++;
    const total = 3;
    const c1 = counts.Cardinal / total;
    const c2 = (counts.Cardinal + counts.Fixed) / total;
    donut.style.setProperty("--p1", c1 + "turn");
    donut.style.setProperty("--p2", c2 + "turn");
    const colors = { Cardinal:"#FFB347", Fixed:"#6FC9E0", Mutable:"#C99BF5" };
    legend.innerHTML = "";
    for (const modality of MODALITIES) {
      const li = document.createElement("li");
      const dot = document.createElement("span");
      dot.className = "legend-dot";
      dot.style.background = colors[modality];
      dot.style.color = colors[modality];
      const text = document.createElement("span");
      text.textContent = modality + " — " + counts[modality] + "/3";
      li.appendChild(dot); li.appendChild(text);
      legend.appendChild(li);
    }
  }

  function renderBlend() {
    const wrap = $("#blendDiagram");
    const summary = $("#blendSummary");
    if (!wrap || !state.result) return;
    const { sun, moon, rising } = state.result;
    wrap.innerHTML = "";
    const slots = [
      { key:"sun", label:"Sun", symbol:"☉", sign: sun },
      { key:"moon", label:"Moon", symbol:"☽", sign: moon },
      { key:"rising", label:"Rising", symbol:"ASC", sign: rising }
    ].filter((s) => s.sign);
    slots.forEach((slot, i) => {
      if (i > 0) {
        const link = document.createElement("div");
        link.className = "blend-link";
        link.setAttribute("aria-hidden", "true");
        wrap.appendChild(link);
      }
      const node = document.createElement("div");
      node.className = "blend-node";
      node.dataset.slot = slot.key;
      node.innerHTML =
        '<div>' +
          '<div class="bn-label">' + slot.label + '</div>' +
          '<div class="bn-symbol" aria-hidden="true">' + slot.symbol + '</div>' +
          '<div class="bn-sign">' + slot.sign.name + '</div>' +
        '</div>';
      wrap.appendChild(node);
      setTimeout(() => node.classList.add("is-in"), 150 + i * 180);
    });
    let sentence = "With the Sun in " + sun.name + " and the Moon in " + moon.name;
    if (rising) {
      sentence += ", your outward style is filtered through " + rising.name + ". ";
      if (sun.element === moon.element) {
        sentence += "Your Sun and Moon share the " + sun.element + " element, giving your inner and emotional life a consistent tone. ";
      } else {
        sentence += "Your Sun (" + sun.element + ") and Moon (" + moon.element + ") pull in different directions, creating an inner dialogue between what you want and what you need. ";
      }
      if (rising.modality === "Cardinal") sentence += "Your Cardinal Rising sign means you tend to initiate rather than wait.";
      else if (rising.modality === "Fixed") sentence += "Your Fixed Rising sign means you hold your ground and take your time.";
      else sentence += "Your Mutable Rising sign means you adapt quickly to whatever the room needs.";
    } else {
      sentence += ". Add your birth time and birthplace to reveal your Rising sign and complete the picture.";
    }
    summary.textContent = sentence;
  }

  function renderDetails() {
    const grid = $("#detailsGrid");
    if (!grid || !state.result) return;
    const { sun, moon, rising } = state.result;
    grid.innerHTML = "";
    const slots = [
      { key:"sun", label:"Sun Sign", symbol:"☉", sign: sun },
      { key:"moon", label:"Moon Sign", symbol:"☽", sign: moon },
      { key:"rising", label:"Rising Sign", symbol:"ASC", sign: rising }
    ];
    for (const slot of slots) {
      if (!slot.sign) continue;
      const sign = slot.sign;
      const card = document.createElement("article");
      card.className = "glass detail-card";
      card.style.setProperty("--card-accent", sign.color);
      const head = document.createElement("div");
      head.className = "detail-head";
      head.innerHTML =
        '<div class="detail-symbol" aria-hidden="true">' + slot.symbol + '</div>' +
        '<div class="detail-head-text">' +
          '<span class="detail-slot">' + slot.label + '</span>' +
          '<span class="detail-name">' + sign.name + '</span>' +
        '</div>';
      card.appendChild(head);
      const addSection = (title, body) => {
        const h = document.createElement("h4");
        h.textContent = title;
        card.appendChild(h);
        if (Array.isArray(body)) {
          const ul = document.createElement("ul");
          ul.className = "chip-list " + (title === "Strengths" ? "chip-list--good" : "chip-list--hard");
          for (const item of body) {
            const li = document.createElement("li");
            li.textContent = item;
            ul.appendChild(li);
          }
          card.appendChild(ul);
        } else {
          const p = document.createElement("p");
          p.textContent = body;
          card.appendChild(p);
        }
      };
      addSection("Meaning", sign.desc);
      addSection(slot.key === "sun" ? "As your Sun" : slot.key === "moon" ? "As your Moon" : "As your Rising",
        slot.key === "sun" ? sign.sun : slot.key === "moon" ? sign.moon : sign.rising);
      addSection("Strengths", sign.strengths);
      addSection("Challenges", sign.challenges);
      addSection("Emotional style", sign.emotional);
      addSection("Social style", sign.social);
      grid.appendChild(card);
    }
  }

  function renderZodiacWheel() {
    const wheel = $("#zodiacWheel");
    if (!wheel) return;
    wheel.querySelectorAll(".sign-node").forEach((n) => n.remove());
    let size = wheel.clientWidth;
    if (!size || size < 100) size = 400;
    const radius = size * 0.395;
    wheel.style.setProperty("--radius", radius + "px");
    const userSigns = new Set();
    if (state.result) {
      userSigns.add(state.result.sun.name);
      userSigns.add(state.result.moon.name);
      if (state.result.rising) userSigns.add(state.result.rising.name);
    }
    SIGNS.forEach((sign, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sign-node";
      btn.style.setProperty("--i", i);
      btn.style.setProperty("--sign-color", sign.color);
      btn.setAttribute("aria-label", sign.name + " — " + sign.element + " " + sign.modality);
      btn.dataset.sign = sign.name;
      btn.textContent = sign.symbol;
      if (userSigns.has(sign.name)) btn.classList.add("is-user");
      btn.addEventListener("click", () => selectZodiacSign(sign.name));
      wheel.appendChild(btn);
    });
  }

  function selectZodiacSign(signName) {
    const info = $("#zodiacInfo");
    const wheel = $("#zodiacWheel");
    if (!info) return;
    const sign = SIGN_BY_NAME[signName];
    if (!sign) return;
    state.activeSignIndex = SIGNS.indexOf(sign);
    wheel.querySelectorAll(".sign-node").forEach((n) => {
      n.classList.toggle("is-active", n.dataset.sign === signName);
    });
    const userSlots = [];
    if (state.result) {
      if (state.result.sun.name === signName) userSlots.push("Sun");
      if (state.result.moon.name === signName) userSlots.push("Moon");
      if (state.result.rising && state.result.rising.name === signName) userSlots.push("Rising");
    }
    info.innerHTML = "";
    const head = document.createElement("div");
    head.className = "zi-head";
    head.innerHTML =
      '<span class="zi-symbol" style="color:' + sign.color + '" aria-hidden="true">' + sign.symbol + '</span>' +
      '<div><h3 class="zi-name">' + sign.name + '</h3>' +
      '<p class="zi-sub">' + sign.element + ' · ' + sign.modality +
      (userSlots.length ? ' · <strong>Your ' + userSlots.join(" & ") + '</strong>' : '') +
      '</p></div>';
    info.appendChild(head);
    const desc = document.createElement("p");
    desc.className = "zi-desc";
    desc.textContent = sign.desc;
    info.appendChild(desc);
    const kwSection = document.createElement("div");
    kwSection.className = "zi-section";
    kwSection.innerHTML = "<h4>Keywords</h4>";
    const kwList = document.createElement("ul");
    kwList.className = "chip-list";
    for (const kw of sign.keywords) {
      const li = document.createElement("li");
      li.textContent = kw;
      kwList.appendChild(li);
    }
    kwSection.appendChild(kwList);
    info.appendChild(kwSection);
    const sections = [
      ["Sun in " + sign.name, sign.sun],
      ["Moon in " + sign.name, sign.moon],
      ["Rising in " + sign.name, sign.rising]
    ];
    for (const [title, body] of sections) {
      const sec = document.createElement("div");
      sec.className = "zi-section";
      sec.innerHTML = "<h4>" + title + "</h4><p>" + body + "</p>";
      info.appendChild(sec);
    }
    const openBtn = document.createElement("button");
    openBtn.type = "button";
    openBtn.className = "btn btn-soft";
    openBtn.style.marginTop = "1.3rem";
    openBtn.textContent = "Open full details";
    openBtn.addEventListener("click", () => openSignModal(sign.name));
    info.appendChild(openBtn);
  }

  function openModal(modal) {
    if (!modal) return;
    if (typeof modal.showModal === "function") {
      modal.showModal();
    } else {
      modal.setAttribute("open", "");
      modal.classList.add("is-fallback");
      const focusable = modal.querySelector("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
      if (focusable) setTimeout(() => focusable.focus(), 50);
      const trap = (e) => {
        if (e.key !== "Tab") return;
        const nodes = modal.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
        if (nodes.length === 0) return;
        const first = nodes[0], last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      };
      modal._trap = trap;
      modal.addEventListener("keydown", trap);
    }
  }
  function closeModal(modal) {
    if (!modal) return;
    if (typeof modal.close === "function") {
      try { modal.close(); } catch (e) { modal.removeAttribute("open"); }
    } else {
      modal.removeAttribute("open");
      modal.classList.remove("is-fallback");
      if (modal._trap) { modal.removeEventListener("keydown", modal._trap); modal._trap = null; }
    }
  }

  function openSignModal(signName) {
    const modal = $("#signModal");
    const body = $("#signModalBody");
    if (!modal || !body) return;
    const sign = SIGN_BY_NAME[signName];
    if (!sign) return;
    body.innerHTML = "";
    const head = document.createElement("div");
    head.className = "sm-head";
    head.innerHTML =
      '<span class="sm-symbol" style="color:' + sign.color + '" aria-hidden="true">' + sign.symbol + '</span>' +
      '<div><h2 class="sm-title" id="signModalTitle">' + sign.name + '</h2>' +
      '<p class="sm-meta">' + sign.element + ' · ' + sign.modality + ' · ruled by ' + sign.ruler + '</p></div>';
    body.appendChild(head);
    const desc = document.createElement("p");
    desc.className = "sm-desc";
    desc.textContent = sign.desc;
    body.appendChild(desc);
    const blocks = [
      ["Keywords", sign.keywords.join(" · ")],
      ["Sun in " + sign.name, sign.sun],
      ["Moon in " + sign.name, sign.moon],
      ["Rising in " + sign.name, sign.rising],
      ["Emotional style", sign.emotional],
      ["Social style", sign.social],
      ["Strengths", sign.strengths.join(", ")],
      ["Challenges", sign.challenges.join(", ")]
    ];
    for (const [title, text] of blocks) {
      const block = document.createElement("div");
      block.className = "sm-block";
      block.innerHTML = "<h4>" + title + "</h4><p>" + text + "</p>";
      body.appendChild(block);
    }
    openModal(modal);
  }
  function closeSignModal() { closeModal($("#signModal")); }


  /* Rarity frequencies, the celebrity database and the pure match
     helpers live in astro-core.js. The renderers below consume them. */
  function renderRarity(chart) {
    const block = $("#rarityBlock");
    if (!block) return;
    const rarity = computeRarity(chart);
    if (!rarity) { block.hidden = true; return; }
    block.hidden = false;
    const logScale = Math.min(1, Math.max(0.08, Math.log10(rarity.oneIn) / 6));
    const meter = $("#rarityMeter");
    if (meter) meter.style.setProperty("--p", logScale.toFixed(3) + "turn");
    const valueEl = $("#rarityValue");
    if (valueEl) valueEl.textContent = "1 in " + rarity.oneIn.toLocaleString();
    const headEl = $("#rarityHead");
    if (headEl) {
      if (rarity.oneIn >= 2000) headEl.textContent = "Your Big Three is rare";
      else if (rarity.oneIn >= 800) headEl.textContent = "Your Big Three is uncommon";
      else headEl.textContent = "Your Big Three is a classic mix";
    }
    const tierEl = $("#rarityTier");
    const tierLabelEl = $("#rarityTierLabel");
    if (tierEl) tierEl.style.color = rarity.tier.color;
    if (tierLabelEl) tierLabelEl.textContent = rarity.tier.name + " · " + rarity.tier.label;
    const subEl = $("#raritySub");
    if (subEl) {
      subEl.textContent = "Based on population-weighted sign frequencies, approximately " +
        rarity.oneIn.toLocaleString() + " people share your exact Sun–Moon" +
        (chart.rising ? "–Rising" : "") + " combination. " +
        "Your Sun is in " + chart.sun.name + ", your Moon in " + chart.moon.name +
        (chart.rising ? ", and your Rising sign is " + chart.rising.name + "." : ".");
    }
    const celebWrap = $("#celebrityList");
    if (celebWrap) {
      celebWrap.innerHTML = "";
      const matches = findCelebrityMatches(chart.sun.name, chart.moon.name, chart.rising ? chart.rising.name : null, 6);
      if (!matches.length) {
        const empty = document.createElement("p");
        empty.className = "muted";
        empty.style.margin = "0";
        empty.textContent = "No close matches in our database — your combination is genuinely unique.";
        celebWrap.appendChild(empty);
      } else {
        for (const m of matches) {
          const c = m.celeb;
          const el = document.createElement("div");
          el.className = "celebrity";
          const sunSign = SIGN_BY_NAME[c.sun];
          const moonSign = SIGN_BY_NAME[c.moon];
          const risingSign = SIGN_BY_NAME[c.rising];
          el.innerHTML =
            '<div class="celebrity-symbols">' +
              (sunSign ? '<span style="color:' + sunSign.color + '">' + sunSign.symbol + '</span>' : '') +
              (moonSign ? '<span style="color:' + moonSign.color + '">' + moonSign.symbol + '</span>' : '') +
              (risingSign ? '<span style="color:' + risingSign.color + '">' + risingSign.symbol + '</span>' : '') +
            '</div>' +
            '<div style="min-width:0">' +
              '<div class="celebrity-name">' + c.name + '</div>' +
              '<div class="celebrity-meta">' + c.note + ' · ' + m.score + ' of ' + (chart.rising ? 3 : 2) + ' signs match</div>' +
            '</div>';
          celebWrap.appendChild(el);
        }
      }
    }
  }
  function renderCelebrityMatcher() {
    const sunSel = $("#celebSun");
    const moonSel = $("#celebMoon");
    const risingSel = $("#celebRising");
    if (!sunSel || !moonSel || !risingSel) return;
    if (!sunSel.options.length) {
      const populate = (sel, allowAny) => {
        sel.innerHTML = "";
        if (allowAny) {
          const any = document.createElement("option");
          any.value = "";
          any.textContent = "— Any —";
          sel.appendChild(any);
        }
        for (const s of SIGNS) {
          const o = document.createElement("option");
          o.value = s.name;
          o.textContent = s.symbol + " " + s.name;
          sel.appendChild(o);
        }
      };
      populate(sunSel, false);
      populate(moonSel, true);
      populate(risingSel, true);
      const update = () => {
        renderCelebMatchResults(sunSel.value, moonSel.value, risingSel.value);
      };
      sunSel.addEventListener("change", update);
      moonSel.addEventListener("change", update);
      risingSel.addEventListener("change", update);
    }
    if (state.result) {
      sunSel.value = state.result.sun.name;
      moonSel.value = state.result.moon ? state.result.moon.name : "";
      risingSel.value = state.result.rising ? state.result.rising.name : "";
    }
    renderCelebMatchResults(sunSel.value, moonSel.value, risingSel.value);
  }
  function renderCelebMatchResults(sun, moon, rising) {
    const list = $("#celebMatchList");
    if (!list) return;
    list.innerHTML = "";
    const matches = [];
    for (const c of CELEBRITIES) {
      let score = 0, total = 0;
      if (sun) { total++; if (c.sun === sun) score++; }
      if (moon) { total++; if (c.moon === moon) score++; }
      if (rising) { total++; if (c.rising === rising) score++; }
      if (score >= 2) matches.push({ celeb: c, score, total });
    }
    matches.sort((a, b) => b.score - a.score);
    if (!matches.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.style.gridColumn = "1 / -1";
      empty.textContent = "No celebrities match this combination with at least 2 signs. Try a different mix.";
      list.appendChild(empty);
      return;
    }
    for (const m of matches.slice(0, 20)) {
      const c = m.celeb;
      const sunSign = SIGN_BY_NAME[c.sun];
      const moonSign = SIGN_BY_NAME[c.moon];
      const risingSign = SIGN_BY_NAME[c.rising];
      const el = document.createElement("div");
      el.className = "celebrity";
      el.innerHTML =
        '<div class="celebrity-symbols">' +
          (sunSign ? '<span style="color:' + sunSign.color + '" title="Sun ' + sunSign.name + '">' + sunSign.symbol + '</span>' : '') +
          (moonSign ? '<span style="color:' + moonSign.color + '" title="Moon ' + moonSign.name + '">' + moonSign.symbol + '</span>' : '') +
          (risingSign ? '<span style="color:' + risingSign.color + '" title="Rising ' + risingSign.name + '">' + risingSign.symbol + '</span>' : '') +
        '</div>' +
        '<div style="min-width:0">' +
          '<div class="celebrity-name">' + c.name + '</div>' +
          '<div class="celebrity-meta">' + c.note + ' · ' + m.score + ' of ' + m.total + ' match</div>' +
        '</div>';
      list.appendChild(el);
    }
  }

  /* ===================================================================
     7b. IDENTITY TAGLINE ENGINE
     =================================================================== */

  const RISING_TRAIT = {
    Aries:      "confident and ready to move before anyone else is",
    Taurus:     "calm, grounded, and unbothered by the chaos",
    Gemini:     "quick, curious, and easy to talk to",
    Cancer:     "gentle, warm, and a little bit guarded",
    Leo:        "radiant, put-together, and quietly in charge",
    Virgo:      "composed, precise, and impossible to catch off guard",
    Libra:      "graceful, balanced, and hard to dislike",
    Scorpio:    "composed, magnetic, and impossible to read",
    Sagittarius:"open, upbeat, and already halfway out the door",
    Capricorn:  "capable, serious, and like you've got a plan",
    Aquarius:   "a little different from everyone else in the room",
    Pisces:     "soft, dreamy, and slightly somewhere else"
  };
  const MOON_FEELING = {
    Aries:      "you feel everything at full volume — until it isn't",
    Taurus:     "you feel steady, but slow to let anyone in close",
    Gemini:     "you talk your feelings out before you let yourself feel them",
    Cancer:     "you feel everything, all at once, and you remember all of it",
    Leo:        "you feel big, and you need to be seen feeling it",
    Virgo:      "you sort your feelings out quietly before anyone notices",
    Libra:      "you keep your feelings balanced, even when they aren't",
    Scorpio:    "you feel everything at maximum intensity and show almost none of it",
    Sagittarius:"you process your feelings in motion — sitting still is the hard part",
    Capricorn:  "you keep your feelings under control, held tight, and rarely shared",
    Aquarius:   "you observe your feelings more than you experience them",
    Pisces:     "you absorb the feelings of everyone around you"
  };
  const SUN_ESSENCE = {
    Aries:      "here to start things",
    Taurus:     "here to build things that last",
    Gemini:     "here to ask questions and connect the dots",
    Cancer:     "here to protect what matters",
    Leo:        "here to create, and to be seen doing it",
    Virgo:      "here to make things better than you found them",
    Libra:      "here to bring people together",
    Scorpio:    "here to go all the way down and come back transformed",
    Sagittarius:"here to explore, wander, and understand",
    Capricorn:  "here to climb something real",
    Aquarius:   "here to think ahead of everyone else",
    Pisces:     "here to feel everything and turn it into something beautiful"
  };
  function buildTagline(sun, moon, rising) {
    const slots = [];
    if (rising) {
      slots.push({ pre: "On the outside, you seem ", text: RISING_TRAIT[rising.name] });
    }
    slots.push({ pre: "Inside, ", text: MOON_FEELING[moon.name] });
    slots.push({ pre: "At your core, you're ", text: SUN_ESSENCE[sun.name] });
    return slots;
  }
  function renderTagline(sun, moon, rising) {
    const card = $("#taglineCard");
    const body = $("#taglineBody");
    if (!card || !body) return;
    const slots = buildTagline(sun, moon, rising);
    body.innerHTML = slots.map((s) =>
      '<span class="tg-slot">' + s.pre + '<em>' + s.text + '</em>.</span>'
    ).join("");
    card.hidden = false;
  }
  function taglinePlainText() {
    if (!state.result) return "";
    const { sun, moon, rising } = state.result;
    const slots = buildTagline(sun, moon, rising);
    return slots.map((s) => s.pre + s.text + ".").join("\n");
  }
  function copyTagline() {
    const text = taglinePlainText();
    if (!text) return;
    const full = text + "\n\n✦ " + (state.input && state.input.name ? state.input.name + "'s " : "") +
                 "Big Three — calculated with Celestial Big Three";
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(full).then(
        () => showToast("Tagline copied!", "success"),
        () => fallbackCopy(full)
      );
    } else fallbackCopy(full);
  }

  /* ===================================================================
     7c. CHALLENGE-A-FRIEND LOOP
     =================================================================== */

  function buildChallengeLink() {
    if (!state.input) return null;
    const params = new URLSearchParams();
    params.set("challenge", "1");
    params.set("d", state.input.date);
    if (state.input.time) params.set("t", state.input.time);
    if (state.input.place) params.set("c", state.input.place);
    if (state.input.manualLat !== null && state.input.manualLat !== undefined) params.set("lat", state.input.manualLat);
    if (state.input.manualLon !== null && state.input.manualLon !== undefined) params.set("lon", state.input.manualLon);
    if (state.input.timezone && state.input.timezone !== "__auto__") params.set("tz", state.input.timezone);
    if (state.input.name) params.set("n", state.input.name);
    return window.location.origin + window.location.pathname + "?" + params.toString();
  }
  function triggerChallenge() {
    if (!state.result) { showToast("Calculate your chart first.", "error"); return; }
    const url = buildChallengeLink();
    if (!url) return;
    const text = "I just calculated my Big Three. What's yours? Take the challenge:";
    if (navigator.share) {
      navigator.share({ title: "Big Three Challenge", text, url })
        .catch(() => fallbackCopy(text + "\n" + url));
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text + "\n" + url).then(
        () => showToast("Challenge link copied — send it to a friend!", "success"),
        () => fallbackCopy(text + "\n" + url)
      );
    } else {
      fallbackCopy(text + "\n" + url);
    }
  }
  function showChallengeBanner(name) {
    const banner = $("#challengeBanner");
    const title = $("#challengeTitle");
    const text = $("#challengeText");
    if (!banner) return;
    if (title) title.textContent = name ? name + " challenged you!" : "You've been challenged!";
    if (text) text.innerHTML = "Enter your birth details below to see your <strong>compatibility score</strong>. You'll also get your own Big Three.";
    banner.hidden = false;
    $("#calculator").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ===================================================================
     7d. VIDEO EXPORT — WebM via MediaRecorder
     =================================================================== */

  function isSafariWithoutWebM() {
    const ua = navigator.userAgent || "";
    const isSafari = /Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR|Firefox/.test(ua);
    if (!isSafari) return false;
    if (!window.MediaRecorder) return true;
    return !MediaRecorder.isTypeSupported("video/webm;codecs=vp9") &&
           !MediaRecorder.isTypeSupported("video/webm;codecs=vp8") &&
           !MediaRecorder.isTypeSupported("video/webm");
  }

  function drawVideoFrame(ctx, W, H, t) {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#0A0B1C");
    bg.addColorStop(0.5, "#111328");
    bg.addColorStop(1, "#0A0B1C");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    const blobA = Math.min(1, t * 3);
    const blob = (x, y, r, color) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalAlpha = blobA;
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    };
    blob(W * 0.25, H * 0.18, W * 0.6, "rgba(110,86,212,0.32)");
    blob(W * 0.8, H * 0.35, W * 0.5, "rgba(107,206,232,0.14)");
    blob(W * 0.5, H * 0.95, W * 0.6, "rgba(240,138,196,0.12)");
    ctx.fillStyle = "rgba(255,255,255,0.7)";
    for (let i = 0; i < 140; i++) {
      const sx = ((i * 9301 + 49297) % 233280) / 233280 * W;
      const sy = ((i * 49297 + 9301) % 233280) / 233280 * H;
      const sr = ((i * 7) % 100) / 100 * 1.6 + 0.3;
      ctx.globalAlpha = 0.15 + 0.5 * Math.abs(Math.sin(t * 6 + i));
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    const wheelT = Math.max(0, Math.min(1, (t - 0.15) / 0.45));
    const easeOut = 1 - Math.pow(1 - wheelT, 3);
    if (wheelT > 0) {
      const wheelSize = Math.min(W * 0.72, H * 0.42);
      const wheelX = (W - wheelSize) / 2;
      const wheelY = H * 0.12;
      ctx.save();
      ctx.globalAlpha = easeOut;
      ctx.translate(wheelX + wheelSize / 2, wheelY + wheelSize / 2);
      const scale = 0.65 + 0.35 * easeOut;
      ctx.scale(scale, scale);
      ctx.rotate((1 - easeOut) * 0.4);
      ctx.translate(-(wheelX + wheelSize / 2), -(wheelY + wheelSize / 2));
      if (state._wheelImg) {
        try { ctx.drawImage(state._wheelImg, wheelX, wheelY, wheelSize, wheelSize); }
        catch (e) {}
      }
      ctx.restore();
    }
    const signT = Math.max(0, Math.min(1, (t - 0.55) / 0.35));
    if (signT > 0 && state.result) {
      const signs = [
        { slot: "SUN",    sign: state.result.sun,    y: 0.62 },
        { slot: "MOON",   sign: state.result.moon,   y: 0.72 },
        { slot: "RISING", sign: state.result.rising, y: 0.82 }
      ].filter((s) => s.sign);
      const scale = Math.min(W, H) / 1080;
      signs.forEach((row, i) => {
        const localT = Math.max(0, Math.min(1, (t - (0.55 + i * 0.06)) / 0.25));
        const rowEase = 1 - Math.pow(1 - localT, 3);
        ctx.globalAlpha = rowEase;
        const y = H * row.y;
        ctx.textAlign = "center";
        ctx.fillStyle = row.sign.color;
        ctx.font = "700 " + Math.round(20 * scale) + "px Inter, sans-serif";
        ctx.fillText(row.slot, W / 2, y - 34 * scale);
        ctx.fillStyle = "#F2F0F7";
        ctx.font = "600 " + Math.round(64 * scale) + "px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(row.sign.symbol + "  " + row.sign.name, W / 2, y + 20 * scale);
        ctx.globalAlpha = 1;
      });
    }
    const tagT = Math.max(0, Math.min(1, (t - 0.85) / 0.15));
    if (tagT > 0 && state.result) {
      ctx.globalAlpha = tagT;
      const scale = Math.min(W, H) / 1080;
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(232,193,112,0.85)";
      ctx.font = "600 " + Math.round(18 * scale) + "px Inter, sans-serif";
      ctx.fillText("✦  C E L E S T I A L   B I G   T H R E E  ✦", W / 2, H * 0.945);
      ctx.globalAlpha = 1;
    }
  }

  async function recordVideo() {
    if (!state.result) { showToast("Calculate a chart first.", "error"); return; }
    if (isSafariWithoutWebM()) {
      showToast("Video recording isn't available in this browser version. Try Chrome, Edge, or Safari 14.1+.", "error");
      const status = $("#videoStatus");
      if (status) status.textContent = "Video recording isn't supported in this browser. Try Chrome, Edge, or recent Safari.";
      return;
    }
    const btn = $("#recordVideoBtn");
    const dlBtn = $("#downloadVideoBtn");
    const status = $("#videoStatus");
    const progress = $("#videoProgress");
    const preview = $("#videoPreview");
    if (!btn || !preview) return;
    btn.disabled = true;
    if (dlBtn) dlBtn.disabled = true;
    if (status) status.textContent = "Recording… this takes about 6 seconds.";
    if (!state._wheelImg) {
      const svg = document.querySelector(".chart-svg");
      if (svg) {
        try { state._wheelImg = await svgToImage(svg); }
        catch (e) { console.warn("No wheel for video:", e); }
      }
    }
    const W = 540, H = 960;
    const canvas = preview;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!window.MediaRecorder) {
      showToast("Video recording isn't supported in this browser.", "error");
      btn.disabled = false;
      if (status) status.textContent = "Recording not supported. Try Chrome or Safari.";
      return;
    }
    let mimeType = "video/webm;codecs=vp9";
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      mimeType = "video/webm;codecs=vp8";
      if (!MediaRecorder.isTypeSupported(mimeType)) {
        mimeType = "video/webm";
        if (!MediaRecorder.isTypeSupported(mimeType)) {
          showToast("Video recording isn't supported in this browser.", "error");
          btn.disabled = false;
          return;
        }
      }
    }
    const stream = canvas.captureStream(30);
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4000000 });
    const chunks = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };
    const duration = 6500;
    const start = performance.now();
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      state._videoBlob = blob;
      state._videoUrl = url;
      if (dlBtn) dlBtn.disabled = false;
      if (status) status.textContent = "Done! Download and post to TikTok, Reels or Stories.";
      if (progress) progress.style.width = "100%";
      btn.disabled = false;
      showToast("Video ready!", "success");
    };
    recorder.start(100);
    function frame() {
      const elapsed = performance.now() - start;
      const t = Math.min(1, elapsed / duration);
      drawVideoFrame(ctx, W, H, t);
      if (progress) progress.style.width = (t * 100) + "%";
      if (t < 1) {
        requestAnimationFrame(frame);
      } else {
        setTimeout(() => recorder.stop(), 200);
      }
    }
    requestAnimationFrame(frame);
  }
  function downloadVideo() {
    if (!state._videoUrl) { showToast("Record a video first.", "error"); return; }
    const a = document.createElement("a");
    a.href = state._videoUrl;
    a.download = "big-three-" + Date.now() + ".webm";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    showToast("Video downloading!", "success");
  }
  function openVideoModal() {
    const modal = $("#videoModal");
    if (!modal) return;
    const status = $("#videoStatus");
    const dlBtn = $("#downloadVideoBtn");
    const btn = $("#recordVideoBtn");
    if (isSafariWithoutWebM()) {
      if (status) status.textContent = "Video recording isn't supported in this browser version. Try Chrome, Edge, or recent Safari.";
      if (btn) btn.disabled = true;
    } else {
      if (status) status.textContent = "Press Record to generate a 6-second clip for TikTok, Reels or Stories.";
      if (btn) btn.disabled = false;
    }
    if (dlBtn) dlBtn.disabled = true;
    openModal(modal);
  }
  function closeVideoModal() { closeModal($("#videoModal")); }

  /* ===================================================================
     7e. HASH ROUTING FOR SEO PAGES
     =================================================================== */

  function parseHashRoute() {
    const hash = window.location.hash.replace(/^#\/?/, "");
    if (!hash) return null;
    const parts = hash.split("-");
    if (parts.length === 3 && parts[1] === "in") {
      const planetWord = parts[0].toLowerCase();
      const signName = parts[2].charAt(0).toUpperCase() + parts[2].slice(1).toLowerCase();
      if (SIGN_BY_NAME[signName] && ["sun","moon","rising"].includes(planetWord)) {
        return { type: "single", planet: planetWord, sign: signName };
      }
    }
    if (parts.length === 3) {
      const [a, b, c] = parts.map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase());
      if (SIGN_BY_NAME[a] && SIGN_BY_NAME[b] && SIGN_BY_NAME[c]) {
        return { type: "combo", sun: a, moon: b, rising: c };
      }
    }
    return null;
  }
  function updateCanonical(path) {
    const link = document.getElementById("canonicalLink");
    if (!link) return;
    const base = window.location.origin + window.location.pathname;
    try {
      const url = new URL(window.location.href);
      url.search = "";
      url.hash = path || "";
      link.setAttribute("href", url.toString());
    } catch (e) {
      link.setAttribute("href", base + (path || ""));
    }
  }
  function renderSeoPage(route) {
    const main = document.querySelector("main");
    if (!main) return;
    main.querySelectorAll(":scope > section").forEach((s) => { s.style.display = "none"; });
    let page = document.getElementById("seoPage");
    if (!page) {
      page = document.createElement("section");
      page.id = "seoPage";
      page.className = "section seo-page";
      main.insertBefore(page, main.firstChild);
    }
    page.style.display = "block";
    page.classList.add("is-active");
    if (route.type === "single") {
      const sign = SIGN_BY_NAME[route.sign];
      const planet = route.planet;
      const label = planet === "sun" ? "Sun" : planet === "moon" ? "Moon" : "Rising";
      const bodyText = planet === "sun" ? sign.sun : planet === "moon" ? sign.moon : sign.rising;
      page.innerHTML =
        '<div class="container">' +
          '<div class="seo-hero">' +
            '<p class="eyebrow">' + sign.symbol + ' ' + sign.name + '</p>' +
            '<h1>' + label + ' in ' + sign.name + '</h1>' +
            '<p class="seo-lead">' + sign.desc + '</p>' +
          '</div>' +
          '<div class="seo-grid">' +
            '<article class="seo-card" style="--card-accent:' + sign.color + '">' +
              '<h3>What it means</h3>' +
              '<p>' + bodyText + '</p>' +
            '</article>' +
            '<article class="seo-card" style="--card-accent:' + sign.color + '">' +
              '<h3>Emotional & social style</h3>' +
              '<p>' + sign.emotional + '</p>' +
              '<p style="margin-top:.9rem">' + sign.social + '</p>' +
            '</article>' +
            '<article class="seo-card" style="--card-accent:' + sign.color + '">' +
              '<h3>Strengths</h3>' +
              '<p>' + sign.strengths.join(" · ") + '</p>' +
              '<h3 style="margin-top:1.25rem">Challenges</h3>' +
              '<p>' + sign.challenges.join(" · ") + '</p>' +
            '</article>' +
            '<article class="seo-card" style="--card-accent:' + sign.color + '">' +
              '<h3>Element & modality</h3>' +
              '<p><strong>' + sign.element + '</strong> · <strong>' + sign.modality + '</strong> · ruled by ' + sign.ruler + '</p>' +
              '<p style="margin-top:.9rem">' + sign.keywords.join(" · ") + '</p>' +
            '</article>' +
          '</div>' +
          '<div style="text-align:center;margin-top:3rem">' +
            '<a class="btn btn-primary" href="' + window.location.pathname + '">Check your own Big Three ✦</a>' +
          '</div>' +
          '<div class="seo-related">' + buildRelatedLinks(route) + '</div>' +
        '</div>';
    } else {
      const sun = SIGN_BY_NAME[route.sun];
      const moon = SIGN_BY_NAME[route.moon];
      const rising = SIGN_BY_NAME[route.rising];
      page.innerHTML =
        '<div class="container">' +
          '<div class="seo-hero">' +
            '<p class="eyebrow">' + sun.symbol + ' ' + moon.symbol + ' ' + rising.symbol + '</p>' +
            '<h1>' + sun.name + ' Sun · ' + moon.name + ' Moon · ' + rising.name + ' Rising</h1>' +
            '<p class="seo-lead">A ' + sun.element.toLowerCase() + '-core personality with a ' +
              moon.element.toLowerCase() + ' emotional world and a ' + rising.element.toLowerCase() +
              ' outer presence. Here is how this exact combination reads.</p>' +
          '</div>' +
          '<div class="tagline-card" style="max-width:820px;margin:0 auto 2rem">' +
            '<p class="tagline-eyebrow">The tagline for this Big Three</p>' +
            '<p class="tagline-body">' +
              '<span class="tg-slot">On the outside, you seem <em>' + RISING_TRAIT[rising.name] + '</em>.</span>' +
              '<span class="tg-slot">Inside, <em>' + MOON_FEELING[moon.name] + '</em>.</span>' +
              '<span class="tg-slot">At your core, you\u2019re <em>' + SUN_ESSENCE[sun.name] + '</em>.</span>' +
            '</p>' +
          '</div>' +
          '<div class="seo-grid">' +
            '<article class="seo-card" style="--card-accent:' + sun.color + '">' +
              '<h3>' + sun.name + ' Sun</h3>' +
              '<p>' + sun.sun + '</p>' +
            '</article>' +
            '<article class="seo-card" style="--card-accent:' + moon.color + '">' +
              '<h3>' + moon.name + ' Moon</h3>' +
              '<p>' + moon.moon + '</p>' +
            '</article>' +
            '<article class="seo-card" style="--card-accent:' + rising.color + '">' +
              '<h3>' + rising.name + ' Rising</h3>' +
              '<p>' + rising.rising + '</p>' +
            '</article>' +
            '<article class="seo-card" style="--card-accent:var(--gold)">' +
              '<h3>The blend</h3>' +
              '<p>Your ' + sun.element + ' Sun and ' + moon.element + ' Moon ' +
                (sun.element === moon.element ? 'share an element, giving this chart a consistent inner tone.' :
                 'pull in different directions — you want one thing and need another.') +
                ' Your ' + rising.modality + ' Rising means you tend to ' +
                (rising.modality === "Cardinal" ? "initiate rather than wait." :
                 rising.modality === "Fixed" ? "hold your ground." :
                 "adapt to whatever the room needs.") + '</p>' +
            '</article>' +
          '</div>' +
          '<div style="text-align:center;margin-top:3rem">' +
            '<a class="btn btn-primary" href="' + window.location.pathname + '">Calculate your own ✦</a>' +
          '</div>' +
          '<div class="seo-related">' + buildRelatedLinks(route) + '</div>' +
        '</div>';
    }
    document.title = route.type === "single"
      ? (route.planet.charAt(0).toUpperCase() + route.planet.slice(1) + " in " + route.sign + " | Celestial Big Three")
      : (route.sun + " Sun " + route.moon + " Moon " + route.rising + " Rising | Celestial Big Three");
    updateCanonical("#/" + (route.type === "single"
      ? (route.planet + "-in-" + route.sign.toLowerCase())
      : (route.sun.toLowerCase() + "-" + route.moon.toLowerCase() + "-" + route.rising.toLowerCase())));
  }
  function buildRelatedLinks(route) {
    const links = [];
    if (route.type === "single") {
      const sign = SIGN_BY_NAME[route.sign];
      for (const other of SIGNS) {
        if (other.name === sign.name) continue;
        links.push('<a href="#/' + route.planet + '-in-' + other.name.toLowerCase() + '">' +
                   route.planet.charAt(0).toUpperCase() + route.planet.slice(1) +
                   ' in ' + other.name + '</a>');
      }
    } else {
      const sun = route.sun, moon = route.moon, rising = route.rising;
      const variations = [
        [sun, "Aries", rising], [sun, "Taurus", rising], [sun, "Leo", rising],
        [sun, moon, "Scorpio"], [sun, moon, "Leo"], ["Aries", moon, rising],
        ["Leo", moon, rising], ["Scorpio", moon, rising]
      ];
      const seen = new Set();
      for (const [s, m, r] of variations) {
        const key = s + "-" + m + "-" + r;
        if (seen.has(key)) continue;
        seen.add(key);
        if (s === sun && m === moon && r === rising) continue;
        links.push('<a href="#/' + s.toLowerCase() + '-' + m.toLowerCase() + '-' + r.toLowerCase() + '">' +
                   s + " · " + m + " · " + r + '</a>');
      }
    }
    return links.slice(0, 12).join("");
  }
  function handleHashRoute() {
    const route = parseHashRoute();
    const main = document.querySelector("main");
    if (!main) return;
    if (!route) {
      const page = document.getElementById("seoPage");
      if (page) { page.style.display = "none"; page.classList.remove("is-active"); }
      main.querySelectorAll(":scope > section").forEach((s) => { s.style.display = ""; });
      document.title = "Sun, Moon & Rising Sign Calculator — Free Natal Chart & Synastry";
      updateCanonical("");
      return;
    }
    renderSeoPage(route);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ===================================================================
     7f. SHARE STUDIO — themes, draw function, QR, platform shares
     =================================================================== */

  const SHARE_THEMES = {
    midnight:  { label:"Midnight",  bg:["#0A0B1C","#111328","#0A0B1C"],
                 blobs:["rgba(110,86,212,0.30)","rgba(107,206,232,0.14)","rgba(240,138,196,0.10)"],
                 accent:"#E8C170", ink:"#F2F0F7", muted:"rgba(242,240,247,0.55)", faint:"rgba(242,240,247,0.38)",
                 swatch:["#0A0B1C","#6E56D4","#E8C170"] },
    sunset:    { label:"Sunset",    bg:["#170A1A","#2A1025","#170A1A"],
                 blobs:["rgba(255,140,80,0.32)","rgba(240,80,140,0.22)","rgba(255,200,100,0.16)"],
                 accent:"#FFB347", ink:"#FFF5E8", muted:"rgba(255,245,232,0.58)", faint:"rgba(255,245,232,0.40)",
                 swatch:["#170A1A","#F0508C","#FFB347"] },
    aurora:    { label:"Aurora",    bg:["#041018","#072230","#041018"],
                 blobs:["rgba(80,220,200,0.30)","rgba(120,140,255,0.24)","rgba(240,138,196,0.10)"],
                 accent:"#6EE7D6", ink:"#EAFBF7", muted:"rgba(234,251,247,0.58)", faint:"rgba(234,251,247,0.40)",
                 swatch:["#041018","#3AC9B8","#6EE7D6"] },
    rose:      { label:"Rose",      bg:["#1A0A14","#260E1F","#1A0A14"],
                 blobs:["rgba(240,138,196,0.34)","rgba(180,80,160,0.20)","rgba(255,180,200,0.14)"],
                 accent:"#FFB0D0", ink:"#FFF2F8", muted:"rgba(255,242,248,0.58)", faint:"rgba(255,242,248,0.40)",
                 swatch:["#1A0A14","#C24B90","#FFB0D0"] },
    gold:      { label:"Gold",      bg:["#13100A","#201A10","#13100A"],
                 blobs:["rgba(232,193,112,0.30)","rgba(200,140,60,0.18)","rgba(255,220,160,0.12)"],
                 accent:"#F0CE7C", ink:"#FFF6E0", muted:"rgba(255,246,224,0.58)", faint:"rgba(255,246,224,0.40)",
                 swatch:["#13100A","#B88A2E","#F0CE7C"] },
    cosmic:    { label:"Cosmic",    bg:["#080A1F","#0E1130","#080A1F"],
                 blobs:["rgba(80,100,240,0.32)","rgba(160,80,240,0.20)","rgba(90,220,255,0.14)"],
                 accent:"#9BB0FF", ink:"#F0F2FF", muted:"rgba(240,242,255,0.58)", faint:"rgba(240,242,255,0.40)",
                 swatch:["#080A1F","#5B5FF0","#9BB0FF"] },
    forest:    { label:"Forest",    bg:["#071410","#0D2218","#071410"],
                 blobs:["rgba(80,220,140,0.28)","rgba(160,200,90,0.18)","rgba(90,180,180,0.12)"],
                 accent:"#7CE0A4", ink:"#EAFBF0", muted:"rgba(234,251,240,0.58)", faint:"rgba(234,251,240,0.40)",
                 swatch:["#071410","#3AB876","#7CE0A4"] },
    mono:      { label:"Mono",      bg:["#0D0D0F","#17171A","#0D0D0F"],
                 blobs:["rgba(200,200,210,0.14)","rgba(120,120,130,0.10)","rgba(200,200,210,0.06)"],
                 accent:"#E0E0E6", ink:"#F5F5F8", muted:"rgba(245,245,248,0.55)", faint:"rgba(245,245,248,0.38)",
                 swatch:["#0D0D0F","#4A4A50","#E0E0E6"] }
  };
  const SHARE_FORMATS = {
    square: { w:1080, h:1080, aspect:"1/1" },
    story:  { w:1080, h:1920, aspect:"9/16" },
    wide:   { w:1920, h:1080, aspect:"16/9" },
    text:   { w:1080, h:640,  aspect:"27/16" }
  };
  const shareStudio = {
    open: false, format: "square", theme: "midnight",
    qrImg: null, qrLoading: false, qrFailed: false, previewRaf: null
  };

  function drawShareCard(ctx, W, H, format, theme, opts) {
    const t = SHARE_THEMES[theme] || SHARE_THEMES.midnight;
    const scale = Math.min(W, H) / 1080;
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, t.bg[0]);
    bg.addColorStop(0.5, t.bg[1]);
    bg.addColorStop(1, t.bg[2]);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    function blob(x, y, r, color) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    blob(W * 0.22, H * 0.18, W * 0.55, t.blobs[0]);
    blob(W * 0.85, H * 0.32, W * 0.5, t.blobs[1]);
    blob(W * 0.5, H * 0.96, W * 0.55, t.blobs[2]);
    ctx.fillStyle = t.ink;
    for (let i = 0; i < 180; i++) {
      const sx = ((i * 9301 + 49297) % 233280) / 233280 * W;
      const sy = ((i * 49297 + 9301) % 233280) / 233280 * H;
      const sr = ((i * 7) % 100) / 100 * 1.4 + 0.2;
      ctx.globalAlpha = 0.10 + (0.4 * ((i * 41) % 100) / 100);
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 2;
    ctx.strokeRect(30, 30, W - 60, H - 60);
    const name = (state.input && state.input.name) ? state.input.name.trim() : "";
    if (format === "text") {
      ctx.textAlign = "center";
      ctx.fillStyle = t.accent;
      ctx.font = "600 " + Math.round(22 * scale) + "px Inter, sans-serif";
      ctx.fillText("✦  M Y  B I G  T H R E E  ✦", W / 2, H * 0.20);
      if (name) {
        ctx.fillStyle = t.ink;
        ctx.font = "600 " + Math.round(56 * scale) + "px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(name, W / 2, H * 0.32);
      }
      const rows = [
        { label:"SUN", sign: state.result.sun },
        { label:"MOON", sign: state.result.moon },
        { label:"RISING", sign: state.result.rising }
      ].filter((r) => r.sign);
      const startY = H * 0.48;
      const rowH = H * 0.13;
      rows.forEach((r, i) => {
        const y = startY + i * rowH;
        ctx.textAlign = "left";
        ctx.fillStyle = r.sign.color;
        ctx.font = "700 " + Math.round(18 * scale) + "px Inter, sans-serif";
        ctx.fillText(r.label, W * 0.15, y);
        ctx.textAlign = "right";
        ctx.fillStyle = t.ink;
        ctx.font = "600 " + Math.round(40 * scale) + "px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(r.sign.symbol + "  " + r.sign.name, W * 0.85, y + 12 * scale);
      });
      ctx.textAlign = "center";
      ctx.fillStyle = t.faint;
      ctx.font = "500 " + Math.round(16 * scale) + "px Inter, sans-serif";
      ctx.fillText("Celestial Big Three · " + (opts && opts.url ? opts.url : ""), W / 2, H * 0.94);
      return;
    }
    const isWide = format === "wide";
    const isStory = format === "story";
    ctx.textAlign = "center";
    ctx.fillStyle = t.accent;
    ctx.font = "600 " + Math.round(24 * scale) + "px Inter, sans-serif";
    ctx.fillText("✦   C E L E S T I A L   B I G   T H R E E   ✦", W / 2, H * (isStory ? 0.06 : isWide ? 0.09 : 0.08));
    if (name) {
      ctx.fillStyle = t.ink;
      ctx.font = "600 " + Math.round(52 * scale) + "px 'Cormorant Garamond', Georgia, serif";
      ctx.fillText("Welcome, " + name, W / 2, H * (isStory ? 0.105 : isWide ? 0.15 : 0.135));
    }
    const wheelSize = Math.min(W * (isWide ? 0.36 : 0.65), H * (isStory ? 0.34 : isWide ? 0.68 : 0.42));
    const wheelX = isWide ? (W * 0.28 - wheelSize / 2) : ((W - wheelSize) / 2);
    const wheelY = isWide ? H * 0.18 : H * (isStory ? 0.16 : 0.185);
    if (state._wheelImg) {
      try { ctx.drawImage(state._wheelImg, wheelX, wheelY, wheelSize, wheelSize); }
      catch (e) {}
    }
    const rows = [
      { label:"SUN",    symbol:"☉", sign: state.result.sun },
      { label:"MOON",   symbol:"☽", sign: state.result.moon },
      { label:"RISING", symbol:"ASC", sign: state.result.rising }
    ].filter((r) => r.sign);
    if (isWide) {
      const colX = W * 0.56;
      const startY = H * 0.30;
      const rowH = H * 0.20;
      rows.forEach((r, i) => {
        const y = startY + i * rowH;
        ctx.textAlign = "left";
        ctx.fillStyle = r.sign.color;
        ctx.font = "400 " + Math.round(58 * scale) + "px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(r.symbol, colX, y);
        ctx.fillStyle = t.accent;
        ctx.font = "700 " + Math.round(16 * scale) + "px Inter, sans-serif";
        ctx.fillText(r.label, colX + 90 * scale, y - 18 * scale);
        ctx.fillStyle = t.ink;
        ctx.font = "600 " + Math.round(46 * scale) + "px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(r.sign.name, colX + 90 * scale, y + 20 * scale);
        ctx.fillStyle = t.muted;
        ctx.font = "500 " + Math.round(14 * scale) + "px Inter, sans-serif";
        ctx.fillText(r.sign.element + " · " + r.sign.modality, colX + 90 * scale, y + 42 * scale);
      });
    } else {
      const startY = wheelY + wheelSize + H * 0.025;
      const rowH = (H * (isStory ? 0.42 : 0.44)) / rows.length;
      const margin = W * 0.10;
      const cardW = W - margin * 2;
      rows.forEach((r, i) => {
        const y = startY + i * rowH;
        const cardH = rowH * 0.86;
        ctx.fillStyle = "rgba(255,255,255,0.04)";
        roundRect(ctx, margin, y, cardW, cardH, 20 * scale);
        ctx.fill();
        ctx.strokeStyle = r.sign.color + "55";
        ctx.lineWidth = 2;
        roundRect(ctx, margin, y, cardW, cardH, 20 * scale);
        ctx.stroke();
        ctx.textAlign = "left";
        ctx.fillStyle = r.sign.color;
        ctx.font = "400 " + Math.round(cardH * 0.55) + "px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(r.symbol, margin + 24 * scale, y + cardH * 0.68);
        const tx = margin + 24 * scale + cardH * 0.7;
        ctx.fillStyle = t.accent;
        ctx.font = "700 " + Math.round(cardH * 0.16) + "px Inter, sans-serif";
        ctx.fillText(r.label, tx, y + cardH * 0.35);
        ctx.fillStyle = t.ink;
        ctx.font = "600 " + Math.round(cardH * 0.42) + "px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(r.sign.name, tx, y + cardH * 0.72);
        ctx.fillStyle = t.muted;
        ctx.font = "500 " + Math.round(cardH * 0.13) + "px Inter, sans-serif";
        ctx.fillText(r.sign.element + " · " + r.sign.modality, tx, y + cardH * 0.9);
      });
    }
    if (opts && opts.qrImg) {
      const qrSize = Math.round(Math.min(W, H) * (isWide ? 0.10 : 0.115));
      const qrX = W / 2 - qrSize / 2;
      const qrY = H - qrSize - 42 * scale;
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      roundRect(ctx, qrX - 8 * scale, qrY - 8 * scale, qrSize + 16 * scale, qrSize + 16 * scale, 8 * scale);
      ctx.fill();
      try { ctx.drawImage(opts.qrImg, qrX, qrY, qrSize, qrSize); }
      catch (e) {}
      ctx.textAlign = "center";
      ctx.fillStyle = t.faint;
      ctx.font = "500 " + Math.round(12 * scale) + "px Inter, sans-serif";
      ctx.fillText("SCAN TO TRY YOURS", W / 2, qrY + qrSize + 20 * scale);
    } else if (opts && opts.url) {
      ctx.textAlign = "center";
      ctx.fillStyle = t.faint;
      ctx.font = "500 " + Math.round(14 * scale) + "px Inter, sans-serif";
      ctx.fillText(opts.url, W / 2, H - 40 * scale);
    }
    ctx.textAlign = "right";
    ctx.fillStyle = t.accent;
    ctx.font = "600 " + Math.round(11 * scale) + "px Inter, sans-serif";
    ctx.fillText("✦ celestialbigthree", W - 46 * scale, 46 * scale);
  }
  function ensureQRCode() {
    if (shareStudio.qrImg || shareStudio.qrLoading || shareStudio.qrFailed) return;
    const url = buildChallengeLink() || (window.location.origin + window.location.pathname);
    const qrUrl = "https://api.qrserver.com/v1/create-qr-code/?size=240x240&margin=0&color=" +
      "F2F0F7&bgcolor=0A0B1C&data=" + encodeURIComponent(url);
    shareStudio.qrLoading = true;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      shareStudio.qrImg = img;
      shareStudio.qrLoading = false;
      redrawSharePreview(true);
    };
    img.onerror = () => {
      shareStudio.qrLoading = false;
      shareStudio.qrFailed = true;
      const note = $("#ssQrNote");
      if (note) note.classList.add("is-visible");
      redrawSharePreview(true);
    };
    img.src = qrUrl;
  }
  function renderSharePreview(full) {
    const canvas = $("#sharePreviewCanvas");
    if (!canvas || !state.result) return;
    const fmt = SHARE_FORMATS[shareStudio.format] || SHARE_FORMATS.square;
    const previewW = full ? fmt.w : Math.min(540, fmt.w);
    const previewH = full ? fmt.h : Math.round(previewW * (fmt.h / fmt.w));
    canvas.width = previewW;
    canvas.height = previewH;
    const ctx = canvas.getContext("2d");
    const host = window.location.host + window.location.pathname;
    drawShareCard(ctx, previewW, previewH, shareStudio.format, shareStudio.theme, {
      qrImg: shareStudio.qrFailed ? null : shareStudio.qrImg,
      url: host
    });
  }
  function redrawSharePreview() {
    if (shareStudio.previewRaf) cancelAnimationFrame(shareStudio.previewRaf);
    const frame = $("#sharePreviewFrame");
    if (frame) frame.classList.add("is-updating");
    shareStudio.previewRaf = requestAnimationFrame(() => {
      renderSharePreview(false);
      setTimeout(() => {
        if (frame) frame.classList.remove("is-updating");
      }, 120);
    });
  }
  function buildShareCaption() {
    if (!state.result) return "";
    const { sun, moon, rising } = state.result;
    const name = (state.input && state.input.name) ? state.input.name.trim() : "";
    const who = name ? name + "'s" : "My";
    const lines = ["✦ " + who + " Big Three ✦", ""];
    lines.push("☉ Sun in " + sun.name);
    lines.push("☽ Moon in " + moon.name);
    if (rising) lines.push("↑ Rising in " + rising.name);
    lines.push("");
    const tagline = taglinePlainText();
    if (tagline) {
      lines.push(tagline);
      lines.push("");
    }
    lines.push("Find yours ✦ " + window.location.origin + window.location.pathname);
    return lines.join("\n");
  }
  function renderShareThemes() {
    const grid = $("#ssThemeGrid");
    if (!grid || grid.children.length) return;
    Object.entries(SHARE_THEMES).forEach(([key, t]) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ss-theme-btn" + (key === shareStudio.theme ? " is-on" : "");
      btn.dataset.theme = key;
      btn.dataset.label = t.label;
      btn.style.setProperty("--t1", t.swatch[0]);
      btn.style.setProperty("--t2", t.swatch[1]);
      btn.style.setProperty("--t3", t.swatch[2]);
      btn.setAttribute("aria-label", t.label + " theme");
      btn.addEventListener("click", () => {
        shareStudio.theme = key;
        grid.querySelectorAll(".ss-theme-btn").forEach((b) => b.classList.toggle("is-on", b.dataset.theme === key));
        redrawSharePreview();
      });
      grid.appendChild(btn);
    });
  }
  function renderShareFormats() {
    const grid = $("#ssFormatGrid");
    if (!grid) return;
    grid.querySelectorAll(".ss-format-btn").forEach((btn) => {
      btn.classList.toggle("is-on", btn.dataset.format === shareStudio.format);
      if (btn._wired) return;
      btn._wired = true;
      btn.addEventListener("click", () => {
        shareStudio.format = btn.dataset.format;
        const frame = $("#sharePreviewFrame");
        if (frame) frame.setAttribute("data-format", shareStudio.format);
        grid.querySelectorAll(".ss-format-btn").forEach((b) => b.classList.toggle("is-on", b.dataset.format === shareStudio.format));
        redrawSharePreview();
      });
    });
  }
  function sharePlatforms() {
    if (!state.result) return [];
    const url = buildChallengeLink() || (window.location.origin + window.location.pathname);
    const caption = buildShareCaption();
    const enc = encodeURIComponent;
    const shortText = "I just did this — what's your Big Three?";
    return [
      { id:"x", label:"X", icon:"𝕏", href:"https://twitter.com/intent/tweet?text=" + enc(shortText) + "&url=" + enc(url) },
      { id:"whatsapp", label:"WhatsApp", icon:"W", href:"https://wa.me/?text=" + enc(shortText + " " + url) },
      { id:"telegram", label:"Telegram", icon:"✈", href:"https://t.me/share/url?url=" + enc(url) + "&text=" + enc(shortText) },
      { id:"reddit", label:"Reddit", icon:"R", href:"https://reddit.com/submit?url=" + enc(url) + "&title=" + enc("What's your Big Three?") },
      { id:"pinterest", label:"Pinterest", icon:"P", href:"https://pinterest.com/pin/create/button/?url=" + enc(url) + "&description=" + enc(shortText) },
      { id:"facebook", label:"Facebook", icon:"f", href:"https://facebook.com/sharer/sharer.php?u=" + enc(url) },
      { id:"instagram", label:"Instagram", icon:"◉", native:true, hint:"Save the image, then open Instagram to post it." },
      { id:"email", label:"Email", icon:"✉", href:"mailto:?subject=" + enc("My Big Three") + "&body=" + enc(caption) },
      { id:"sms", label:"SMS", icon:"✆", href:"sms:?&body=" + enc(caption) },
      { id:"copy", label:"Copy", icon:"⧉", copy:true }
    ];
  }
  function renderSharePlatforms() {
    const wrap = $("#ssPlatforms");
    if (!wrap || wrap.children.length) return;
    const list = sharePlatforms();
    list.forEach((p) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ss-platform";
      btn.dataset.platform = p.id;
      btn.innerHTML =
        '<span class="ss-platform-icon" aria-hidden="true">' + p.icon + '</span>' +
        '<span class="ss-platform-label">' + p.label + '</span>';
      btn.addEventListener("click", () => handleShareClick(btn, p));
      wrap.appendChild(btn);
    });
  }
  async function handleShareClick(btn, platform) {
    const url = buildChallengeLink() || (window.location.origin + window.location.pathname);
    const caption = buildShareCaption();
    const text = caption.replace(/\s*\n\s*/g, " ").trim();
    if (platform.copy) {
      if (navigator.clipboard) {
        try {
          await navigator.clipboard.writeText(caption + "\n" + url);
          flashShareSuccess(btn, "Copied!");
          showToast("Caption + link copied!", "success");
          return;
        } catch (e) {}
      }
      fallbackCopy(caption + "\n" + url);
      flashShareSuccess(btn, "Copied!");
      return;
    }
    if (platform.native) {
      if (navigator.share) {
        try {
          let file = null;
          try {
            const blob = await canvasToBlob($("#sharePreviewCanvas"));
            if (blob) file = new File([blob], "big-three.png", { type: "image/png" });
          } catch (e) { file = null; }
          const canShareFiles = file && navigator.canShare && navigator.canShare({ files: [file] });
          if (canShareFiles) {
            await navigator.share({ title: "My Big Three", text, files: [file], url });
          } else {
            await navigator.share({ title: "My Big Three", text, url });
          }
          flashShareSuccess(btn, "Shared!");
          return;
        } catch (e) {
          if (e && e.name === "AbortError") return;
        }
      }
      showToast("Save the image with 'Save image' first, then open Instagram.", "info");
      return;
    }
    if (platform.href) {
      window.open(platform.href, "_blank", "noopener,noreferrer");
      flashShareSuccess(btn, "Opened");
      try { await navigator.clipboard.writeText(caption); } catch (e) {}
    }
  }
  function flashShareSuccess(btn, label) {
    const labelEl = btn.querySelector(".ss-platform-label");
    if (!labelEl) return;
    const original = labelEl.textContent;
    btn.classList.add("is-success");
    labelEl.textContent = label || "✓";
    setTimeout(() => {
      btn.classList.remove("is-success");
      labelEl.textContent = original;
    }, 1200);
  }
  function canvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
      try {
        canvas.toBlob((b) => {
          if (b) resolve(b);
          else reject(new Error("Canvas could not be exported"));
        }, "image/png");
      } catch (e) { reject(e); }
    });
  }
  async function openShareStudio() {
    if (!state.result) { showToast("Calculate a chart first.", "error"); return; }
    const modal = $("#shareStudioModal");
    if (!modal) return;
    shareStudio.open = true;
    renderShareThemes();
    renderShareFormats();
    renderSharePlatforms();
    const captionEl = $("#ssCaption");
    if (captionEl && !captionEl.value.trim()) captionEl.value = buildShareCaption();
    const frame = $("#sharePreviewFrame");
    if (frame) frame.setAttribute("data-format", shareStudio.format);
    // Ensure wheel is ready before showing
    if (!state._wheelImg) {
      const svg = document.querySelector(".chart-svg");
      if (svg) {
        try { state._wheelImg = await svgToImage(svg); }
        catch (e) { console.warn("Wheel rasterize failed", e); }
      }
    }
    openModal(modal);
    ensureQRCode();
    redrawSharePreview();
  }
  function closeShareStudio() {
    const modal = $("#shareStudioModal");
    shareStudio.open = false;
    closeModal(modal);
  }
  async function downloadShareStudioImage() {
    if (!state.result) return;
    const fmt = SHARE_FORMATS[shareStudio.format] || SHARE_FORMATS.square;
    const off = document.createElement("canvas");
    off.width = fmt.w;
    off.height = fmt.h;
    const ctx = off.getContext("2d");
    const host = window.location.host + window.location.pathname;
    const qr = shareStudio.qrFailed ? null : shareStudio.qrImg;
    drawShareCard(ctx, fmt.w, fmt.h, shareStudio.format, shareStudio.theme, { qrImg: qr, url: host });
    let blob = null;
    try {
      blob = await canvasToBlob(off);
    } catch (e) {
      // Canvas likely tainted by QR — retry without it
      console.warn("QR canvas tainted, retrying without QR:", e);
      drawShareCard(ctx, fmt.w, fmt.h, shareStudio.format, shareStudio.theme, { qrImg: null, url: host });
      try { blob = await canvasToBlob(off); }
      catch (e2) { console.error("Retry without QR also failed:", e2); }
      shareStudio.qrFailed = true;
      const note = $("#ssQrNote");
      if (note) note.classList.add("is-visible");
    }
    if (!blob) { showToast("Could not generate image.", "error"); return; }
    const dlUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = dlUrl;
    a.download = "big-three-" + shareStudio.theme + "-" + shareStudio.format + "-" + Date.now() + ".png";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(dlUrl), 2500);
    showToast("Image saved!", "success");
  }
  function wireShareStudio() {
    const openBtn = $("#openShareStudioBtn");
    if (openBtn) openBtn.addEventListener("click", openShareStudio);
    const studioFromTagline = $("#studioFromTaglineBtn");
    if (studioFromTagline) studioFromTagline.addEventListener("click", openShareStudio);
    const closeBtn = $("#shareStudioClose");
    if (closeBtn) closeBtn.addEventListener("click", closeShareStudio);
    const modal = $("#shareStudioModal");
    if (modal) modal.addEventListener("click", (e) => { if (e.target === modal) closeShareStudio(); });
    const surprise = $("#ssSurpriseBtn");
    if (surprise) surprise.addEventListener("click", () => {
      const keys = Object.keys(SHARE_THEMES);
      let next = shareStudio.theme;
      while (next === shareStudio.theme && keys.length > 1) next = keys[Math.floor(Math.random() * keys.length)];
      shareStudio.theme = next;
      document.querySelectorAll(".ss-theme-btn").forEach((b) => b.classList.toggle("is-on", b.dataset.theme === next));
      redrawSharePreview();
    });
    const dl = $("#ssDownloadBtn");
    if (dl) dl.addEventListener("click", downloadShareStudioImage);
    const video = $("#ssVideoBtn");
    if (video) video.addEventListener("click", () => {
      closeShareStudio();
      setTimeout(() => {
        if (typeof openVideoModal === "function") openVideoModal();
      }, 220);
    });
  }

  /* ===================================================================
     8. SYNASTRY
     =================================================================== */


  /* Synastry categories, aspect scores and the pure scoring helpers
     live in astro-core.js. The renderers below consume them. */
  function setSynError(fieldName, message) {
    const field = document.querySelector('[data-field="' + fieldName + '"]');
    if (!field) return;
    const errorEl = field.querySelector(".error");
    const input = field.querySelector("input");
    if (message) {
      field.classList.add("has-error");
      if (input) input.setAttribute("aria-invalid", "true");
      if (errorEl) { errorEl.textContent = message; errorEl.classList.add("is-visible"); }
    } else {
      field.classList.remove("has-error");
      if (input) input.removeAttribute("aria-invalid");
      if (errorEl) { errorEl.textContent = ""; errorEl.classList.remove("is-visible"); }
    }
  }
  function renderSynastry(chartA, chartB, result, nameA, nameB) {
    const wrap = $("#synastryResults");
    if (!wrap) return;
    const labelA = nameA && nameA.trim() ? nameA.trim() : "You";
    const labelB = nameB && nameB.trim() ? nameB.trim() : "Them";
    const grid = $("#scoreGrid");
    grid.innerHTML = "";
    const overall = document.createElement("div");
    overall.className = "score-overall";
    overall.innerHTML =
      '<div style="text-align:center">' +
        '<div class="score-overall-value">' + result.overall + '</div>' +
        '<div class="score-overall-label">Compatibility</div>' +
      '</div>' +
      '<div>' +
        '<div class="score-overall-label">' + labelA + ' ✦ ' + labelB + '</div>' +
        '<p class="score-overall-text">' + describeOverall(result.overall) + '</p>' +
      '</div>';
    grid.appendChild(overall);
    for (const [key, cat] of Object.entries(SYNASTRY_CATEGORIES)) {
      const score = result.scores[key];
      const card = document.createElement("div");
      card.className = "score-card";
      card.style.setProperty("--score-color", cat.color);
      card.innerHTML =
        '<div class="score-value">' + score + '</div>' +
        '<div class="score-label">' + cat.label + '</div>' +
        '<div class="score-bar"><div class="score-bar-fill" style="width:0"></div></div>';
      grid.appendChild(card);
      requestAnimationFrame(() => {
        setTimeout(() => {
          const fill = card.querySelector(".score-bar-fill");
          if (fill) fill.style.width = score + "%";
        }, 80);
      });
    }
    const strongWrap = $("#strongConnections");
    strongWrap.innerHTML = "";
    if (result.strong.length === 0) {
      strongWrap.innerHTML = '<p class="muted" style="margin:0">No tight harmonious aspects found.</p>';
    } else {
      for (const asp of result.strong) {
        const chip = document.createElement("div");
        chip.className = "synastry-aspect";
        chip.style.setProperty("--aspect-color", asp.color);
        chip.innerHTML =
          '<span class="sa-symbol" aria-hidden="true">' + asp.symbol + '</span>' +
          '<div class="sa-body">' +
            '<div class="sa-title">' + labelA + "'s " + planetDisplayName(asp.a) +
              ' ' + asp.aspect + ' ' + labelB + "'s " + planetDisplayName(asp.b) + '</div>' +
            '<div class="sa-sub">' + aspectReading(asp.a, asp.b, asp.aspect, true) + '</div>' +
          '</div>' +
          '<span class="sa-orb">' + formatOrb(asp.orb) + '</span>';
        strongWrap.appendChild(chip);
      }
    }
    const growthWrap = $("#growthEdges");
    growthWrap.innerHTML = "";
    if (result.growth.length === 0) {
      growthWrap.innerHTML = '<p class="muted" style="margin:0">No tight challenging aspects found.</p>';
    } else {
      for (const asp of result.growth) {
        const chip = document.createElement("div");
        chip.className = "synastry-aspect";
        chip.style.setProperty("--aspect-color", asp.color);
        chip.innerHTML =
          '<span class="sa-symbol" aria-hidden="true">' + asp.symbol + '</span>' +
          '<div class="sa-body">' +
            '<div class="sa-title">' + labelA + "'s " + planetDisplayName(asp.a) +
              ' ' + asp.aspect + ' ' + labelB + "'s " + planetDisplayName(asp.b) + '</div>' +
            '<div class="sa-sub">' + aspectReading(asp.a, asp.b, asp.aspect, false) + '</div>' +
          '</div>' +
          '<span class="sa-orb">' + formatOrb(asp.orb) + '</span>';
        growthWrap.appendChild(chip);
      }
    }
    wrap.hidden = false;
    state.synastry = { chartA, chartB, result, nameA: labelA, nameB: labelB };
  }
  function collectSynastryInput() {
    return {
      name: $("#s-name").value,
      date: $("#s-birthDate").value,
      time: $("#s-birthTime").value,
      place: $("#s-birthPlace").value.trim()
    };
  }
  function validateSynastry() {
    let ok = true;
    const dateVal = $("#s-birthDate").value;
    const timeVal = $("#s-birthTime").value;
    const placeVal = $("#s-birthPlace").value.trim();
    if (!dateVal) { setSynError("s-birthDate", "Please enter their birth date."); ok = false; }
    else {
      const parts = dateVal.split("-").map(Number);
      const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
      const today = new Date();
      const todayUTC = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
      if (isNaN(d.getTime()) || d.getTime() > todayUTC) {
        setSynError("s-birthDate", "Please enter a valid past date."); ok = false;
      } else setSynError("s-birthDate", "");
    }
    if (!timeVal) { setSynError("s-birthTime", "Please enter their birth time."); ok = false; }
    else setSynError("s-birthTime", "");
    if (!placeVal) { setSynError("s-birthPlace", "Please enter their birthplace."); ok = false; }
    else setSynError("s-birthPlace", "");
    return ok;
  }
  async function handleSynastrySubmit(event) {
    event.preventDefault();
    if (!state.result) { showToast("Calculate your own chart first.", "error"); return; }
    if (!validateSynastry()) { showToast("Please check the highlighted fields.", "error"); return; }
    const btn = $("#synastrySubmitBtn");
    const label = btn.querySelector(".btn-label");
    btn.classList.add("is-loading");
    label.textContent = "Comparing charts...";
    const token = ++state._synGeoToken;
    try {
      const input = collectSynastryInput();
      let city = findCity(input.place);
      if (!city) {
        const hint = $("#tzHint");
        const prev = hint ? hint.textContent : "";
        if (hint) hint.textContent = "Looking up \"" + input.place + "\"…";
        try { city = await findCityAsync(input.place); }
        finally {
          if (token !== state._synGeoToken) return;
          if (hint && city) hint.textContent = "Found: " + city.n + ", " + city.c;
          else if (hint && !city) hint.textContent = prev;
        }
      }
      if (token !== state._synGeoToken) return;
      if (!city) {
        setSynError("s-birthPlace", "We couldn't find that location. Try adding the state or country.");
        showToast("Location not found.", "error");
        btn.classList.remove("is-loading");
        label.textContent = "Compare Charts";
        return;
      }
      const tz = city.tz;
      const [yy, mm, dd] = input.date.split("-").map(Number);
      const [hh, mi] = input.time.split(":").map(Number);
      const utc = localToUTC(yy, mm, dd, hh, mi, tz);
      const utcDate = new Date(utc.ms);
      const chartB = calculateChart({
        year: utcDate.getUTCFullYear(), month: utcDate.getUTCMonth() + 1, day: utcDate.getUTCDate(),
        hourUT: utcDate.getUTCHours() + utcDate.getUTCMinutes() / 60,
        latitude: city.lat, longitude: city.lon,
        unknownTime: false, houseSystem: "whole"
      });
      const result = overallSynastry(state.result, chartB);
      renderSynastry(state.result, chartB, result, state.input.name, input.name);
      setTimeout(() => { $("#synastryResults").scrollIntoView({ behavior: "smooth", block: "start" }); }, 120);
      showToast("Comparison complete!", "success");
    } catch (err) {
      console.error(err);
      showToast("Could not calculate the comparison. Please try again.", "error");
    } finally {
      btn.classList.remove("is-loading");
      label.textContent = "Compare Charts";
    }
  }
  function resetSynastry() {
    const form = $("#synastryForm");
    if (form) form.reset();
    ["s-birthDate","s-birthTime","s-birthPlace"].forEach((f) => setSynError(f, ""));
    $("#synastryResults").hidden = true;
    state.synastry = null;
    $("#synastry").scrollIntoView({ behavior: "smooth", block: "start" });
  }
  function synastryShareText() {
    if (!state.synastry) return "";
    const { result, nameA, nameB } = state.synastry;
    const lines = ["✦ Synastry — " + nameA + " & " + nameB + " ✦"];
    lines.push("Overall: " + result.overall + "%");
    for (const [key, cat] of Object.entries(SYNASTRY_CATEGORIES)) {
      lines.push(cat.label + ": " + result.scores[key] + "%");
    }
    lines.push("");
    lines.push("Calculated with Celestial Big Three");
    return lines.join("\n");
  }
  function copySynastry() {
    if (!state.synastry) return;
    const text = synastryShareText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast("Synastry scores copied!", "success"),
        () => fallbackCopy(text)
      );
    } else fallbackCopy(text);
  }
  function shareSynastry() {
    if (!state.synastry) return;
    const text = synastryShareText();
    if (navigator.share) navigator.share({ title: "Synastry", text }).catch(() => fallbackCopy(text));
    else fallbackCopy(text);
  }

  /* ===================================================================
     9. STORAGE, SHARING, EXPORT
     =================================================================== */

  const STORAGE_KEYS = { profiles: "cbt_profiles_v2", theme: "cbt_theme_v2" };

  function safeGet(key, fallback) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (e) { return fallback; }
  }
  function safeSet(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; }
    catch (e) { return false; }
  }
  function loadProfiles() {
    const list = safeGet(STORAGE_KEYS.profiles, []);
    return Array.isArray(list) ? list : [];
  }
  function saveProfiles(list) { return safeSet(STORAGE_KEYS.profiles, list); }
  function saveCurrentProfile() {
    if (!state.result || !state.input) { showToast("Nothing to save yet.", "error"); return; }
    const profiles = loadProfiles();
    const entry = {
      id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      savedAt: new Date().toISOString(),
      input: { ...state.input },
      result: {
        sun: state.result.sun.name,
        moon: state.result.moon.name,
        rising: state.result.rising ? state.result.rising.name : null,
        degrees: { ...state.result.degrees }
      }
    };
    profiles.unshift(entry);
    while (profiles.length > 5) profiles.pop();
    if (saveProfiles(profiles)) {
      showToast("Profile saved to this browser.", "success");
      announce("Profile saved.");
    } else {
      showToast("Could not save — your browser storage may be full.", "error");
    }
  }
  function renderSavedList() {
    const list = $("#savedList");
    if (!list) return;
    const profiles = loadProfiles();
    list.innerHTML = "";
    if (!profiles.length) {
      const empty = document.createElement("p");
      empty.className = "empty-state";
      empty.textContent = "No saved profiles yet. Calculate your Big Three and press Save Profile.";
      list.appendChild(empty);
      return;
    }
    for (const profile of profiles) {
      const item = document.createElement("div");
      item.className = "saved-item";
      const info = document.createElement("div");
      info.className = "saved-info";
      const name = document.createElement("div");
      name.className = "saved-name";
      name.textContent = (profile.input && profile.input.name) ? profile.input.name : "Unnamed";
      const meta = document.createElement("div");
      meta.className = "saved-meta";
      const d = profile.input && profile.input.date ? profile.input.date : "";
      const p = profile.input && profile.input.place ? profile.input.place : "";
      meta.textContent = [d, p].filter(Boolean).join(" · ");
      info.appendChild(name); info.appendChild(meta);
      const signs = document.createElement("div");
      signs.className = "saved-signs";
      const sunSign = SIGN_BY_NAME[profile.result.sun];
      const moonSign = SIGN_BY_NAME[profile.result.moon];
      const risingSign = profile.result.rising ? SIGN_BY_NAME[profile.result.rising] : null;
      signs.innerHTML =
        (sunSign ? '<span style="color:' + sunSign.color + '" title="Sun: ' + sunSign.name + '">' + sunSign.symbol + '</span>' : "") +
        (moonSign ? '<span style="color:' + moonSign.color + '" title="Moon: ' + moonSign.name + '">' + moonSign.symbol + '</span>' : "") +
        (risingSign ? '<span style="color:' + risingSign.color + '" title="Rising: ' + risingSign.name + '">' + risingSign.symbol + '</span>' : "");
      const loadBtn = document.createElement("button");
      loadBtn.type = "button";
      loadBtn.className = "saved-load";
      loadBtn.textContent = "Load";
      loadBtn.addEventListener("click", () => { loadProfile(profile); closeSavedModal(); });
      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "saved-del";
      delBtn.setAttribute("aria-label", "Delete this profile");
      delBtn.textContent = "✕";
      delBtn.addEventListener("click", () => {
        const remaining = loadProfiles().filter((p) => p.id !== profile.id);
        saveProfiles(remaining);
        renderSavedList();
        showToast("Profile deleted.", "info");
      });
      item.appendChild(info); item.appendChild(signs);
      item.appendChild(loadBtn); item.appendChild(delBtn);
      list.appendChild(item);
    }
  }
  function loadProfile(profile) {
    const input = profile.input;
    $("#name").value = input.name || "";
    $("#birthDate").value = input.date || "";
    $("#birthTime").value = input.time || "";
    $("#birthPlace").value = input.place || "";
    $("#unknownTime").checked = !!input.unknownTime;
    $("#unknownTimeNote").hidden = !input.unknownTime;
    if (input.timezone) {
      const sel = $("#timezone");
      const opt = Array.from(sel.options).find((o) => o.value === input.timezone);
      if (opt) sel.value = input.timezone;
    }
    if (input.manualLat !== undefined && input.manualLat !== null) $("#manualLat").value = input.manualLat;
    if (input.manualLon !== undefined && input.manualLon !== null) $("#manualLon").value = input.manualLon;
    if (input.houseSystem) {
      const hs = $("#houseSystem");
      if (hs) hs.value = input.houseSystem;
    }
    state.resolvedCity = null;
    runCalculation(input, true);
    showToast("Profile loaded.", "success");
  }
  function openSavedModal() {
    renderSavedList();
    openModal($("#savedModal"));
  }
  function closeSavedModal() { closeModal($("#savedModal")); }
  function buildShareText() {
    if (!state.result) return "";
    const { sun, moon, rising } = state.result;
    const lines = ["✦ My Big Three ✦"];
    lines.push("Sun: " + sun.name + " " + formatDegree(state.result.degrees.sun));
    lines.push("Moon: " + moon.name + " " + formatDegree(state.result.degrees.moon));
    if (rising) lines.push("Rising: " + rising.name + " " + formatDegree(state.result.degrees.rising));
    const rarity = computeRarity(state.result);
    if (rarity) lines.push("Rarity: 1 in " + rarity.oneIn.toLocaleString());
    if (state.result.planets) {
      lines.push("");
      lines.push("Planets:");
      for (const p of state.result.planets) {
        if (p.key === "asc" || p.key === "mc") continue;
        if (p.optional && !state.bodyVisibility[p.key]) continue;
        lines.push("  " + p.name + ": " + p.sign.name + " " + formatDegree(p.degree) +
                   (p.house ? " (House " + p.house + ")" : "") + (p.retrograde ? " ℞" : ""));
      }
    }
    lines.push("");
    lines.push("Calculated with Celestial Big Three");
    return lines.join("\n");
  }
  function copyResults() {
    if (!state.result) return;
    const text = buildShareText();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast("Results copied to clipboard!", "success"),
        () => fallbackCopy(text)
      );
    } else fallbackCopy(text);
  }
  function fallbackCopy(text) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.left = "-9999px";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); showToast("Copied to clipboard!", "success"); }
    catch (e) { showToast("Copy failed — please select the text manually.", "error"); }
    document.body.removeChild(ta);
  }
  function copyShareLink() {
    if (!state.input) { showToast("Calculate a chart first.", "error"); return; }
    updateURL(state.input);
    const url = window.location.href;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(url).then(
        () => showToast("Share link copied!", "success"),
        () => fallbackCopy(url)
      );
    } else fallbackCopy(url);
  }
  function shareResults() {
    if (!state.result) return;
    const text = buildShareText();
    updateURL(state.input);
    const shareData = { title: "My Big Three", text, url: window.location.href };
    if (navigator.share) navigator.share(shareData).catch((err) => {
      if (err && err.name !== "AbortError") fallbackCopy(text);
    });
    else fallbackCopy(text);
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
  function drawBackground(ctx, W, H) {
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, "#0A0B1C");
    bg.addColorStop(0.5, "#111328");
    bg.addColorStop(1, "#0A0B1C");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    function blob(x, y, r, color) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
    blob(W * 0.2, H * 0.2, W * 0.5, "rgba(110,86,212,0.28)");
    blob(W * 0.85, H * 0.3, W * 0.45, "rgba(107,206,232,0.12)");
    blob(W * 0.5, H * 0.95, W * 0.5, "rgba(240,138,196,0.10)");
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    for (let i = 0; i < 220; i++) {
      const x = Math.random() * W;
      const y = Math.random() * H;
      const r = Math.random() * 1.4 + 0.3;
      ctx.globalAlpha = Math.random() * 0.5 + 0.15;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 2;
    ctx.strokeRect(36, 36, W - 72, H - 72);
  }
  function svgToImage(svgEl) {
    return new Promise((resolve, reject) => {
      try {
        const clone = svgEl.cloneNode(true);
        const style = document.createElementNS("http://www.w3.org/2000/svg", "style");
        style.textContent = `
          .ring-outer{fill:none;stroke:rgba(255,255,255,0.20);stroke-width:1}
          .ring-mid{fill:none;stroke:rgba(255,255,255,0.12);stroke-width:1}
          .ring-inner{fill:none;stroke:rgba(255,255,255,0.10);stroke-width:1}
          .sign-line{stroke:rgba(255,255,255,0.12);stroke-width:0.5;opacity:0.45}
          .sign-glyph{font-family:Georgia,serif;font-size:22px;fill:#E8C170;text-anchor:middle;dominant-baseline:middle;opacity:0.85}
          .sign-glyph.user{fill:#F08AC4;font-weight:700;opacity:1}
          .cusp-line{stroke:#8E76E8;stroke-width:1;opacity:0.42}
          .cusp-line.major{stroke:#E8C170;stroke-width:1.5;opacity:0.75}
          .cusp-num{font-family:sans-serif;font-size:10px;fill:rgba(255,255,255,0.4);text-anchor:middle;dominant-baseline:middle;font-weight:600}
          .planet-glyph{font-family:Georgia,serif;font-size:20px;text-anchor:middle;dominant-baseline:middle;font-weight:600}
          .planet-label{font-family:sans-serif;font-size:8px;fill:rgba(255,255,255,0.4);text-anchor:middle;dominant-baseline:middle}
          .retro-label{font-family:sans-serif;font-size:8px;fill:#E86A7E;text-anchor:middle;dominant-baseline:middle;font-weight:700}
          .aspect-line{fill:none;stroke-width:1;opacity:0.45}
          .axis-label{font-family:sans-serif;font-size:11px;fill:#E8C170;text-anchor:middle;dominant-baseline:middle;font-weight:700;letter-spacing:0.1em}
        `;
        clone.insertBefore(style, clone.firstChild);
        clone.setAttribute("width", "640");
        clone.setAttribute("height", "640");
        const svgString = new XMLSerializer().serializeToString(clone);
        const blob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
        img.src = url;
      } catch (e) { reject(e); }
    });
  }
  function drawWheelInto(ctx, img, x, y, size) {
    if (!img) return;
    try { ctx.drawImage(img, x, y, size, size); }
    catch (e) { console.warn("Could not draw wheel", e); }
  }
  function drawResultCard(ctx, W, H, format, wheelImg) {
    drawBackground(ctx, W, H);
    if (format === "text") {
      ctx.textAlign = "center";
      ctx.fillStyle = "#E8C170";
      ctx.font = "600 22px Inter, sans-serif";
      ctx.fillText("✦  M Y  B I G  T H R E E  ✦", W / 2, 120);
      const name = state.input && state.input.name ? state.input.name.trim() : "";
      if (name) {
        ctx.fillStyle = "#F2F0F7";
        ctx.font = "600 52px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(name, W / 2, 190);
      }
      const rows = [
        { label:"SUN", sign: state.result.sun },
        { label:"MOON", sign: state.result.moon },
        { label:"RISING", sign: state.result.rising }
      ];
      let y = 290;
      for (const r of rows) {
        if (!r.sign) continue;
        ctx.textAlign = "left";
        ctx.fillStyle = r.sign.color;
        ctx.font = "700 20px Inter, sans-serif";
        ctx.fillText(r.label, 120, y);
        ctx.textAlign = "right";
        ctx.fillStyle = "#F2F0F7";
        ctx.font = "600 42px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(r.sign.symbol + "  " + r.sign.name, W - 120, y + 12);
        y += 80;
      }
      ctx.textAlign = "center";
      ctx.fillStyle = "rgba(242,240,247,0.4)";
      ctx.font = "400 18px Inter, sans-serif";
      ctx.fillText("Celestial Big Three", W / 2, H - 60);
      return;
    }
    const scale = Math.min(W, H) / 1080;
    const isWide = W > H;
    const isStory = H > W * 1.4;
    ctx.textAlign = "center";
    ctx.fillStyle = "#E8C170";
    ctx.font = "600 " + Math.round(26 * scale) + "px Inter, sans-serif";
    ctx.fillText("✦  C E L E S T I A L  B I G  T H R E E  ✦", W / 2, H * 0.06);
    const name = state.input && state.input.name ? state.input.name.trim() : "";
    ctx.fillStyle = "#F2F0F7";
    ctx.font = "600 " + Math.round(58 * scale) + "px 'Cormorant Garamond', Georgia, serif";
    ctx.fillText(name ? "Welcome, " + name : "Your Big Three", W / 2, H * 0.12);
    if (isWide && wheelImg) {
      const wheelSize = H * 0.72;
      const wheelX = (W * 0.32 - wheelSize / 2);
      const wheelY = H * 0.16;
      drawWheelInto(ctx, wheelImg, wheelX, wheelY, wheelSize);
      const rows = [
        { label:"SUN", symbol:"☉", sign: state.result.sun, y: H * 0.28 },
        { label:"MOON", symbol:"☽", sign: state.result.moon, y: H * 0.50 },
        { label:"RISING", symbol:"ASC", sign: state.result.rising, y: H * 0.72 }
      ];
      rows.forEach((r) => {
        if (!r.sign) return;
        ctx.textAlign = "left";
        ctx.fillStyle = r.sign.color;
        ctx.font = "400 " + Math.round(64 * scale) + "px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(r.symbol, W * 0.62, r.y);
        ctx.fillStyle = r.sign.color;
        ctx.font = "700 " + Math.round(18 * scale) + "px Inter, sans-serif";
        ctx.fillText(r.label, W * 0.72, r.y - 18 * scale);
        ctx.fillStyle = "#F2F0F7";
        ctx.font = "600 " + Math.round(52 * scale) + "px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(r.sign.name, W * 0.72, r.y + 24 * scale);
        ctx.fillStyle = "rgba(242,240,247,0.5)";
        ctx.font = "500 " + Math.round(15 * scale) + "px Inter, sans-serif";
        ctx.fillText(r.sign.element + " · " + r.sign.modality, W * 0.72, r.y + 48 * scale);
      });
    } else if (wheelImg) {
      const wheelSize = Math.min(W * 0.65, H * (isStory ? 0.42 : 0.44));
      const wheelX = (W - wheelSize) / 2;
      const wheelY = H * (isStory ? 0.15 : 0.16);
      drawWheelInto(ctx, wheelImg, wheelX, wheelY, wheelSize);
      const rows = [
        { label:"SUN", symbol:"☉", sign: state.result.sun },
        { label:"MOON", symbol:"☽", sign: state.result.moon },
        { label:"RISING", symbol:"ASC", sign: state.result.rising }
      ];
      const startY = wheelY + wheelSize + H * 0.03;
      const rowH = (H - startY - H * 0.06) / rows.length;
      const margin = W * 0.10;
      rows.forEach((r, i) => {
        if (!r.sign) return;
        const y = startY + i * rowH;
        const cardX = margin;
        const cardW = W - margin * 2;
        const cardH = rowH * 0.85;
        ctx.fillStyle = "rgba(255,255,255,0.04)";
        roundRect(ctx, cardX, y, cardW, cardH, 20 * scale);
        ctx.fill();
        ctx.strokeStyle = r.sign.color + "55";
        ctx.lineWidth = 2;
        roundRect(ctx, cardX, y, cardW, cardH, 20 * scale);
        ctx.stroke();
        ctx.textAlign = "left";
        ctx.fillStyle = r.sign.color;
        ctx.font = "400 " + Math.round(cardH * 0.55) + "px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(r.symbol, cardX + 24 * scale, y + cardH * 0.68);
        const tx = cardX + 24 * scale + cardH * 0.7;
        ctx.fillStyle = r.sign.color;
        ctx.font = "700 " + Math.round(cardH * 0.16) + "px Inter, sans-serif";
        ctx.fillText(r.label, tx, y + cardH * 0.35);
        ctx.fillStyle = "#F2F0F7";
        ctx.font = "600 " + Math.round(cardH * 0.42) + "px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(r.sign.name, tx, y + cardH * 0.72);
        ctx.fillStyle = "rgba(242,240,247,0.5)";
        ctx.font = "500 " + Math.round(cardH * 0.13) + "px Inter, sans-serif";
        ctx.fillText(r.sign.element + " · " + r.sign.modality, tx, y + cardH * 0.9);
      });
    } else {
      const rows = [
        { label:"SUN", symbol:"☉", sign: state.result.sun },
        { label:"MOON", symbol:"☽", sign: state.result.moon },
        { label:"RISING", symbol:"ASC", sign: state.result.rising }
      ];
      const startY = H * 0.22;
      const rowH = H * 0.20;
      const margin = 90 * scale;
      const cardW = W - margin * 2;
      rows.forEach((row, i) => {
        if (!row.sign) return;
        const y = startY + i * rowH;
        const h = rowH - 30 * scale;
        ctx.fillStyle = "rgba(255,255,255,0.04)";
        roundRect(ctx, margin, y, cardW, h, 20 * scale);
        ctx.fill();
        ctx.strokeStyle = row.sign.color + "55";
        ctx.lineWidth = 2;
        roundRect(ctx, margin, y, cardW, h, 20 * scale);
        ctx.stroke();
        ctx.textAlign = "left";
        ctx.fillStyle = row.sign.color;
        ctx.font = "400 " + Math.round(84 * scale) + "px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(row.symbol, margin + 40 * scale, y + h * 0.62);
        const tx = margin + 40 * scale + 140 * scale;
        ctx.fillStyle = row.sign.color;
        ctx.font = "700 " + Math.round(22 * scale) + "px Inter, sans-serif";
        ctx.fillText(row.label, tx, y + h * 0.32);
        ctx.fillStyle = "#F2F0F7";
        ctx.font = "600 " + Math.round(66 * scale) + "px 'Cormorant Garamond', Georgia, serif";
        ctx.fillText(row.sign.name, tx, y + h * 0.66);
        ctx.fillStyle = "rgba(242,240,247,0.5)";
        ctx.font = "500 " + Math.round(22 * scale) + "px Inter, sans-serif";
        ctx.fillText(row.sign.element + "  ·  " + row.sign.modality, tx, y + h * 0.86);
      });
    }
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(242,240,247,0.4)";
    ctx.font = "400 " + Math.round(20 * scale) + "px Inter, sans-serif";
    ctx.fillText("Calculated locally with Celestial Big Three", W / 2, H - 40 * scale);
  }
  async function downloadResults(format) {
    if (!state.result) return;
    let wheelImg = null;
    if (format !== "text" && state.result.raw.rising !== null) {
      const svg = document.querySelector(".chart-svg");
      if (svg) {
        try { wheelImg = await svgToImage(svg); }
        catch (e) { console.warn("Could not rasterize wheel:", e); }
      }
    }
    const presets = {
      square: { w: 1080, h: 1080 },
      story:  { w: 1080, h: 1920 },
      wide:   { w: 1920, h: 1080 },
      text:   { w: 1080, h: 640 }
    };
    const preset = presets[format] || presets.square;
    const W = preset.w, H = preset.h;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    drawResultCard(ctx, W, H, format, wheelImg);
    try {
      canvas.toBlob((blob) => {
        if (!blob) { showToast("Could not generate the image.", "error"); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "big-three-" + (format || "square") + "-" + Date.now() + ".png";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        showToast("Result card downloaded!", "success");
      }, "image/png");
    } catch (e) {
      showToast("Download failed in this browser.", "error");
    }
  }
  function downloadSynastryCard(format) {
    if (!state.synastry) return;
    const { result, nameA, nameB } = state.synastry;
    const presets = {
      square: { w: 1080, h: 1080 },
      story:  { w: 1080, h: 1920 },
      wide:   { w: 1920, h: 1080 }
    };
    const preset = presets[format] || presets.square;
    const W = preset.w, H = preset.h;
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext("2d");
    drawBackground(ctx, W, H);
    const scale = Math.min(W, H) / 1080;
    ctx.textAlign = "center";
    ctx.fillStyle = "#F08AC4";
    ctx.font = "600 " + Math.round(26 * scale) + "px Inter, sans-serif";
    ctx.fillText("✦  S Y N A S T R Y  ✦", W / 2, H * 0.10);
    ctx.fillStyle = "#F2F0F7";
    ctx.font = "600 " + Math.round(62 * scale) + "px 'Cormorant Garamond', Georgia, serif";
    ctx.fillText(nameA + "  &  " + nameB, W / 2, H * 0.16);
    ctx.fillStyle = "#E8C170";
    ctx.font = "600 " + Math.round(180 * scale) + "px 'Cormorant Garamond', Georgia, serif";
    ctx.fillText(result.overall + "%", W / 2, H * 0.38);
    ctx.fillStyle = "rgba(242,240,247,0.5)";
    ctx.font = "600 " + Math.round(20 * scale) + "px Inter, sans-serif";
    ctx.fillText("O V E R A L L   C O M P A T I B I L I T Y", W / 2, H * 0.42);
    const catKeys = Object.keys(SYNASTRY_CATEGORIES);
    const barY0 = H * 0.48;
    const rowH = (H * 0.34) / catKeys.length;
    catKeys.forEach((key, i) => {
      const cat = SYNASTRY_CATEGORIES[key];
      const score = result.scores[key];
      const y = barY0 + i * rowH;
      const leftX = W * 0.12;
      const rightX = W * 0.88;
      const barW = rightX - leftX;
      ctx.textAlign = "left";
      ctx.fillStyle = cat.color;
      ctx.font = "700 " + Math.round(22 * scale) + "px Inter, sans-serif";
      ctx.fillText(cat.label.toUpperCase(), leftX, y);
      ctx.textAlign = "right";
      ctx.fillStyle = "#F2F0F7";
      ctx.font = "700 " + Math.round(24 * scale) + "px Inter, sans-serif";
      ctx.fillText(score + "%", rightX, y);
      const trackY = y + 14 * scale;
      const trackH = 10 * scale;
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      roundRect(ctx, leftX, trackY, barW, trackH, trackH / 2);
      ctx.fill();
      const fillW = barW * (score / 100);
      ctx.fillStyle = cat.color;
      roundRect(ctx, leftX, trackY, Math.max(fillW, trackH), trackH, trackH / 2);
      ctx.fill();
    });
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(242,242,247,0.4)";
    ctx.font = "400 " + Math.round(20 * scale) + "px Inter, sans-serif";
    ctx.fillText("Calculated locally with Celestial Big Three", W / 2, H - 60 * scale);
    try {
      canvas.toBlob((blob) => {
        if (!blob) { showToast("Could not generate the image.", "error"); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "synastry-" + (format || "square") + "-" + Date.now() + ".png";
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        showToast("Synastry card downloaded!", "success");
      }, "image/png");
    } catch (e) { showToast("Download failed in this browser.", "error"); }
  }
  function printResults() { window.print(); }

  /* ===================================================================
     10. CALCULATION ORCHESTRATION
     =================================================================== */

  function collectInput() {
    const date = $("#birthDate").value;
    const time = $("#birthTime").value;
    const place = $("#birthPlace").value.trim();
    const unknownTime = $("#unknownTime").checked;
    const timezone = $("#timezone").value;
    const latRaw = $("#manualLat").value.trim();
    const lonRaw = $("#manualLon").value.trim();
    const lat = latRaw === "" ? null : parseFloat(latRaw);
    const lon = lonRaw === "" ? null : parseFloat(lonRaw);
    const validManual = lat !== null && lon !== null && !isNaN(lat) && !isNaN(lon) &&
                        lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
    const houseSystem = $("#houseSystem") ? $("#houseSystem").value : "whole";
    return {
      name: $("#name").value,
      date, time, place, unknownTime, timezone,
      manualLat: validManual ? lat : null,
      manualLon: validManual ? lon : null,
      houseSystem
    };
  }
  function checkDST(input, lat, lon, tz) {
    const prompt = $("#dstPrompt");
    if (!prompt) return true;
    prompt.hidden = true;
    if (input.unknownTime || !input.time) return true;
    const [yy, mm, dd] = input.date.split("-").map(Number);
    const [hh, mi] = input.time.split(":").map(Number);
    const result = detectDSTAmbiguity(yy, mm, dd, hh, mi, tz);
    if (result.type === "ambiguous") {
      prompt.hidden = false;
      prompt.innerHTML =
        '<h4>⚠ Ambiguous birth time — DST fall-back</h4>' +
        '<p>On this date, clocks in <strong>' + tz + '</strong> were set back one hour. ' +
        'The time you entered occurred twice. Which one is your birth time?</p>' +
        '<div class="dst-options">' +
          '<button type="button" class="btn btn-soft" data-offset="' + result.offsets[0] + '">First occurrence (DST, earlier UTC)</button>' +
          '<button type="button" class="btn btn-soft" data-offset="' + result.offsets[1] + '">Second occurrence (standard time, later UTC)</button>' +
        '</div>';
      prompt.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", () => {
          state.forcedDSTOffset = parseFloat(btn.dataset.offset);
          prompt.hidden = true;
          runCalculation(input, false, state.forcedDSTOffset);
        });
      });
      showToast("Please choose which occurrence of the time to use.", "info");
      return false;
    }
    if (result.type === "nonexistent") {
      prompt.hidden = false;
      prompt.innerHTML =
        '<h4>⚠ Invalid birth time — DST spring-forward</h4>' +
        '<p>On this date, clocks in <strong>' + tz + '</strong> jumped forward one hour. ' +
        'The time you entered did not exist locally. You can use the time either side of the gap.</p>' +
        '<div class="dst-options">' +
          '<button type="button" class="btn btn-soft" data-shift="-60">Use 1 hour earlier (before the jump)</button>' +
          '<button type="button" class="btn btn-soft" data-shift="60">Use 1 hour later (after the jump)</button>' +
        '</div>';
      prompt.querySelectorAll("button").forEach((btn) => {
        btn.addEventListener("click", () => {
          const shift = parseInt(btn.dataset.shift, 10);
          let newMin = hh * 60 + mi + shift;
          let newDay = dd, newMonth = mm, newYear = yy;
          while (newMin < 0) {
            newMin += 1440;
            const d = new Date(Date.UTC(newYear, newMonth - 1, newDay - 1));
            newYear = d.getUTCFullYear(); newMonth = d.getUTCMonth() + 1; newDay = d.getUTCDate();
          }
          while (newMin >= 1440) {
            newMin -= 1440;
            const d = new Date(Date.UTC(newYear, newMonth - 1, newDay + 1));
            newYear = d.getUTCFullYear(); newMonth = d.getUTCMonth() + 1; newDay = d.getUTCDate();
          }
          const newTime = String(Math.floor(newMin / 60)).padStart(2, "0") + ":" + String(newMin % 60).padStart(2, "0");
          input.time = newTime;
          input.date = newYear + "-" + String(newMonth).padStart(2, "0") + "-" + String(newDay).padStart(2, "0");
          $("#birthTime").value = newTime;
          $("#birthDate").value = input.date;
          prompt.hidden = true;
          runCalculation(input, false);
        });
      });
      showToast("Please adjust the time to a valid value.", "info");
      return false;
    }
    state.forcedDSTOffset = null;
    return true;
  }
  async function runCalculation(inputOverride, silent, forcedOffset) {
    const submitBtn = $("#submitBtn");
    const submitLabel = submitBtn.querySelector(".btn-label");
    if (!silent) {
      submitBtn.classList.add("is-loading");
      submitLabel.textContent = "Reading the stars...";
    }
    const delay = silent ? 0 : 520;
    setTimeout(async () => {
      try {
        const input = inputOverride || collectInput();
        state.input = input;
        const timeKnown = hasTime(input);
        const placeKnown = hasPlace(input);
        let lat = 0, lon = 0, tz = "UTC";
        if (placeKnown) {
          if (input.manualLat !== null && input.manualLon !== null) {
            lat = input.manualLat;
            lon = input.manualLon;
            tz = input.timezone && input.timezone !== "__auto__" ? input.timezone : "UTC";
          } else {
            let city = null;
            if (state.resolvedCity && normalise(state.resolvedCity.n) === normalise(input.place)) {
              city = state.resolvedCity;
            }
            if (!city) city = findCity(input.place);
            if (!city) {
              const hint = $("#tzHint");
              const prevHint = hint ? hint.textContent : "";
              if (hint) hint.textContent = "Looking up \"" + input.place + "\"…";
              try { city = await findCityAsync(input.place); }
              finally {
                if (hint && city) hint.textContent = "Found: " + city.n + ", " + city.c +
                  " · " + city.lat.toFixed(4) + ", " + city.lon.toFixed(4);
                else if (hint && !city) hint.textContent = prevHint;
              }
            }
            if (!city) {
              setFieldError("birthPlace",
                "Couldn't find that location. Showing Sun & Moon only — add coordinates below for the full chart.");
              showToast("Location not found — showing Sun & Moon only.", "info");
              lat = 0; lon = 0;
              tz = (input.timezone && input.timezone !== "__auto__") ? input.timezone : "UTC";
            } else {
              state.resolvedCity = city;
              lat = city.lat;
              lon = city.lon;
              tz = (input.timezone && input.timezone !== "__auto__") ? input.timezone : city.tz;
            }
          }
        }
        if (timeKnown && placeKnown && typeof forcedOffset !== "number") {
          const proceed = checkDST(input, lat, lon, tz);
          if (!proceed) {
            submitBtn.classList.remove("is-loading");
            submitLabel.textContent = "Reveal My Big Three";
            return;
          }
        }
        const [yy, mm, dd] = input.date.split("-").map(Number);
        const timeStr = timeKnown ? input.time : "12:00";
        const [hh, mi] = timeStr.split(":").map(Number);
        const forced = (typeof forcedOffset === "number") ? forcedOffset : state.forcedDSTOffset;
        const utc = localToUTC(yy, mm, dd, hh, mi, tz, forced);
        const utcDate = new Date(utc.ms);
        const year = utcDate.getUTCFullYear();
        const month = utcDate.getUTCMonth() + 1;
        const day = utcDate.getUTCDate();
        const hourUT = utcDate.getUTCHours() + utcDate.getUTCMinutes() / 60 + utcDate.getUTCSeconds() / 3600;
        const result = calculateChart({
          year, month, day, hourUT,
          latitude: lat, longitude: lon,
          unknownTime: !timeKnown || !placeKnown,
          houseSystem: input.houseSystem || "whole"
        });
        state.result = result;
        state._wheelImg = null;
        safeRender(renderResults, "results");
        safeRender(renderChartWheel, "wheel");
        safeRender(renderPlanetsTable, "planets-table");
        safeRender(renderHousesTable, "houses-table");
        safeRender(renderAspects, "aspects");
        safeRender(renderPatterns, "patterns");
        safeRender(renderElementBalance, "elements");
        safeRender(renderModalityBalance, "modalities");
        safeRender(renderBlend, "blend");
        safeRender(renderDetails, "details");
        safeRender(renderZodiacWheel, "zodiac-wheel");
        $("#natal-chart").hidden = false;
        $("#aspects").hidden = false;
        $("#patterns").hidden = false;
        $("#cosmic-profile").hidden = false;
        $("#sign-details").hidden = false;
        $("#actions").hidden = false;
        $("#synastry").hidden = false;
        $("#celebrities").hidden = false;
        updateURL(input);
        announce("Your signs have been calculated.");
        if (state.challengerInput && !silent) {
          setTimeout(() => {
            const c = state.challengerInput;
            if (!c || !c.date || !c.time || !c.place) return;
            $("#s-name").value = c.name || "Challenger";
            $("#s-birthDate").value = c.date;
            $("#s-birthTime").value = c.time;
            $("#s-birthPlace").value = c.place;
            state.challengerInput = null;
            const fakeEvent = { preventDefault: () => {} };
            handleSynastrySubmit(fakeEvent);
          }, 900);
        }
      } catch (err) {
        console.error(err);
        showToast("Something went wrong during the calculation. Please try again.", "error");
      } finally {
        submitBtn.classList.remove("is-loading");
        submitLabel.textContent = "Reveal My Big Three";
      }
    }, delay);
  }
  function handleFormSubmit(event) {
    event.preventDefault();
    if (!validateForm()) {
      const form = $("#birthForm");
      form.classList.remove("shake");
      void form.offsetWidth;
      form.classList.add("shake");
      showToast("Please check the highlighted fields.", "error");
      const firstError = document.querySelector(".field.has-error input, .field.has-error select");
      if (firstError) firstError.focus();
      return;
    }
    state.forcedDSTOffset = null;
    runCalculation(null, false);
  }
  function resetCalculator() {
    const form = $("#birthForm");
    form.reset();
    $("#manualLat").value = "";
    $("#manualLon").value = "";
    $("#timezone").value = "__auto__";
    $("#unknownTimeNote").hidden = true;
    $("#dstPrompt").hidden = true;
    clearAllErrors();
    $("#results").hidden = true;
    $("#natal-chart").hidden = true;
    $("#aspects").hidden = true;
    $("#patterns").hidden = true;
    $("#cosmic-profile").hidden = true;
    $("#sign-details").hidden = true;
    $("#actions").hidden = true;
    $("#synastry").hidden = true;
    $("#synastryResults").hidden = true;
    $("#celebrities").hidden = true;
    $("#rarityBlock").hidden = true;
    $("#upsellCta").hidden = true;
    $("#taglineCard").hidden = true;
    const synFormReset = $("#synastryForm");
    if (synFormReset) synFormReset.reset();
    state.result = null;
    state.input = null;
    state.activeSignIndex = null;
    state.forcedDSTOffset = null;
    state.synastry = null;
    state.resolvedCity = null;
    state.challengerInput = null;
    state._wheelImg = null;
    state._videoBlob = null;
    state._videoUrl = null;
    state._geoToken = 0;
    state._synGeoToken = 0;
    const info = $("#zodiacInfo");
    if (info) {
      info.innerHTML =
        '<div class="zi-empty">' +
          '<span class="zi-glyph" aria-hidden="true">✧</span>' +
          '<p>Select a sign on the wheel to see its element, modality and meaning.</p>' +
        '</div>';
    }
    const wheel = $("#zodiacWheel");
    if (wheel) wheel.querySelectorAll(".sign-node").forEach((n) => n.classList.remove("is-active", "is-user"));
    try { window.history.replaceState(null, "", window.location.pathname + window.location.hash); } catch (e) {}
    $("#calculator").scrollIntoView({ behavior: "smooth", block: "start" });
    showToast("Form cleared. Ready for a new chart.", "info");
  }
  function loadSample() {
    $("#name").value = "Sample Chart";
    $("#birthDate").value = "1990-06-15";
    $("#birthTime").value = "14:30";
    $("#birthPlace").value = "New York, United States";
    $("#unknownTime").checked = false;
    $("#unknownTimeNote").hidden = true;
    state.resolvedCity = null;
    state.forcedDSTOffset = null;
    runCalculation(null, false);
    showToast("Loading a sample chart…", "info");
  }

  /* ===================================================================
     11. INITIALISATION
     =================================================================== */

  function initStarfield() {
    const canvas = document.getElementById("starfield");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let stars = [];
    let w = 0, h = 0;
    let raf = null;
    let lastFrame = 0;
    let running = true;
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth; h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildStars();
      draw(0);
    }
    function buildStars() {
      const density = Math.min(180, Math.round((w * h) / 16000));
      stars = [];
      for (let i = 0; i < density; i++) {
        stars.push({
          x: Math.random() * w, y: Math.random() * h,
          r: Math.random() * 1.2 + 0.25,
          a: Math.random() * 0.5 + 0.15,
          sp: Math.random() * 0.0012 + 0.0004,
          ph: Math.random() * Math.PI * 2
        });
      }
    }
    function draw(t) {
      if (!running) return;
      if (t - lastFrame < 50 && t !== 0) { raf = requestAnimationFrame(draw); return; }
      lastFrame = t;
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        const alpha = reduceMotion ? s.a : s.a * (0.65 + 0.35 * Math.sin(t * s.sp + s.ph));
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255," + alpha.toFixed(3) + ")";
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    }
    let resizeTimer = null;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 180);
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) { running = false; if (raf) cancelAnimationFrame(raf); raf = null; }
      else if (!running) { running = true; raf = requestAnimationFrame(draw); }
    });
    resize();
  }
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    const btn = $("#themeToggle");
    const icon = $("#themeIcon");
    if (btn) {
      btn.setAttribute("aria-pressed", theme === "light" ? "true" : "false");
      btn.setAttribute("aria-label", theme === "light" ? "Switch to dark theme" : "Switch to light theme");
    }
    if (icon) icon.textContent = theme === "light" ? "☀" : "☾";
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#F6F5FA" : "#0A0B1C");
  }
  function initTheme() {
    const stored = safeGet(STORAGE_KEYS.theme, null);
    const prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
    applyTheme(stored || (prefersLight ? "light" : "dark"));
    const btn = $("#themeToggle");
    if (btn) {
      btn.addEventListener("click", () => {
        const current = document.documentElement.getAttribute("data-theme");
        const next = current === "light" ? "dark" : "light";
        applyTheme(next);
        safeSet(STORAGE_KEYS.theme, next);
      });
    }
  }
  function initAccordion() {
    const accordion = $("#faqAccordion");
    if (!accordion) return;
    accordion.addEventListener("click", (event) => {
      const trigger = event.target.closest(".acc-trigger");
      if (!trigger) return;
      const item = trigger.closest(".acc-item");
      const panel = item.querySelector(".acc-panel");
      const isOpen = item.classList.contains("is-open");
      accordion.querySelectorAll(".acc-item.is-open").forEach((other) => {
        if (other === item) return;
        other.classList.remove("is-open");
        other.querySelector(".acc-trigger").setAttribute("aria-expanded", "false");
        other.querySelector(".acc-panel").hidden = true;
      });
      item.classList.toggle("is-open", !isOpen);
      trigger.setAttribute("aria-expanded", String(!isOpen));
      panel.hidden = isOpen;
    });
  }
  function initHeader() {
    const header = document.querySelector(".site-header");
    if (!header) return;
    let ticking = false;
    function update() {
      header.classList.toggle("is-stuck", window.scrollY > 12);
      ticking = false;
    }
    window.addEventListener("scroll", () => {
      if (!ticking) { requestAnimationFrame(update); ticking = true; }
    }, { passive: true });
    update();
  }
  function initModals() {
    const signModal = $("#signModal");
    const savedModal = $("#savedModal");
    const videoModal = $("#videoModal");
    const shareModal = $("#shareStudioModal");
    if (signModal) {
      $("#signModalClose").addEventListener("click", closeSignModal);
      signModal.addEventListener("click", (e) => { if (e.target === signModal) closeSignModal(); });
    }
    if (savedModal) {
      $("#savedModalClose").addEventListener("click", closeSavedModal);
      savedModal.addEventListener("click", (e) => { if (e.target === savedModal) closeSavedModal(); });
      $("#clearProfilesBtn").addEventListener("click", () => {
        saveProfiles([]);
        renderSavedList();
        showToast("All saved profiles deleted.", "info");
      });
    }
    if (videoModal) {
      const vc = $("#videoModalClose");
      if (vc) vc.addEventListener("click", closeVideoModal);
      videoModal.addEventListener("click", (e) => { if (e.target === videoModal) closeVideoModal(); });
    }
    if (shareModal) {
      const sc = $("#shareStudioClose");
      if (sc) sc.addEventListener("click", closeShareStudio);
      shareModal.addEventListener("click", (e) => { if (e.target === shareModal) closeShareStudio(); });
    }
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (signModal && signModal.hasAttribute("open")) closeSignModal();
      if (savedModal && savedModal.hasAttribute("open")) closeSavedModal();
      if (videoModal && videoModal.hasAttribute("open")) closeVideoModal();
      if (shareModal && shareModal.hasAttribute("open")) closeShareStudio();
    });
  }
  function initTabs() {
    const tabs = document.querySelectorAll(".tab-btn");
    if (!tabs.length) return;
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const target = tab.dataset.tab;
        tabs.forEach((t) => {
          const sel = t.dataset.tab === target;
          t.setAttribute("aria-selected", String(sel));
          const panel = document.getElementById("panel-" + t.dataset.tab);
          if (panel) panel.hidden = !sel;
        });
      });
    });
  }
  function initZodiacWheel() {
    renderZodiacWheel();
    let resizeTimer = null;
    window.addEventListener("resize", () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => {
        const wheel = $("#zodiacWheel");
        if (!wheel) return;
        const size = wheel.clientWidth || 400;
        wheel.style.setProperty("--radius", (size * 0.395) + "px");
      }, 180);
    });
  }
  function initBodyFilter() {
    const filter = $("#bodyFilter");
    if (!filter) return;
    filter.querySelectorAll(".filter-chip").forEach((chip) => {
      chip.addEventListener("click", () => {
        const key = chip.dataset.body;
        state.bodyVisibility[key] = !state.bodyVisibility[key];
        chip.classList.toggle("is-on", state.bodyVisibility[key]);
        if (state.result) {
          safeRender(renderChartWheel, "wheel-filter");
          safeRender(renderPlanetsTable, "planets-filter");
        }
      });
    });
  }
  function initFormEvents() {
    const form = $("#birthForm");
    if (!form) return;
    form.addEventListener("submit", handleFormSubmit);
    $("#birthDate").addEventListener("blur", () => validateBirthDate(true));
    let geoDebounce = null;
    $("#birthPlace").addEventListener("blur", () => {
      const val = $("#birthPlace").value.trim();
      if (!val) return;
      clearTimeout(geoDebounce);
      geoDebounce = setTimeout(async () => {
        const token = ++state._geoToken;
        const local = findCity(val);
        if (local) {
          state.resolvedCity = local;
          const hint = $("#tzHint");
          if (hint) hint.textContent = "Using " + local.n + ", " + local.c +
            " · " + local.lat.toFixed(4) + ", " + local.lon.toFixed(4);
          const tzSelect = $("#timezone");
          if (tzSelect && local.tz) {
            const opt = Array.from(tzSelect.options).find((o) => o.value === local.tz);
            if (opt && tzSelect.value === "__auto__") tzSelect.value = local.tz;
          }
          return;
        }
        const hint = $("#tzHint");
        const prev = hint ? hint.textContent : "";
        if (hint) hint.textContent = "Looking up \"" + val + "\"…";
        const city = await findCityAsync(val);
        if (token !== state._geoToken) return;
        if (city) {
          state.resolvedCity = city;
          setFieldError("birthPlace", "");
          if (hint) hint.textContent = "Found: " + city.n + ", " + city.c +
            " · " + city.lat.toFixed(4) + ", " + city.lon.toFixed(4);
          const tzSelect = $("#timezone");
          if (tzSelect && city.tz) {
            const opt = Array.from(tzSelect.options).find((o) => o.value === city.tz);
            if (opt && tzSelect.value === "__auto__") tzSelect.value = city.tz;
          }
        } else {
          if (hint) hint.textContent = prev;
          setFieldError("birthPlace",
            "Couldn't find that location. Try adding the state or country, or enter coordinates below.");
        }
      }, 300);
    });
    $("#birthDate").addEventListener("input", () => { if ($("#birthDate").value) setFieldError("birthDate", ""); });
    $("#birthPlace").addEventListener("input", () => {
      state.resolvedCity = null;
      if ($("#birthPlace").value.trim()) setFieldError("birthPlace", "");
    });
    const unknownCheck = $("#unknownTime");
    unknownCheck.addEventListener("change", () => {
      const note = $("#unknownTimeNote");
      const timeField = $("#birthTime");
      const field = timeField.closest(".field");
      if (unknownCheck.checked) {
        note.hidden = false;
        timeField.setAttribute("aria-disabled", "true");
        field.style.opacity = "0.5";
      } else {
        note.hidden = true;
        timeField.removeAttribute("aria-disabled");
        field.style.opacity = "";
      }
      setFieldError("birthTime", "");
    });
    const houseSelect = $("#houseSystem");
    if (houseSelect) {
      houseSelect.addEventListener("change", () => {
        if (state.input) {
          state.input.houseSystem = houseSelect.value;
          runCalculation(state.input, true);
        }
      });
    }
    $("#resetBtn").addEventListener("click", resetCalculator);
    $("#sampleBtn").addEventListener("click", loadSample);
    const heroSample = $("#heroSampleBtn");
    if (heroSample) heroSample.addEventListener("click", () => {
      document.querySelector("#calculator").scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(loadSample, 300);
    });
    $("#copyBtn").addEventListener("click", copyResults);
    $("#copyLinkBtn").addEventListener("click", copyShareLink);
    $("#shareBtn").addEventListener("click", shareResults);
    $("#downloadBtn").addEventListener("click", () => downloadResults($("#downloadFormat").value));
    $("#printBtn").addEventListener("click", printResults);
    $("#saveProfileBtn").addEventListener("click", saveCurrentProfile);
    $("#startOverBtn").addEventListener("click", resetCalculator);
    $("#savedBtn").addEventListener("click", openSavedModal);
    const upsellBtn = $("#upsellBtn");
    if (upsellBtn) {
      upsellBtn.addEventListener("click", () => {
        document.querySelector("#calculator").scrollIntoView({ behavior: "smooth", block: "start" });
        setTimeout(() => {
          if (!hasTime(state.input)) $("#birthTime").focus();
          else if (!hasPlace(state.input)) $("#birthPlace").focus();
        }, 400);
      });
    }
    const synForm = $("#synastryForm");
    if (synForm) synForm.addEventListener("submit", handleSynastrySubmit);
    const synReset = $("#synastryResetBtn");
    if (synReset) synReset.addEventListener("click", resetSynastry);
    const synDownload = $("#synDownloadBtn");
    if (synDownload) synDownload.addEventListener("click", () => downloadSynastryCard($("#synDownloadFormat").value));
    const synCopy = $("#synCopyBtn");
    if (synCopy) synCopy.addEventListener("click", copySynastry);
    const synShare = $("#synShareBtn");
    if (synShare) synShare.addEventListener("click", shareSynastry);
    const synStart = $("#synStartOverBtn");
    if (synStart) synStart.addEventListener("click", resetSynastry);
    $("#clearDataBtn").addEventListener("click", () => {
      try {
        localStorage.removeItem(STORAGE_KEYS.profiles);
        localStorage.removeItem(GEO_CACHE_KEY);
      } catch (e) {}
      showToast("All locally saved data has been cleared.", "success");
    });
    const copyTagBtn = $("#copyTaglineBtn");
    if (copyTagBtn) copyTagBtn.addEventListener("click", copyTagline);
    const challengeActBtn = $("#challengeBtn");
    if (challengeActBtn) challengeActBtn.addEventListener("click", triggerChallenge);
    const makeVideoBtn = $("#makeVideoBtn");
    if (makeVideoBtn) makeVideoBtn.addEventListener("click", openVideoModal);
    const recordBtn = $("#recordVideoBtn");
    if (recordBtn) recordBtn.addEventListener("click", recordVideo);
    const dlVideoBtn = $("#downloadVideoBtn");
    if (dlVideoBtn) dlVideoBtn.addEventListener("click", downloadVideo);
    const dismissChallenge = $("#challengeDismiss");
    if (dismissChallenge) dismissChallenge.addEventListener("click", () => {
      const banner = $("#challengeBanner");
      if (banner) banner.hidden = true;
      const url = new URL(window.location.href);
      url.searchParams.delete("challenge");
      window.history.replaceState(null, "", url.toString());
    });
    wireShareStudio();
    document.querySelectorAll('a[href^="#"]').forEach((link) => {
      link.addEventListener("click", (e) => {
        const id = link.getAttribute("href");
        if (!id || id === "#") return;
        if (id.startsWith("#/")) return;
        const target = document.querySelector(id);
        if (!target) return;
        e.preventDefault();
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }
  function initializeApp() {
    populateCityList();
    populateTimezoneSelect();
    const dateInput = $("#birthDate");
    if (dateInput) {
      const today = new Date();
      const yyyy = today.getFullYear();
      const mm = String(today.getMonth() + 1).padStart(2, "0");
      const dd = String(today.getDate()).padStart(2, "0");
      dateInput.max = yyyy + "-" + mm + "-" + dd;
      dateInput.min = "1600-01-01";
    }
    const synDate = $("#s-birthDate");
    if (synDate) {
      const today = new Date();
      const yyyy = today.getFullYear();
      const mm = String(today.getMonth() + 1).padStart(2, "0");
      const dd = String(today.getDate()).padStart(2, "0");
      synDate.max = yyyy + "-" + mm + "-" + dd;
      synDate.min = "1600-01-01";
    }
    const engineNote = $("#engineNote");
    if (engineNote) {
      engineNote.textContent = "Real astronomical calculations · Retrograde-aware · Historical DST · Nothing sent to a server.";
      engineNote.classList.remove("is-demo");
    }
    initTheme();
    initStarfield();
    initHeader();
    initAccordion();
    initModals();
    initTabs();
    initBodyFilter();
    initZodiacWheel();
    initFormEvents();
    const tzSelect = $("#timezone");
    if (tzSelect) tzSelect.value = "__auto__";
    try {
      calculateChart({
        year: 2000, month: 1, day: 1, hourUT: 12,
        latitude: 0, longitude: 0, unknownTime: false, houseSystem: "whole"
      });
    } catch (e) {
      console.error("Astronomy engine self-test failed:", e);
      if (engineNote) {
        engineNote.textContent = "Astronomy engine could not initialise. Results may be unavailable.";
        engineNote.classList.add("is-demo");
      }
    }
    window.addEventListener("hashchange", handleHashRoute);
    handleHashRoute();
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get("challenge") === "1" && urlParams.get("d")) {
      const challengerName = urlParams.get("n") || "";
      const challengerDate = urlParams.get("d");
      const challengerTime = urlParams.get("t") || "";
      const challengerPlace = urlParams.get("c") || "";
      state.challengerInput = {
        name: challengerName,
        date: challengerDate,
        time: challengerTime,
        place: challengerPlace,
        timezone: urlParams.get("tz") || "__auto__",
        manualLat: urlParams.has("lat") ? parseFloat(urlParams.get("lat")) : null,
        manualLon: urlParams.has("lon") ? parseFloat(urlParams.get("lon")) : null,
        unknownTime: !challengerTime,
        houseSystem: "whole"
      };
      $("#name").value = "";
      $("#birthDate").value = "";
      $("#birthTime").value = "";
      $("#birthPlace").value = "";
      $("#unknownTime").checked = false;
      setTimeout(() => showChallengeBanner(challengerName), 400);
      return;
    }
    const urlState = decodeState();
    if (urlState && urlState.date) {
      $("#name").value = urlState.name;
      $("#birthDate").value = urlState.date;
      $("#birthTime").value = urlState.time;
      $("#birthPlace").value = urlState.place;
      $("#unknownTime").checked = urlState.unknownTime;
      $("#unknownTimeNote").hidden = !urlState.unknownTime;
      if (urlState.manualLat !== null) $("#manualLat").value = urlState.manualLat;
      if (urlState.manualLon !== null) $("#manualLon").value = urlState.manualLon;
      if (urlState.timezone && urlState.timezone !== "__auto__") {
        const opt = Array.from(tzSelect.options).find((o) => o.value === urlState.timezone);
        if (opt) tzSelect.value = urlState.timezone;
      }
      const hs = $("#houseSystem");
      if (hs && urlState.houseSystem) hs.value = urlState.houseSystem;
      setTimeout(() => {
        const input = collectInput();
        runCalculation(input, true);
      }, 120);
    }
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeApp);
  } else {
    initializeApp();
  }

})();
