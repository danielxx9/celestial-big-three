/* =====================================================================
   Celestial Big Three — page.js
   Shared behaviour for the static support pages (about.html,
   privacy.html, terms.html, contact.html, 404.html). The calculator
   itself does NOT use this file — it runs script.js, which contains
   the astronomy engine and all app logic.

   This file intentionally mirrors the main app's conventions so both
   feel like one site:
     - same theme storage key ("cbt_theme_v2", JSON-encoded) and the
       same dark/light values, so the choice carries across pages;
     - same sticky-header and starfield behaviour;
     - same accordion markup handling.
   Everything degrades gracefully: with JavaScript disabled the pages
   remain fully readable in the default dark theme.
   ===================================================================== */
(function () {
  "use strict";

  /* Must match STORAGE_KEYS.theme in script.js. */
  var THEME_KEY = "cbt_theme_v2";
  /* Must match STORAGE_KEYS.profiles and GEO_CACHE_KEY in script.js. */
  var PROFILE_KEY = "cbt_profiles_v2";
  var GEO_CACHE_KEY = "cbt_geo_cache_v1";

  function $(sel) { return document.querySelector(sel); }

  function safeGet(key) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }
    catch (e) { return null; }
  }
  function safeRemove(key) {
    try { localStorage.removeItem(key); return true; }
    catch (e) { return false; }
  }

  /* ------------------------------------------------------------------
     Theme — identical rules to the app: stored choice wins, otherwise
     the OS preference, otherwise dark.
  ------------------------------------------------------------------ */
  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    var btn = $("#themeToggle");
    var icon = $("#themeIcon");
    if (btn) {
      btn.setAttribute("aria-pressed", theme === "light" ? "true" : "false");
      btn.setAttribute("aria-label", theme === "light" ? "Switch to dark theme" : "Switch to light theme");
    }
    if (icon) icon.textContent = theme === "light" ? "☀" : "☾";
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "light" ? "#F6F5FA" : "#0A0B1C");
  }

  function initTheme() {
    var stored = safeGet(THEME_KEY);
    var prefersLight = window.matchMedia("(prefers-color-scheme: light)").matches;
    applyTheme(stored || (prefersLight ? "light" : "dark"));
    var btn = $("#themeToggle");
    if (btn) {
      btn.addEventListener("click", function () {
        var current = document.documentElement.getAttribute("data-theme");
        var next = current === "light" ? "dark" : "light";
        applyTheme(next);
        try { localStorage.setItem(THEME_KEY, JSON.stringify(next)); } catch (e) {}
      });
    }
  }

  /* ------------------------------------------------------------------
     Sticky header — same threshold and class as the app.
  ------------------------------------------------------------------ */
  function initHeader() {
    var header = $(".site-header");
    if (!header) return;
    var update = function () {
      header.classList.toggle("is-stuck", window.scrollY > 12);
    };
    window.addEventListener("scroll", update, { passive: true });
    update();
  }

  /* ------------------------------------------------------------------
     Starfield — visually identical to the app's canvas (same density,
     sizes and twinkle), paused when the tab is hidden and for users
     who prefer reduced motion.
  ------------------------------------------------------------------ */
  function initStarfield() {
    var canvas = document.getElementById("starfield");
    if (!canvas || !canvas.getContext) return;
    var ctx = canvas.getContext("2d");
    if (!ctx) return;
    var stars = [];
    var w = 0, h = 0;
    var raf = null;
    var lastFrame = 0;
    var running = true;
    var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = w + "px";
      canvas.style.height = h + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildStars();
      draw(0);
    }
    function buildStars() {
      var density = Math.min(180, Math.round((w * h) / 16000));
      stars = [];
      for (var i = 0; i < density; i++) {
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
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        var alpha = reduceMotion ? s.a : s.a * (0.65 + 0.35 * Math.sin(t * s.sp + s.ph));
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(255,255,255," + alpha.toFixed(3) + ")";
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    }
    var resizeTimer = null;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 180);
    });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { running = false; if (raf) cancelAnimationFrame(raf); raf = null; }
      else if (!running) { running = true; raf = requestAnimationFrame(draw); }
    });
    resize();
  }

  /* ------------------------------------------------------------------
     Accordion — same markup and single-open behaviour as the app FAQ.
  ------------------------------------------------------------------ */
  function initAccordion() {
    var accordion = $("#faqAccordion");
    if (!accordion) return;
    accordion.addEventListener("click", function (event) {
      var trigger = event.target.closest(".acc-trigger");
      if (!trigger) return;
      var item = trigger.closest(".acc-item");
      var panel = item.querySelector(".acc-panel");
      var isOpen = item.classList.contains("is-open");
      accordion.querySelectorAll(".acc-item.is-open").forEach(function (other) {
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

  /* ------------------------------------------------------------------
     "Clear all saved data" (privacy page) — removes exactly the same
     localStorage keys as the homepage privacy card, then confirms
     inline (the support pages have no toast system).
  ------------------------------------------------------------------ */
  function initClearData() {
    var btn = $("#clearDataBtn");
    if (!btn) return;
    btn.addEventListener("click", function () {
      safeRemove(PROFILE_KEY);
      safeRemove(GEO_CACHE_KEY);
      var note = $("#clearDataNote");
      if (note) {
        note.hidden = false;
        note.textContent = "All locally saved data has been cleared.";
      }
      btn.disabled = true;
    });
  }

  function init() {
    initTheme();
    initHeader();
    initStarfield();
    initAccordion();
    initClearData();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
