# VayuMitra — AI ClearAir Companion

An urban air-quality awareness and household exposure-guidance web application built for Indian cities facing winter smog and particulate pollution episodes (Hack2Skill Virtual Prompt Wars — Challenge 6).

VayuMitra pairs **real Open-Meteo CAMS atmospheric model forecasts and meteorological data** with a **deterministic household personalization engine**, an **interactive 24-hour chronological action plan**, and a **backend-isolated Google Gemini assistant** (`@google/genai`) with structured output and a transparent rule-based fallback.

---

## Problem Statement

During winter smog episodes across Indian urban centers, families, older adults, asthmatic individuals, two-wheeler commuters, and residential welfare associations (RWAs) often struggle to translate raw air-quality numbers into practical daily decisions—such as when to schedule short outdoor errands, whether indoor ventilation helps or harms, how to separate outdoor concentration from personal exposure, and what local community actions reduce emissions.

## Main Features

- **Real Open-Meteo Environmental Integration**:
  - Fetches current-hour model estimates and 24-hour hourly forecasts from the **Open-Meteo Air Quality API (CAMS model)** and **Open-Meteo Weather API**.
  - Supports **browser geolocation** (with permission), **city/area search** (Open-Meteo Geocoding API + Indian metro presets), manual **refresh**, **last-known-good stale cache fallback**, and a clearly badged **Demonstration Mode** for offline preview.
- **Transparent Multi-Scale AQI Display**:
  - Switch cleanly between **Indicative Indian AQI (model-derived)**, **European AQI (CAMS)**, and **US-EPA AQI (Open-Meteo)** without conflating scales.
  - Explicitly distinguishes regional CAMS model grid estimates (~40 km) from physical CPCB monitoring station readings.
- **Household Personalization Engine**:
  - Adapts recommendations, chronological actions, and checklists across 4 household personas: **Family with Young Children**, **Elderly & Asthmatic Members**, **Two-Wheeler Commuter**, and **RWA / Society Secretary**.
  - Incorporates household circumstances (**Indoor HEPA Purifier Available** and **Planned Activity**).
  - Organizes interventions into 3 pillars: **Low-Emission Routines**, **Indoor Air-Quality Practices**, and **Sustainable Community Alternatives**, each with explicit impact dimensions, methods, assumptions, and limitations.
- **Dynamic Chronological Smart Action Plan**:
  - Dynamically groups the next 24 forecast hours into **Morning**, **Afternoon**, **Evening**, and **Night** and identifies the relatively lower- and higher-concentration windows from actual forecast data (never hardcoding afternoon as clean or promising any window is risk-free).
- **Daily Exposure Defense Audit**:
  - Interactive checklist with `localStorage` persistence per persona and date, mathematically consistent **Household Action-Completion Score**, and Reset control.
- **Ask VayuMitra AI Assistant**:
  - Powered via backend Express endpoint (`/api/assistant`) using the official `@google/genai` SDK (`gemini-4-hydrogen`, configurable via `GEMINI_MODEL`) and structured JSON schema output.
  - Grounded strictly in active environmental context and automatically displays a clearly labeled **Rule-Based Fallback** when `GEMINI_API_KEY` is unconfigured or unavailable.
- **Studio View vs. Handy Scan & Accessibility**:
  - `Studio View` provides the full analytical dashboard, 24-hour trajectory bars, and methodology cards; `Handy Scan` condenses the view into a mobile-friendly quick exposure readout.
  - Includes WCAG 2.1 AA-oriented high-contrast mode, keyboard/Escape dialog controls, `prefers-reduced-motion` support, and a responsive mobile navigation drawer.

---

## Architecture & Technology Stack

- **Backend**: Node.js (`v24+`), Express, Helmet (CSP), `express-rate-limit`, `cors`, `zod`, `dotenv`
- **AI Integration**: `@google/genai` (server-side only; model configurable via `GEMINI_MODEL`, default `gemini-4-hydrogen`)
- **Frontend**: Semantic HTML (`public/index.html`), compiled Tailwind CSS v3 (`tailwindcss` + `@tailwindcss/forms`), modular ES JavaScript (`public/js/`)
- **Testing**: Node built-in test runner (`node --test`) for unit/API tests + Playwright (`@playwright/test`) for real Chromium browser testing across Desktop, Tablet, and Mobile
- **Design Reference Files**: Original Stitch artifacts `code.html`, `DESIGN.md`, and `screen.png` are preserved in the root as references.

