# Celestial Big Three

A free, privacy-first astrology calculator: enter your birth details and get your **Sun, Moon and Rising signs**, a **full natal chart wheel**, planetary positions, aspects, chart patterns, **synastry** comparison and celebrity matches — all computed locally in your browser.

**Live URL:** https://celestial-big-three.pages.dev

> For entertainment and self-reflection. Astrology is not scientifically validated.

---

## Features

| Area | What you get |
|---|---|
| Big Three | Sun, Moon & Rising signs with exact degrees, elements, modalities and interpretations |
| Natal chart | 10 planets + North Node, Chiron, Lilith, Part of Fortune and Vertex; interactive chart wheel |
| House systems | Whole Sign, Equal House, Placidus (automatic polar fallback) |
| Aspects & patterns | Conjunction / sextile / square / trine / opposition with standard orbs; Stellium, Grand Trine, T-Square, Yod detection |
| Synastry | Two-chart comparison with five weighted compatibility scores |
| Celebrity matches | Compare any Big Three combination against a built-in database |
| Share tools | Downloadable result cards (square / story / wide / minimal), themes, captions, optional QR code, 6-second video export, shareable & challenge links |
| Standalone tool pages | Seven dedicated calculator pages under `/tools/` (Sun, Moon, Rising, Birth Chart, Aspects, Synastry, Celebrity Match) — each embeds a working mini-calculator on the shared engine plus its own method notes and FAQ |
| Extras | Saved profiles (5 per browser), dark/light themes, Zodiac wheel explorer, About / Privacy / Terms / Contact pages, themed 404 |
| Privacy | No accounts, no cookies, no analytics, no trackers. Works offline after first load. |

## Tech stack

- Plain **HTML5 + CSS3 + vanilla JavaScript (ES2020)** — no frameworks, no bundler, no build step, no backend.
- Self-hosted fonts (`fonts.css` + `/fonts/`, Cormorant Garamond + Inter) — no third-party CDNs.
- The only network calls: Open-Meteo geocoding (fetch) and the optional QR image in the Share Studio (img).

## Astronomy notes

The engine lives in `astro-core.js`, shared by `script.js` (the app) and
`tools.js` (the seven tool pages), so every surface answers identically. It is
self-contained — no external ephemeris files, no APIs. It is a
**Meeus-style / "VSOP87-lite"** implementation (deliberately *not* full VSOP87):

| Body | Model | Approximate accuracy |
|---|---|---|
| Sun | Meeus low-precision solar series | < 0.01° |
| Moon | Truncated ELP-2000/82 lunar theory | ~ 0.02° |
| Planets | Schlyter orbital elements + major perturbation terms | ~ 1–2 arcminutes |
| Pluto | Schlyter's special approximation | a few arcminutes |
| Chiron | Simplified linear elements | reliable for 1900–2100 (the site warns outside that range) |

Houses: Placidus semi-arc iteration, Whole Sign and Equal House, with automatic
fallback near the poles. Time zones use the browser's full IANA database,
including historical DST rules, with disambiguation for ambiguous birth times.

## Geocoding

When a birth city is not in the built-in list of 130+ cities, the app queries
`https://geocoding-api.open-meteo.com` — free, keyless, CORS-enabled, client-side
only. **Only the typed place name is sent** (never a birth date, time or name).
Results are cached in `localStorage` (`cbt_geo_cache_v1`) so repeat lookups stay
offline. Manual latitude/longitude fields are always available as a fallback.

## Project structure

