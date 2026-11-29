# VayuMitra — AI ClearAir Companion

An urban air-quality intelligence and personal exposure-awareness companion built for Indian households, commuters, and residential communities facing winter smog and particulate pollution episodes (**Hack2Skill Virtual Prompt Wars — Challenge 6**).

---

## Chosen Challenge Vertical

**Urban Air Quality & Household Exposure Awareness** — empowering four distinct Indian urban personas (**Family with Young Children**, **Elderly & Asthmatic Members**, **Two-Wheeler Commuters**, and **RWA / Society Secretaries**) to make practical, data-grounded daily decisions during poor-air episodes.

---

## Approach & Decision Logic

VayuMitra separates **deterministic environmental science** from **LLM reasoning** so the assistant never invents readings or makes unsafe medical claims:

1. **Multi-Scale AQI & 5 Official CPCB Rules (`server/services/aqiCalculator.js`)**:
   - Accounts for all **8 CPCB NAQI (2014) pollutants** and their official averaging periods: `PM2.5, PM10, NO₂, SO₂, NH₃, Pb` (24-hour averages, requiring `>= 16` hourly points) and `CO, O₃` (8-hour averages, requiring `>= 6` hourly points).
   - Evaluates the CPCB minimum-3-pollutant rule (requiring `PM2.5` or `PM10`) and **always disseminates individual pollutant sub-indices (`SI`)** on every KPI card even when overall criteria are incomplete.
   - Because Open-Meteo supplies CAMS atmospheric model concentrations (~40 km grid) and does not supply `NH₃` or `Pb`, the Indian index is strictly labeled **"Indicative Indian AQI (model-derived)"**, kept separate from Open-Meteo's native **European AQI** and **US-EPA AQI**.
   - Includes a **Manual Station / 8-Pollutant CPCB AQI Calculator** (`POST /api/aqi/calculate`) for direct concentration entry.

2. **Dynamic Forecast Windows & Household Personalization (`server/services/recommendationEngine.js`)**:
   - Buckets the next 24 forecast hours into **Morning (06:00–11:59)**, **Afternoon (12:00–16:59)**, **Evening (17:00–20:59)**, and **Night (21:00–05:59)** and computes comparatively lower- and higher-concentration windows from **actual forecast values** rather than hardcoded diurnal assumptions—never promising any outdoor window is completely risk-free.
   - Adapts a 4-step **Companion Playbook** (`Outdoor/Timing`, `Home Sanctuary`, `Transit/Protection`, `What to Skip`), 3-pillar **Explainable Interventions** (`Low-Emission Routines`, `Indoor Air-Quality Practices`, `Sustainable Community Alternatives`), **Checklist Actions**, and **AI Quick Prompts** to the active persona, indoor HEPA purifier status, planned activity, and live wind speed.
   - Explicitly separates **Outdoor Concentration**, **Personal Exposure**, **Potential Inhaled Dose**, **Emissions Avoided**, and **Indoor Air-Quality Improvement** without fabricated reduction percentages.

3. **Backend-Isolated Gemini AI Assistant (`server/services/geminiService.js`)**:
   - Uses Google's official `@google/genai` SDK (`gemini-4-hydrogen`, configurable via `GEMINI_MODEL`) with strict JSON schema output (`responseMimeType: "application/json"`, `responseSchema`).
   - Grounds every answer in the active location, timestamped pollutants, 24h/8h rolling averages, sub-indices, weather, forecast, and persona context, with transient `503`/`429` retry handling and a transparently labeled **Rule-Based Fallback** if Gemini is unavailable.

---

## How the Solution Works

1. **Data Fetching, Caching & Resilience (`server/services/airQualityService.js`, `payloadNormalizer.js`, `routes/apiRoutes.js`)**:
   - Queries **Open-Meteo Air Quality API** (`past_days=1&forecast_days=2` for trailing 24h/8h averages + 24h forward forecast), **Open-Meteo Weather API**, and **Open-Meteo Geocoding API**.
   - Supports browser geolocation, city search + Indian presets, transient retry handling, 15-minute in-memory TTL caching, last-known-good stale fallback, automatic browser-direct Open-Meteo CORS fallback + `/api/air-quality/normalize` when cloud egress IPs are rate-limited, and an offline sample preview mode.