```
├── server/
│   ├── index.js                         # Express server, CSP, rate limiting, API routes
│   └── services/
│       ├── aqiCalculator.js             # 8-pollutant CPCB breakpoint math & EU/US classifiers
│       ├── airQualityService.js         # Open-Meteo AQ/Weather/Geocoding fetch, cache & Demo mode
│       ├── recommendationEngine.js      # Deterministic persona, 3-pillar & chronological plan engine
│       └── geminiService.js             # @google/genai structured JSON integration + fallback
├── public/
│   ├── index.html                       # Stitch-aligned responsive application shell
│   ├── styles/input.css                 # Tailwind entry, high-contrast tokens, reduced-motion
│   └── js/                              # api.js, render.js, app.js (safe DOM rendering)
├── tests/
│   ├── unit/                            # aqiCalculator, recommendationEngine, api/Gemini tests
│   └── e2e/                             # Playwright Desktop, Tablet & Mobile browser tests
├── .env.example                         # Environment variable template (no real secrets)
├── tailwind.config.cjs
└── playwright.config.js
```

---

## Data Sources & AQI Methodology

### 1. Open-Meteo Data Transparency
- **Air Quality**: [Open-Meteo Air Quality API](https://open-meteo.com/en/docs/air-quality-api) (Copernicus Atmosphere Monitoring Service / CAMS global atmospheric composition forecast).
- **Weather**: [Open-Meteo Weather Forecast API](https://open-meteo.com/en/docs) (`temperature_2m`, `relative_humidity_2m`, `wind_speed_10m`, `wind_direction_10m`, `surface_pressure`).
- **Geocoding**: [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api).
- **Important Caveat**: Open-Meteo provides gridded CAMS atmospheric model outputs (~40 km spatial resolution), **not direct CPCB ground monitoring station readings**. Model grid values may differ substantially from roadside or hyper-local sensor concentrations.

### 2. Indicative Indian AQI (Model-Derived) Methodology
Official CPCB National Air Quality Index (NAQI 2014) evaluates **8 pollutants** with defined averaging periods:
- 24-hour averages: `PM2.5`, `PM10`, `NO₂`, `SO₂`, `NH₃`, `Pb` (Lead)
- 8-hour averages: `CO` (`mg/m³`), `O₃`
- Minimum requirement: at least 3 pollutants, including `PM2.5` or `PM10`.

Because Open-Meteo CAMS supplies **hourly model concentrations** and **does not provide `NH₃` or `Pb`**, VayuMitra explicitly marks `NH₃` and `Pb` as unavailable, converts `CO` from `µg/m³` to `mg/m³`, applies CPCB 2014 linear sub-index breakpoints to available pollutants, and labels the output **"Indicative Indian AQI (model-derived)"** (`indicative_model_derived` or `indicative_partial`). It is never represented as official CPCB station compliance or validated telemetry.

---

## Setup & Running Locally

### Prerequisites
- **Node.js 20+** (verified on Node `v24.18.0`)

### 1. Install Dependencies
```bash
npm install
```
*(On Windows PowerShell if `npm.ps1` script execution is restricted, run `npm.cmd install`.)*

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and add your Gemini API key if you want live LLM responses:
```bash
cp .env.example .env
```

`.env.example`:
```env
PORT=3000
NODE_ENV=development
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-4-hydrogen
CORS_ORIGIN=
```
> **Note**: Never commit `.env` or place API keys inside `public/` files. If `GEMINI_API_KEY` is omitted, the assistant continues operating cleanly using its transparently labeled **Rule-Based Fallback**.

### 3. Build Styles & Start Server
```bash
npm run build:css
npm start
```
On **Windows** (if PowerShell blocks `npm.ps1` execution policy), run either:
- Double-click `start-vayumitra.cmd`, or
- Run in PowerShell/CMD:
  ```powershell
  npm.cmd run build:css
  node server/index.js
  ```
Then open `http://localhost:3000` in your browser.

---

## Testing

### Unit & API Tests
Runs AQI boundary checks, missing-pollutant handling, dynamic forecast window logic, persona differentiation, input validation, and mocked Gemini SDK + fallback behavior:
```bash
npm test
```

### Browser End-to-End Tests (Playwright)
Install Chromium (first time only) and run the Desktop (`1280×800`), Tablet (`768×1024`), and Mobile (`375×812`) test suite:
```bash
npx playwright install chromium
npm run test:e2e
```

---

## Known Limitations & Assumptions
1. **Model Grid vs. Ground Station**: Open-Meteo CAMS (~40 km grid) reflects regional atmospheric modeling rather than street-level or indoor sensor telemetry; direct CPCB CAAQMS live station feeds are not integrated.
2. **Averaging Period & Missing Pollutants**: Indicative Indian AQI uses hourly model snapshots across up to 6 of 8 CPCB pollutants (`NH₃` and `Pb` are unavailable from Open-Meteo CAMS).
3. **Qualitative Mitigation Guidance**: Intervention cards avoid unverified percentage-reduction claims; actual exposure reduction depends on building tightness, HEPA CADR sizing, mask seal fit, and individual behavior.
4. **Medical Disclaimer**: VayuMitra provides informational environmental awareness only and does not diagnose, treat, or prevent medical conditions. Users with asthma or cardiopulmonary disease should follow their physician's action plan.
5. **Voice Input**: Uses the browser's native Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) and is automatically hidden in browsers that do not support it.