```text
celestial-big-three/
├── index.html            # The whole app (one page + hash-routed SEO landing pages)
├── sun-sign-calculator.html      # ┐
├── moon-sign-calculator.html     # │
├── rising-sign-calculator.html   # │ Seven standalone tool pages, each with a working
├── birth-chart-calculator.html   # │ mini-calculator + method notes + FAQ
├── aspects-calculator.html       # │ (clean URLs via pretty-URLs + _redirects)
├── synastry-calculator.html      # │
├── celebrity-match.html          # ┘
├── tools/index.html      # /tools/ hub that lists all calculators
├── astro-core.js         # Shared engine: astronomy, cities, celebrity + synastry models (no DOM)
├── about.html            # About page
├── privacy.html          # Privacy policy + one-click data clearing
├── terms.html            # Terms of service
├── contact.html          # Contact page
├── donate.html           # Donation page (replace the two YOUR-DONATION-LINK placeholders)
├── 404.html              # Themed 404 (served automatically by Cloudflare Pages)
├── learn/                # Knowledge library (hub + 12 sun-in-{sign}/ guides + 10 in-depth guides)
├── images/               # author-daniel.jpg — author avatar used by the guide author-bio blocks
├── styles.css            # Design tokens, layout, dark/light themes
├── script.js             # App UI layer: form, rendering, tabs, modals, share studio (needs astro-core.js)
├── tools.js              # Mini-calculators for the seven tool pages (needs astro-core.js)
├── page.js               # Theme/starfield/accordion wiring for support pages
├── fonts.css             # @font-face rules for the self-hosted fonts
├── fonts/*.woff2         # Cormorant Garamond + Inter (latin, latin-ext)
├── assets/               # og-image.png (shared preview) + assets/og/<slug>.png (unique per-guide covers), icons
├── favicon.svg           # Brand favicon
├── manifest.webmanifest  # PWA metadata
├── robots.txt / sitemap.xml
├── _headers              # Cloudflare Pages: security headers + CSP + caching
├── _redirects            # Cloudflare Pages: clean URLs for the support pages
├── wrangler.toml         # Only for CLI/CI deploys (not the Git integration)
├── deploy.sh             # One-command Wrangler deploy
├── .github/workflows/deploy.yml  # OPTIONAL CI/CD via Wrangler
├── .editorconfig / .gitignore / LICENSE / README.md
```

## Local development

No install step required:

```bash
python3 -m http.server 8000     # http://localhost:8000
npx serve .                     # http://localhost:3000
```

Then check: the home page renders with no console errors; **Try a sample** draws
results, the wheel, aspects and patterns; share links re-run the calculation;
the theme persists across pages; the About accordion opens; the "Clear all saved
data" button on the privacy page wipes `localStorage`. (Clean URLs like `/about`
resolve on Cloudflare Pages; locally open `about.html` instead.)

## Deploy to Cloudflare Pages (Git integration — recommended)

1. Create a GitHub repository (e.g. `celestial-big-three`) and push every file in this folder to its `main` branch — including the dotfiles (`.gitignore`, `.github/`).
2. In the Cloudflare dashboard: **Workers & Pages → Create → Pages → Connect to Git**, authorize GitHub and select the repository.
3. Set the build configuration:

   | Setting | Value |
   |---|---|
   | Production branch | `main` |
   | Build command | `exit 0` |
   | Build output directory | *(blank — if the field insists, enter `/` or `.`)* |
   | Framework preset | None |

4. Click **Save and Deploy**. The site goes live at `https://celestial-big-three.pages.dev` within a minute, and every future push to `main` redeploys automatically.
5. Cloudflare Pages reads `_headers` and `_redirects` from the repository root automatically — nothing else to configure. `_redirects` contains exact-path 200 proxies for `/about`, `/privacy`, `/terms`, `/contact` and `/donate`; there is deliberately **no SPA fallback**, so broken URLs correctly return the themed `404.html` instead of silently serving the homepage.

### Optional: deploy with Wrangler (CLI or CI) instead

- **CLI:** `npx wrangler login` then `./deploy.sh` (uses `wrangler.toml`).
- **CI:** push triggers `.github/workflows/deploy.yml`; add the repository secrets `CLOUDFLARE_API_TOKEN` (a token with *Cloudflare Pages — Edit* permission) and `CLOUDFLARE_ACCOUNT_ID`, then run the workflow. Use this **or** the Git integration, not both.

## Custom domain

1. In the Pages project: **Custom domains → Set up a custom domain**, enter your domain and add the shown CNAME record at your registrar (automatic if DNS is already on Cloudflare).
2. Wait for the edge certificate (usually minutes) and choose which host is canonical.
3. Update the canonical host in: every `<link rel="canonical">`, `og:url`, the JSON-LD `"url"`, `robots.txt` and each `<loc>` in `sitemap.xml`.

## SEO configuration

Everything below ships pre-configured — no build step needed:

