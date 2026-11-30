/* =====================================================================
   Celestial Big Three — tools.js
   Standalone calculators for the dedicated tool pages:
     data-tool="sun"        /sun-sign-calculator
     data-tool="moon"       /moon-sign-calculator
     data-tool="rising"     /rising-sign-calculator
     data-tool="birth"      /birth-chart-calculator
     data-tool="aspects"    /aspects-calculator
     data-tool="synastry"   /synastry-calculator
     data-tool="celebrity"  /celebrity-match

   Depends on astro-core.js (engine, cities, synastry scoring, celebrity
   database) and page.js (theme, header, starfield, accordion).
   Everything runs locally in the browser; nothing is sent to a server.
   ===================================================================== */
(function () {
  "use strict";

  var TOOL = document.body.getAttribute("data-tool") || "";
  if (!TOOL) return;

  /* ---------------------------------------------------------- helpers */

  function $(sel) { return document.querySelector(sel); }
  function byId(id) { return document.getElementById(id); }

  function esc(text) {
    return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  function fmtDeg(deg) {
    var d = Math.floor(deg);
    var m = Math.round((deg - d) * 60);
    if (m === 60) { d += 1; m = 0; }
    return d + "° " + (m < 10 ? "0" : "") + m + "′";
  }

  function fmtOrb(orb) { return orb.toFixed(1) + "°"; }

  function signChip(sign, label) {
    return '<span class="t-chip" style="border-color:' + sign.color + '55">' +
      '<span aria-hidden="true" style="color:' + sign.color + '">' + sign.symbol + "</span> " +
      (label ? esc(label) + " in " : "") + "<strong>" + esc(sign.name) + "</strong></span>";
  }

  function appLink(date, time, city, unknownTime) {
    var p = new URLSearchParams();
    p.set("d", date);
    if (unknownTime) p.set("u", "1");
    else if (time) p.set("t", time);
    if (city) p.set("c", city);
    return "/?" + p.toString();
  }

  /* Parse "YYYY-MM-DD" + "HH:MM" safely; returns null when invalid. */
  function parseDate(dateStr) {
    if (!dateStr) return null;
    var parts = dateStr.split("-").map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return null;
    var probe = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    if (isNaN(probe.getTime()) || probe.getUTCFullYear() !== parts[0]) return null;
    var today = new Date();
    if (parts[0] < 1600 || parts[0] > today.getFullYear()) return null;
    return { y: parts[0], mo: parts[1], d: parts[2] };
  }

  function parseTime(timeStr) {
    if (!timeStr) return { h: 12, mi: 0, assumed: true };
    var parts = timeStr.split(":").map(Number);
    if (parts.length < 2 || isNaN(parts[0]) || isNaN(parts[1])) return null;
    if (parts[0] < 0 || parts[0] > 23 || parts[1] < 0 || parts[1] > 59) return null;
    return { h: parts[0], mi: parts[1], assumed: false };
  }

  /* Local wall time + zone -> UTC epoch, with DST-transition detection. */
  function toUTC(date, time, tz) {
    var guess = Date.UTC(date.y, date.mo - 1, date.d, time.h, time.mi);
    var res = localToUTC(date.y, date.mo, date.d, time.h, time.mi, tz, null);
    var dst = detectDSTAmbiguity(date.y, date.mo, date.d, time.h, time.mi, tz);
    return { ms: res.ms, offsetHours: res.offsetHours, dst: dst };
  }

  function utcParts(ms) {
    var dt = new Date(ms);
    return {
      y: dt.getUTCFullYear(),
      mo: dt.getUTCMonth() + 1,
      d: dt.getUTCDate(),
      hourUT: dt.getUTCHours() + dt.getUTCMinutes() / 60
    };
  }

  function jdFromMs(ms) { return ms / 86400000 + 2440587.5; }

  function offsetLabel(offsetHours) {
    var sign = offsetHours >= 0 ? "+" : "−";
    var abs = Math.abs(offsetHours);
    var h = Math.floor(abs);
    var m = Math.round((abs - h) * 60);
    return "UTC" + sign + h + (m ? ":" + (m < 10 ? "0" : "") + m : "");
  }

  function dstNote(dst, offsetHours) {
    if (!dst) return "";
    if (dst.type === "ambiguous") {
      return "Your birth time falls inside a daylight-saving transition (" +
        offsetLabel(dst.offsets[0]) + " or " + offsetLabel(dst.offsets[1]) +
        " both existed that night). This result used " + offsetLabel(offsetHours) +
        " — if your family remembers the clocks changing, double-check with the full calculator.";
    }
    if (dst.type === "nonexistent") {
      return "Your birth time falls in the spring-forward gap that never legally existed (" +
        offsetLabel(dst.before) + " → " + offsetLabel(dst.after) + "). The nearest valid offset (" +
        offsetLabel(offsetHours) + ") was used; recheck your birth certificate time.";
    }
    return "";
  }

  /* ------------------------------------------------- shared form logic */

  function fillCityDatalists() {
    var lists = document.querySelectorAll("datalist.t-cities");
    for (var i = 0; i < lists.length; i++) {
      var frag = document.createDocumentFragment();
      for (var j = 0; j < CITIES.length; j++) {
        var opt = document.createElement("option");
        opt.value = CITIES[j].n + ", " + CITIES[j].c;
        frag.appendChild(opt);
      }
      lists[i].appendChild(frag);
    }
  }

  function fillSignSelects() {
    var sels = document.querySelectorAll("select.t-signs");
    for (var i = 0; i < sels.length; i++) {
      var sel = sels[i];
      var allowAny = sel.getAttribute("data-any") === "1";
      if (allowAny) {
        var any = document.createElement("option");
        any.value = ""; any.textContent = "— Any —";
        sel.appendChild(any);
      }
      for (var j = 0; j < SIGNS.length; j++) {
        var opt = document.createElement("option");
        opt.value = SIGNS[j].name;
        opt.textContent = SIGNS[j].symbol + " " + SIGNS[j].name;
        sel.appendChild(opt);
      }
    }
  }

  function setBusy(form, busy) {
    var btn = form.querySelector('button[type="submit"]');
    if (!btn) return;
    btn.disabled = busy;
    btn.classList.toggle("is-loading", busy);
  }

  function showStatus(el, html, isError) {
    if (!el) return;
    el.hidden = false;
    el.classList.toggle("t-status--error", !!isError);
    el.innerHTML = html;
  }

  function clearStatus(el) {
    if (!el) { return; }
    el.hidden = true;
    el.innerHTML = "";
  }

  function revealResult(container) {
    if (!container) return;
    container.hidden = false;
    try { container.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (e) {}
  }

  /* Read the standard birth-detail fields of a prefixed form block. */
  function readBirthFields(prefix) {
    var date = parseDate(byId(prefix + "-date") ? byId(prefix + "-date").value.trim() : "");
    if (!date) return { error: "Please enter a valid birth date (1600 onward)." };
    var time = parseTime(byId(prefix + "-time") ? byId(prefix + "-time").value.trim() : "");
    if (!time) return { error: "Please enter a valid birth time." };
    var unknownEl = byId(prefix + "-unknown");
    var unknown = !!(unknownEl && unknownEl.checked);
    var cityQuery = byId(prefix + "-city") ? byId(prefix + "-city").value.trim() : "";
    return { date: date, time: time, unknown: unknown, cityQuery: cityQuery };
  }

  /* Resolve city -> {chart, utc, city, warnings[]}. Errors surface via .catch. */
  function buildChart(fields, requireTime) {
    return findCityAsync(fields.cityQuery, null).then(function (city) {
      if (!city) {
        throw new Error(
          "Couldn't find “" + esc(fields.cityQuery) + "”. Try a larger nearby city — " +
          'the <a href="/birth-chart-calculator">full calculator</a> also accepts manual coordinates.'
        );
      }
      if (requireTime && (fields.unknown || fields.time.assumed)) {
        throw new Error("A birth time is required for this calculation — the Rising sign changes roughly every two hours.");
      }
      var utc = toUTC(fields.date, fields.unknown ? { h: 12, mi: 0, assumed: true } : fields.time, city.tz);
      var p = utcParts(utc.ms);
      var chart = calculateChart({
        year: p.y, month: p.mo, day: p.d, hourUT: p.hourUT,
        latitude: city.lat, longitude: city.lon,
        unknownTime: fields.unknown, houseSystem: "whole"
      });
      var warnings = [];
      var dn = dstNote(utc.dst, utc.offsetHours);
      if (dn) warnings.push(dn);
      if (fields.time.assumed && !fields.unknown) {
        warnings.push("No birth time entered — 12:00 noon was assumed. The Moon moves about one degree every two hours, so treat this as approximate.");
      }
      return { chart: chart, utc: utc, city: city, warnings: warnings, unknown: fields.unknown };
    });
  }

  function warningsHtml(warnings) {
    if (!warnings || !warnings.length) return "";
    return '<div class="t-warn">' + warnings.map(function (w) {
      return "<p>" + w + "</p>";
    }).join("") + "</div>";
  }

  var ASPECT_BLURBS = {
    Conjunction: "Two energies fused into one channel — intense, concentrated, all-or-nothing.",
    Sextile: "An easy opportunity in the chart — it pays off the moment you actively use it.",
    Square: "Productive friction — the internal tension that eventually becomes your engine.",
    Trine: "A natural flow — talent that arrives without effort and should not be taken for granted.",
    Opposition: "A see-saw — two poles pulling at each other, balanced through awareness rather than victory."
  };

  function deepLinkButtons(fields, city) {
    var link = appLink(
      fields.date.y + "-" + String(fields.date.mo).padStart(2, "0") + "-" + String(fields.date.d).padStart(2, "0"),
      fields.unknown ? "" : (fields.time.assumed ? "" : String(fields.time.h).padStart(2, "0") + ":" + String(fields.time.mi).padStart(2, "0")),
      city.n + ", " + city.c,
      fields.unknown
    );
    return '<div class="t-actions">' +
      '<a class="btn btn-primary" href="' + link + '">Open my interactive chart</a>' +
      '<a class="btn btn-ghost" href="/learn/how-to-read-your-birth-chart/">Learn to read it</a>' +
      "</div>";
  }

  /* ----------------------------------------------------------- tools */

  function runSun() {
    var form = $("#t-form"), result = $("#tc-result"), status = $("#tc-status");
    var fields = readBirthFields("tc");
    if (fields.error) { showStatus(status, esc(fields.error), true); result.hidden = true; return; }
    setBusy(form, true);
    clearStatus(status);
    var noonGuess = Date.UTC(fields.date.y, fields.date.mo - 1, fields.date.d, 12);
    var jdNoon = jdFromMs(noonGuess);
    var lon = sunLongitude(jdNoon);
    var sign = SIGNS[Math.floor(lon / 30)];
    /* Cusp window: the widest plausible range of local midnights for this
       calendar date (UTC-12 .. UTC+14). If the Sun crosses a boundary
       inside it, the birth hour really matters. */
    var jdA = jdFromMs(Date.UTC(fields.date.y, fields.date.mo - 1, fields.date.d) - 14 * 3600000);
    var jdB = jdFromMs(Date.UTC(fields.date.y, fields.date.mo - 1, fields.date.d) + 36 * 3600000);
    var signA = SIGNS[Math.floor(sunLongitude(jdA) / 30)];
    var signB = SIGNS[Math.floor(sunLongitude(jdB) / 30)];
    var cusp = signA.name !== signB.name;
    var html =
      '<div class="t-result-card">' +
      '<p class="t-result-label">Your Sun sign</p>' +
      '<p class="t-result-sign" style="color:' + sign.color + '"><span aria-hidden="true">' + sign.symbol + "</span> " + esc(sign.name) + "</p>" +
      '<p class="t-result-meta">≈ ' + fmtDeg(lon % 30) + " of " + esc(sign.name) +
      " · " + esc(sign.element) + " " + esc(sign.modality) + " · ruled by " + esc(sign.ruler) + "</p>" +
      (cusp
        ? '<div class="t-warn"><p>You were born on a <strong>cusp day</strong>: the Sun changed signs during ' +
          esc(signA.name) + " → " + esc(signB.name) + ". The degree above assumes noon local time; " +
          "your birth hour decides which side you fall on. Use the full calculator for certainty.</p></div>"
        : "") +
      "<h3>What a " + esc(sign.name) + " Sun describes</h3>" +
      "<p>" + esc(sign.sun) + "</p>" +
      "<p>" + esc(sign.desc) + "</p>" +
      '<p class="t-fineprint">The Sun needs only your birth date — but a cusp birthday, the exact degree and the rest of the chart need more. ' +
      'The <a href="/#calculator">full calculator</a> computes all of it to a hundredth of a degree.</p>' +
      "</div>";
    result.innerHTML = html;
    revealResult(result);
    setBusy(form, false);
  }

  function runMoonRising(kind) {
    var form = $("#t-form"), result = $("#tc-result"), status = $("#tc-status");
    var fields = readBirthFields("tc");
    if (fields.error) { showStatus(status, esc(fields.error), true); result.hidden = true; return; }
    if (kind === "rising" && !fields.cityQuery) {
      showStatus(status, "Please enter your birth city — the Rising sign depends on your exact coordinates.", true);
      return;
    }
    setBusy(form, true);
    clearStatus(status);
    buildChart(fields, kind === "rising").then(function (ctx) {
      var chart = ctx.chart;
      var sign, lon, reading, label;
      if (kind === "moon") {
        lon = chart.raw.moon;
        sign = SIGNS[Math.floor(lon / 30)];
        label = "Your Moon sign";
        reading = sign.moon;
        if (!ctx.unknown && !fields.time.assumed) {
          var moonA = moonFull(jdFromMs(ctx.utc.ms - 6 * 3600000)).lon;
          var moonB = moonFull(jdFromMs(ctx.utc.ms + 6 * 3600000)).lon;
          if (SIGNS[Math.floor(moonA / 30)].name !== SIGNS[Math.floor(moonB / 30)].name) {
            ctx.warnings.push("The Moon changed signs within ±6 hours of your birth time — your exact minute matters here. Verify with the full calculator.");
          }
        }
        if (ctx.unknown) {
          var midnightUTC = Date.UTC(fields.date.y, fields.date.mo - 1, fields.date.d) - ctx.utc.offsetHours * 3600000;
          var mStart = moonFull(jdFromMs(midnightUTC)).lon;
          var mEnd = moonFull(jdFromMs(midnightUTC + 86400000)).lon;
          if (SIGNS[Math.floor(mStart / 30)].name !== SIGNS[Math.floor(mEnd / 30)].name) {
            ctx.warnings.push("The Moon changed signs during your birth date (from " +
              SIGNS[Math.floor(mStart / 30)].name + " to " + SIGNS[Math.floor(mEnd / 30)].name +
              ") — the noon assumption cannot tell you which side you were born on. Enter your birth time for a definitive answer.");
          }
        }
      } else {
        lon = chart.raw.rising;
        sign = SIGNS[Math.floor(lon / 30)];
        label = "Your Rising sign (Ascendant)";
        reading = sign.rising;
      }
      var html =
        '<div class="t-result-card">' +
        '<p class="t-result-label">' + label + "</p>" +
        '<p class="t-result-sign" style="color:' + sign.color + '"><span aria-hidden="true">' + sign.symbol + "</span> " + esc(sign.name) + "</p>" +
        '<p class="t-result-meta">' + fmtDeg((kind === "moon" ? chart.raw.moon : chart.raw.rising) % 30) + " of " + esc(sign.name) +
        " · " + esc(sign.element) + " " + esc(sign.modality) + "</p>" +
        (kind === "rising"
          ? '<p class="t-fineprint">Computed for ' + esc(ctx.city.n + ", " + ctx.city.c) + " (" + offsetLabel(ctx.utc.offsetHours) + " applied).</p>"
          : "") +
        warningsHtml(ctx.warnings) +
        "<h3>What this placement describes</h3>" +
        "<p>" + esc(reading) + "</p>" +
        "<p>" + esc(sign.emotional) + "</p>" +
        (kind === "rising"
          ? "<p>" + esc(sign.social) + "</p>"
          : "") +
        deepLinkButtons(fields, ctx.city) +
        "</div>";
      result.innerHTML = html;
      revealResult(result);
      setBusy(form, false);
    }).catch(function (err) {
      showStatus(status, err && err.message ? String(err.message) : "Something went wrong — please try again.", true);
      result.hidden = true;
      setBusy(form, false);
    });
  }

  function planetRows(chart) {
    var rows = chart.planets.map(function (p) {
      return "<tr>" +
        '<td><span aria-hidden="true" style="color:' + p.color + '">' + p.glyph + "</span> " + esc(p.name) + "</td>" +
        "<td>" + esc(p.sign.name) + "</td>" +
        "<td>" + fmtDeg(p.degree) + "</td>" +
        (chart.cusps ? "<td>" + (p.house || "—") + "</td>" : "") +
        "<td>" + (p.retrograde ? '<span class="t-retro">Rx</span>' : "—") + "</td>" +
        "</tr>";
    });
    var head = "<tr><th scope=\"col\">Body</th><th scope=\"col\">Sign</th><th scope=\"col\">Degree</th>" +
      (chart.cusps ? '<th scope="col">House</th>' : "") + '<th scope="col">Motion</th></tr>';
    return "<table class=\"data-table t-table\"><thead>" + head + "</thead><tbody>" + rows.join("") + "</tbody></table>";
  }

  function runBirthChart() {
    var form = $("#t-form"), result = $("#tc-result"), status = $("#tc-status");
    var fields = readBirthFields("tc");
    if (fields.error) { showStatus(status, esc(fields.error), true); result.hidden = true; return; }
    setBusy(form, true);
    clearStatus(status);
    buildChart(fields, status, false).then(function (ctx) {
      var chart = ctx.chart;
      var bigThree = "<div class=\"t-bignthree\">" +
        signChip(chart.sun, "Sun") +
        signChip(chart.moon, "Moon") +
        (chart.rising ? signChip(chart.rising, "Rising") : '<span class="t-chip t-chip--muted">Rising needs a birth time</span>') +
        "</div>";
      var aspectCount = chart.aspects.length;
      var patternCount = chart.patterns.length;
      var html =
        '<div class="t-result-card">' +
        '<p class="t-result-label">Your natal chart' +
        (ctx.unknown ? " (no birth time — no Rising sign or houses)" : "") + "</p>" +
        bigThree +
        warningsHtml(ctx.warnings) +
        "<h3>Planetary positions</h3>" +
        planetRows(chart) +
        '<p class="t-fineprint">' + aspectCount + " aspect" + (aspectCount === 1 ? "" : "s") + " and " +
        patternCount + " chart pattern" + (patternCount === 1 ? "" : "s") + " detected" +
        (chart.cusps ? " · whole-sign houses (the interactive wheel can switch systems)" : "") + ".</p>" +
        '<div class="t-actions">' +
        '<a class="btn btn-primary" href="' + appLink(
          fields.date.y + "-" + String(fields.date.mo).padStart(2, "0") + "-" + String(fields.date.d).padStart(2, "0"),
          fields.unknown ? "" : (fields.time.assumed ? "" : String(fields.time.h).padStart(2, "0") + ":" + String(fields.time.mi).padStart(2, "0")),
          ctx.city.n + ", " + ctx.city.c,
          ctx.unknown) + '">Open the interactive chart wheel</a>' +
        '<a class="btn btn-ghost" href="/aspects-calculator">List my aspects</a>' +
        "</div>" +
        "</div>";
      result.innerHTML = html;
      revealResult(result);
      setBusy(form, false);
    }).catch(function (err) {
      showStatus(status, err && err.message ? String(err.message) : "Something went wrong — please try again.", true);
      result.hidden = true;
      setBusy(form, false);
    });
  }

  function runAspects() {
    var form = $("#t-form"), result = $("#tc-result"), status = $("#tc-status");
    var fields = readBirthFields("tc");
    if (fields.error) { showStatus(status, esc(fields.error), true); result.hidden = true; return; }
    setBusy(form, true);
    clearStatus(status);
    buildChart(fields, status, false).then(function (ctx) {
      var aspects = ctx.chart.aspects.slice().sort(function (a, b) { return a.orb - b.orb; });
      var counts = {};
      for (var i = 0; i < aspects.length; i++) {
        counts[aspects[i].aspect] = (counts[aspects[i].aspect] || 0) + 1;
      }
      var summary = Object.keys(counts).map(function (k) {
        return '<span class="t-chip">' + esc(k) + " × " + counts[k] + "</span>";
      }).join(" ");
      var rows = aspects.map(function (a) {
        return "<tr>" +
          '<td><span aria-hidden="true" style="color:' + a.color + '">' + a.symbol + "</span></td>" +
          "<td>" + esc(a.a) + " " + esc(a.aspect.toLowerCase()) + " " + esc(a.b) + "</td>" +
          "<td>" + esc(a.aspect) + "</td>" +
          "<td>" + fmtOrb(a.orb) + "</td>" +
          "</tr>";
      }).join("");
      var html =
        '<div class="t-result-card">' +
        '<p class="t-result-label">Aspects in your chart</p>' +
        '<div class="t-bignthree">' + summary + "</div>" +
        warningsHtml(ctx.warnings) +
        (aspects.length
          ? '<table class="data-table t-table"><thead><tr><th scope="col"></th><th scope="col">Pair</th><th scope="col">Aspect</th><th scope="col">Orb</th></tr></thead><tbody>' + rows + "</tbody></table>"
          : "<p>No major aspects within standard orbs — a chart with wide open skies. Loose aspects (beyond 8°) are still part of your story; the full chart wheel reads them visually.</p>") +
        "<h3>How to read each aspect</h3>" +
        "<dl class=\"t-defs\">" +
        Object.keys(ASPECT_BLURBS).map(function (k) {
          var asp = ASPECTS.filter(function (x) { return x.name === k; })[0];
          return '<div><dt><span aria-hidden="true" style="color:' + asp.color + '">' + asp.symbol + "</span> " + k + "</dt><dd>" + ASPECT_BLURBS[k] + "</dd></div>";
        }).join("") +
        "</dl>" +
        deepLinkButtons(fields, ctx.city) +
        "</div>";
      result.innerHTML = html;
      revealResult(result);
      setBusy(form, false);
    }).catch(function (err) {
      showStatus(status, err && err.message ? String(err.message) : "Something went wrong — please try again.", true);
      result.hidden = true;
      setBusy(form, false);
    });
  }

  function runSynastry() {
    var form = $("#ts-form"), result = $("#ts-result"), status = $("#ts-status");
    var fa = readBirthFields("ta");
    var fb = readBirthFields("tb");
    if (fa.error) { showStatus(status, "Person 1: " + esc(fa.error), true); result.hidden = true; return; }
    if (fb.error) { showStatus(status, "Person 2: " + esc(fb.error), true); result.hidden = true; return; }
    setBusy(form, true);
    clearStatus(status);
    var jobs = [buildChart(fa, false), buildChart(fb, false)];
    Promise.all(jobs).then(function (ctxs) {
      var A = ctxs[0], B = ctxs[1];
      var resultObj = overallSynastry(A.chart, B.chart);
      var warnings = A.warnings.concat(B.warnings.map(function (w) { return "Person 2: " + w; }));
      var bars = Object.keys(SYNASTRY_CATEGORIES).map(function (key) {
        var cat = SYNASTRY_CATEGORIES[key];
        var score = resultObj.scores[key];
        return '<div class="t-score">' +
          '<div class="t-score-head"><span>' + esc(cat.label) + "</span><strong>" + score + "</strong></div>" +
          '<div class="t-score-bar"><div class="t-score-fill" style="width:' + score + "%;background:" + cat.color + '"></div></div>' +
          "</div>";
      }).join("");
      var aspectLine = function (a) {
        return planetDisplayName(a.a) + " " + a.aspect.toLowerCase() + " " + planetDisplayName(a.b);
      };
      var strongList = resultObj.strong.map(function (a) {
        return "<li><strong>" + esc(aspectLine(a)) + "</strong> (" + fmtOrb(a.orb) + ") — " +
          esc(aspectReading(a.a, a.b, a.aspect, true)) + "</li>";
      }).join("");
      var growthList = resultObj.growth.map(function (a) {
        return "<li><strong>" + esc(aspectLine(a)) + "</strong> (" + fmtOrb(a.orb) + ") — " +
          esc(aspectReading(a.a, a.b, a.aspect, false)) + "</li>";
      }).join("");
      var tone = resultObj.overall >= 70 ? "#65E6A5" : resultObj.overall >= 45 ? "#F5C76B" : "#FF6B81";
      var html =
        '<div class="t-result-card">' +
        '<p class="t-result-label">' + esc(A.city.n) + " chart ✦ " + esc(B.city.n) + " chart</p>" +
        '<p class="t-result-score" style="color:' + tone + '">' + resultObj.overall + "<span>/100</span></p>" +
        "<p class=\"t-result-meta\">" + esc(A.chart.sun.name + " Sun · " + A.chart.moon.name + " Moon") +
        " &nbsp;vs&nbsp; " + esc(B.chart.sun.name + " Sun · " + B.chart.moon.name + " Moon") + "</p>" +
        bars +
        "<h3>What the score means</h3><p>" + esc(describeOverall(resultObj.overall)) + "</p>" +
        warningsHtml(warnings) +
        (strongList ? "<h3>Strongest connections</h3><ul class=\"t-list\">" + strongList + "</ul>" : "") +
        (growthList ? "<h3>Growth edges</h3><ul class=\"t-list\">" + growthList + "</ul>" : "") +
        '<p class="t-fineprint">Scores weight the planet pairs astrologers watch most — Sun-Moon, Venus-Mars, Moon-Saturn — with tighter orbs counting more. ' +
        "It is a conversation starter, never a verdict.</p>" +
        '<div class="t-actions">' +
        '<a class="btn btn-primary" href="/#synastry">Open the interactive synastry studio</a>' +
        '<a class="btn btn-ghost" href="/learn/big-three-compatibility/">Read the compatibility guide</a>' +
        "</div>" +
        "</div>";
      result.innerHTML = html;
      revealResult(result);
      setBusy(form, false);
    }).catch(function (err) {
      showStatus(status, err && err.message ? String(err.message) : "Something went wrong — please try again.", true);
      result.hidden = true;
      setBusy(form, false);
    });
  }

  function runCelebrity() {
    var form = $("#tc-form"), result = $("#tc-result");
    var sun = byId("tc-sun").value, moon = byId("tc-moon").value, rising = byId("tc-rising").value;
    if (!sun || !moon) {
      result.innerHTML = '<div class="t-warn"><p>Pick a Sun sign and a Moon sign (Rising is optional) to see your matches.</p></div>';
      result.hidden = false;
      return;
    }
    var matches = findCelebrityMatches(sun, moon, rising || null, 8);
    var rarity = computeRarity({
      sun: { name: sun }, moon: { name: moon },
      rising: rising ? { name: rising } : null
    });
    var quality = { 3: "near-identical Big Three", 2: "two placements shared" };
    var cards = matches.map(function (m) {
      var c = m.celeb;
      var chips = [];
      if (c.sun === sun) chips.push("Sun " + c.sun);
      if (c.moon === moon) chips.push("Moon " + c.moon);
      if (rising && c.rising === rising) chips.push("Rising " + c.rising);
      return '<article class="t-match-card">' +
        '<div><h3>' + esc(c.name) + "</h3><p>" + esc(c.note) + "</p></div>" +
        '<div class="t-match-meta"><div class="t-chips">' + chips.map(function (x) {
          return '<span class="t-chip">' + esc(x) + "</span>";
        }).join("") + "</div>" +
        '<span class="t-chip t-chip--score">' + m.score + " of 3 — " + quality[m.score] + "</span></div>" +
        "</article>";
    }).join("");
    var html =
      '<div class="t-result-card">' +
      '<div class="t-rarity" style="border-color:' + rarity.tier.color + '66">' +
      '<p class="t-result-label">Your combination rarity</p>' +
      '<p class="t-result-score" style="color:' + rarity.tier.color + '">' + esc(rarity.tier.name) + "</p>" +
      '<p class="t-result-meta">Roughly 1 in ' + rarity.oneIn.toLocaleString("en-US") + " people share this Big Three" +
      (rising ? "" : " (Rarity is more precise with a Rising sign)") + "</p>" +
      "</div>" +
      "<h3>" + (matches.length ? "Famous charts that match yours" : "No close matches in our database") + "</h3>" +
      (matches.length ? '<div class="t-match-grid">' + cards + "</div>" :
        "<p>Your combination is rarer than our current celebrity set covers. That is not a consolation prize — it means the exact blend of " +
        esc(sun + " Sun, " + moon + " Moon" + (rising ? ", " + rising + " Rising" : "")) +
        " is genuinely uncommon. Explore the full <a href=\"/#celebrities\">celebrity matcher</a> in the app for deeper filtering.</p>") +
      '<div class="t-actions">' +
      '<a class="btn btn-primary" href="/#celebrities">Open the celebrity matcher</a>' +
      '<a class="btn btn-ghost" href="/synastry-calculator">Compare with one person instead</a>' +
      "</div>" +
      "</div>";
    result.innerHTML = html;
    revealResult(result);
  }

  /* ------------------------------------------------------------ boot */

  function init() {
    fillCityDatalists();
    fillSignSelects();

    var sunForm = $("#t-form");
    if (TOOL === "sun" && sunForm) sunForm.addEventListener("submit", function (e) { e.preventDefault(); runSun(); });
    if (TOOL === "moon" && sunForm) sunForm.addEventListener("submit", function (e) { e.preventDefault(); runMoonRising("moon"); });
    if (TOOL === "rising" && sunForm) sunForm.addEventListener("submit", function (e) { e.preventDefault(); runMoonRising("rising"); });
    if (TOOL === "birth" && sunForm) sunForm.addEventListener("submit", function (e) { e.preventDefault(); runBirthChart(); });
    if (TOOL === "aspects" && sunForm) sunForm.addEventListener("submit", function (e) { e.preventDefault(); runAspects(); });
    if (TOOL === "synastry") {
      var synForm = $("#ts-form");
      if (synForm) synForm.addEventListener("submit", function (e) { e.preventDefault(); runSynastry(); });
    }
    if (TOOL === "celebrity") {
      var celebForm = $("#tc-form");
      if (celebForm) celebForm.addEventListener("submit", function (e) { e.preventDefault(); runCelebrity(); });
    }

    /* Unknown-time checkboxes explain what gets lost. */
    var unknownToggles = document.querySelectorAll("input.t-unknown");
    for (var i = 0; i < unknownToggles.length; i++) {
      unknownToggles[i].addEventListener("change", function (e) {
        var note = document.getElementById(e.target.getAttribute("data-note") || "");
        if (note) note.hidden = !e.target.checked;
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