2. **4-Page Animated Interface (`public/`)**:
   - **Overview & Live AQI**: Live local clock & last-updated badge, Hero AQI gauge, wind- & AQI-reactive animated **Vayu Companion** (puts on a contoured N95 respirator mask & visor as pollution rises, with wind-speed-scaled clouds/scarf and click-to-cheer dance), dynamic AQI sky scenes, 6 pollutant/weather KPI cards with individual sub-indices, 4-step Household Playbook, interactive **Daily Exposure Defense Audit** (`localStorage` persistence), and **Ask VayuMitra AI Assistant**.
   - **24h Forecast & Plan**: Interactive 24-hour trajectory bars and chronological Morning/Afternoon/Evening/Night plan.
   - **Household & Interventions**: Illustrated persona showcase cards, HEPA/activity controls, and filterable 3-pillar interventions with expandable methodology, assumptions, and limitations.
   - **Methodology & Audit**: Data provenance transparency, 8-pollutant coverage status, and the interactive Manual CPCB AQI Calculator.

---

## Architecture & Technology Stack

- **Backend**: Node.js (`v24+`), Express (`server/index.js`, `routes/apiRoutes.js`), Helmet (strict CSP), `express-rate-limit`, `cors`, `zod`, `dotenv`
- **AI SDK**: `@google/genai` (`gemini-4-hydrogen` with secondary failover & rule-based fallback, server-side API key only)
- **Frontend**: Semantic HTML (`public/index.html`), compiled Tailwind CSS v3 (`tailwindcss` + `@tailwindcss/forms`), modular single-purpose ES modules (`public/js/`), custom SVG companion animations (`public/js/vayubot.js`)
- **Quality & Testing**: Strict ESLint (`eslint.config.js`), `node --test` (unit & API tests across `tests/unit/*.test.js`), and Playwright (`@playwright/test`, Desktop/Tablet/Mobile E2E browser suite)

---

## Assumptions & Limitations

1. **Model Grid vs. Ground Station**: Open-Meteo CAMS (~40 km spatial grid) represents regional atmospheric modeling rather than physical CPCB CAAQMS station readings; `NH₃` and `Pb` are not provided by Open-Meteo.
2. **Qualitative Mitigation Guidance**: Recommendations avoid unverified numeric claims; actual indoor/personal exposure reduction depends on building tightness, HEPA CADR sizing, and N95 seal fit.
3. **Medical Disclaimer**: VayuMitra provides informational environmental awareness only and does not diagnose, treat, or prevent medical conditions. Users with asthma or cardiopulmonary disease should follow their physician's action plan.
4. **Voice Input**: Uses native Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) and is automatically hidden in unsupported browsers.

---

## Security, Accessibility & Testing

- **Security**: Backend-only `GEMINI_API_KEY` via `.env` (excluded in `.gitignore`), Helmet CSP (`script-src 'self'`), Zod validation, rate-limited APIs, and zero raw HTML injection (`textContent` DOM rendering).
- **Accessibility**: Semantic landmarks and `<h1>`–`<h3>` hierarchy, ARIA `radiogroup`/`tablist`/`progressbar` roles, WCAG high-contrast mode (CSS variables), `Escape` + `Tab` modal focus trapping, `prefers-reduced-motion` animation disablement, and zero horizontal overflow across Desktop (`1280×800`), Tablet (`768×1024`), and Mobile (`375×812`).

---

## Setup & Running Locally

### 1. Install Dependencies
```bash
npm install
```
*(On Windows PowerShell if `npm.ps1` execution policy is restricted, use `npm.cmd install`.)*

### 2. Configure Environment Variables
```bash
cp .env.example .env
```
Set `GEMINI_API_KEY` inside `.env` for live Gemini responses (omitting it falls back transparently to deterministic rules).

### 3. Build Styles & Start Server
```bash
npm run build:css
npm start
```
On Windows you can also double-click `start-vayumitra.cmd` or run `npm.cmd run build:css && node server/index.js`, then open `http://localhost:3000`.

### 4. Run Quality Checks & Tests
```bash
npm run lint      # Strict ESLint checks (complexity, max depth, module size)
npm test          # Unit & API integration tests (tests/unit/*.test.js)
npm run test:e2e  # Playwright Chromium E2E tests (Desktop, Tablet, Mobile)
```