- **On-page:** unique `<title>` + meta description per page, canonical URL, `robots` directives (`noindex` on 404 only), Open Graph + Twitter cards with large preview images — a shared brand image (`assets/og-image.png`, 1200×630) for core pages and **unique generated covers (`assets/og/<slug>.png`) for every in-depth guide and every tool page**, semantic HTML with one `h1` per page, skip-link and ARIA labels.
- **Structured data:** `WebApplication` + `FAQPage` JSON-LD on the home page; each tool page carries `WebApplication` + `BreadcrumbList` + `FAQPage`, and the in-depth guides additionally carry `BreadcrumbList` + `Article` + `FAQPage` (FAQ questions and answers mirror visible page content, as Google requires). Validate after any content edit with Google's Rich Results Test.
- **E-E-A-T for guides:** every in-depth guide ships with a first-hand "author experience" note after the lead, a dated byline ("By Daniel · Published … · ~9 min read"), a full author-bio block with avatar (`images/author-daniel.jpg`), a "Sources & further reading" list linking out to Encyclopaedia Britannica / NASA / Wikipedia references, a Key-takeaways box, an "On this page" table of contents, data tables and prev/next pager navigation.
- **Crawlability:** `robots.txt` (allow-all + sitemap directive) and a 37-URL `sitemap.xml` that exactly matches the canonical URLs (home, /tools/ hub, 7 tool pages, 5 support pages, /learn/ hub, 12 sun-sign guides, 10 in-depth guides). Hash routes (`#/sun-in-leo`) are intentionally excluded — they canonicalize to `/`.
- **Standalone tool pages:** `/tools/` hub + seven calculators, each a self-contained landing page (unique title/description, working tool, method notes, FAQ schema, sibling-tool links, footer tool links site-wide). The footer "Free tools" row on every page gives the calculators a crawlable site-wide internal-link layer.
- **Knowledge library:** `/learn/` hub + original per-placement guides and in-depth guides (written from scratch for this site, never copied) with BreadcrumbList + Article + FAQPage schema, element-sibling cross-links, hub cluster links and calculator CTAs. New guides must follow the same pattern: canonical, schema matching visible FAQ text, links to hub + siblings + calculator, unique OG cover, and a sitemap entry.
- **Performance (Core Web Vitals):** self-hosted WOFF2 fonts with `font-display: swap`, `preconnect`/`dns-prefetch` hints, immutable caching for `/fonts/*` and `/assets/*`, HTML always revalidates.

### At launch (only you can do these)

1. Replace `https://celestial-big-three.pages.dev/` with your real domain everywhere: each HTML file's `canonical` + `og:url` + `og:image` + `twitter:image`, both JSON-LD blocks' `"url"`, `robots.txt`, and each `<loc>` in `sitemap.xml` (a global find-and-replace covers all of them).
2. Replace the donation links on `donate.html` (search for `YOUR-DONATION-LINK`) and the contact email on `contact.html` (search for `YOUR-DOMAIN.com`).
3. Verify structured data at [Rich Results Test](https://search.google.com/test/rich-results) and the social preview at [opengraph.xyz](https://www.opengraph.xyz/) or the social platforms' own debuggers.
4. Submit `sitemap.xml` in [Google Search Console](https://search.google.com/search-console) and [Bing Webmaster Tools](https://www.bing.com/webmasters); optionally add a `google-site-verification` meta tag.
5. Run [PageSpeed Insights](https://pagespeed.web.dev/) on the live URL and confirm mobile scores.

> Ranking over time also depends on things outside this repository: backlinks, content depth, and engagement. The pages above make the site fully crawlable and eligible for rich results — they do not guarantee positions.

## Security headers

`_headers` sends `X-Frame-Options`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, HSTS, COOP and a strict CSP: scripts `'self'`; styles `'self' 'unsafe-inline'` (the chart renderer injects an inline SVG style); fonts `'self'` (self-hosted); images `'self' data: blob:` plus `api.qrserver.com` for the Share Studio QR; `connect-src` allows only `https://geocoding-api.open-meteo.com`.

## Privacy summary

All calculations run locally. `localStorage` holds three keys only: `cbt_profiles_v2` (saved profiles), `cbt_theme_v2` (theme choice) and `cbt_geo_cache_v1` (city lookup cache). Share/challenge links encode birth data in the URL itself — share them deliberately. Full policy at `/privacy`.

## License

MIT — see [LICENSE](LICENSE). Replace `[YOUR NAME]` and the contact email placeholder in `contact.html` before publishing.
