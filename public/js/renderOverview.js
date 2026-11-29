/**
 * Overview Dashboard Renderers: Top banner, Hero AQI card, KPI metrics, VayuBot, and Companion Playbook.
 */

import { buildSmoothCompanionSvg, getBotTheme, getWindSpeedProfile } from "./vayubot.js";
import { el, fmt, formatRelativeAge, formatShortTimestamp, getTierStyle, setClass, setText } from "./domUtils.js";
import { renderForecastBars } from "./renderForecast.js";

function formatUpdatedBadgeText(meta) {
  const fetchedTime = meta.fetchedAt
    ? new Date(meta.fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    : "—";
  if (meta.isDemo) return `Sample Profile • ${fetchedTime}`;
  const rel = formatRelativeAge(meta.fetchedAt);
  if (meta.isStale) return `Cached ${fetchedTime} (${rel})`;
  return `Updated ${fetchedTime}${rel ? ` (${rel})` : ""}`;
}

function getBannerConfig(meta, loc, indScale, tier, timeText) {
  if (meta.isDemo) {
    return {
      classes: ["bg-amber-100", "border-amber-300", "text-amber-950"],
      badge: "Sample Offline Profile",
      body: "Showing sample winter smog profile because live data was unavailable — not live measurements."
    };
  }
  if (meta.isStale) {
    return {
      classes: ["bg-orange-100", "border-orange-300", "text-orange-950"],
      badge: "Cached Snapshot",
      body: meta.staleReason || "Upstream request failed; showing last successful snapshot."
    };
  }
  if (tier === "severe" || tier === "very_poor" || tier === "poor") {
    return {
      classes: ["bg-error-container/90", "border-error/20", "text-on-error-container"],
      badge: `Elevated Air (${indScale.category})`,
      body: `Model forecast for ${loc.label} shows Indicative Indian AQI ~${indScale.value} (${timeText}). Reduce prolonged outdoor exertion and wear a fitted N95 outdoors.`
    };
  }
  return {
    classes: ["bg-teal-50", "border-teal-200", "text-teal-950"],
    badge: "Live Forecast Synced",
    body: `${loc.label} • Forecast slot ${timeText}. Tap tabs above to switch between Overview, 24h Forecast, Interventions, and Methodology.`
  };
}

function renderProvenancePopover(meta, loc, tzLabel) {
  const statusPopoverBody = document.getElementById("status-popover-body");
  if (!statusPopoverBody) return;
  statusPopoverBody.replaceChildren();

  const fetchedFull = meta.fetchedAt
    ? new Date(meta.fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : "N/A";
  const statusLabel = meta.isDemo ? "Sample Offline Profile (Not Live)" : meta.isStale ? "Stale Cache Fallback" : "Live Model Sync";
  const lines = [
    `Location: ${loc.label || "Unknown"} (Grid ${loc.gridLatitude}°, ${loc.gridLongitude}°)`,
    `Timezone: ${loc.timezone || "UTC"} (${tzLabel || "local"})`,
    `Model Forecast Slot: ${meta.modelTimestamp || "Unavailable"}`,
    `Last Fetched: ${fetchedFull}`,
    `Status: ${statusLabel}`,
    `Sources: ${(meta.sources || []).join("; ")}`,
    `Caveat: ${loc.gridCaveat || "Regional model grid estimate."}`
  ];
  for (const line of lines) statusPopoverBody.appendChild(el("p", "", line));
}

function applyBannerStyles(cfg) {
  const banner = document.getElementById("smog-advisory-banner");
  if (banner) banner.className = `w-full border-b px-4 py-2 text-xs transition-all ${cfg.classes.join(" ")}`;
  setText("advisory-banner-badge", cfg.badge);
  setText("advisory-banner-body", cfg.body);
}

function renderStatusIndicators(meta) {
  setText("last-updated-text", formatUpdatedBadgeText(meta));
  const dotColor = meta.isDemo ? "bg-amber-500" : meta.isStale ? "bg-orange-500" : "bg-emerald-500";
  setClass("live-pulse-dot", `h-2 w-2 rounded-full ${dotColor}`);
  document.getElementById("status-alert-dot")?.classList.toggle("hidden", !(meta.isDemo || meta.isStale));
}

export function renderTopBannerAndHeader(data) {
  const { metadata: meta = {}, location: loc = {}, scales = {} } = data;
  const indScale = scales.indian_indicative || {};
  const tier = indScale.severityTier || "unavailable";
  const tzLabel = loc.timezoneAbbreviation || loc.timezone || "";
  const timeText = meta.modelTimestamp ? `${formatShortTimestamp(meta.modelTimestamp)} ${tzLabel}`.trim() : "Time unavailable";

  renderStatusIndicators(meta);
  applyBannerStyles(getBannerConfig(meta, loc, indScale, tier, timeText));
  renderProvenancePopover(meta, loc, tzLabel);
}

function getHeroMetaTexts(meta, loc, selectedScale, activeScale) {
  const latStr = typeof loc.gridLatitude === "number" ? `${loc.gridLatitude.toFixed(2)}°` : "—";
  const lonStr = typeof loc.gridLongitude === "number" ? `${loc.gridLongitude.toFixed(2)}°` : "—";
  const tz = loc.timezoneAbbreviation || loc.timezone || "";
  const pillLabel = meta.isDemo ? "Demo Data" : selectedScale.status === "indicative_partial" ? "Indicative Partial" : "Model Forecast";
  const tsStr = meta.modelTimestamp ? `${formatShortTimestamp(meta.modelTimestamp)} ${loc.timezoneAbbreviation || ""}`.trim() : "Timestamp unavailable";
  const scaleTitle = selectedScale.scaleName || "Indicative Indian AQI (model-derived)";
  const caveatText = activeScale === "indian_indicative"
    ? "Hourly Open-Meteo CAMS model estimate • Not official CPCB station data."
    : `${scaleTitle} from Open-Meteo CAMS grid.`;
  return { coords: `Grid ~${latStr}, ${lonStr} • ${tz}`.trim(), pillLabel, tsStr, scaleTitle, caveatText };
}

function renderHeroScaleSummary(data, selectedScale, activeScale) {
  const loc = data.location || {};
  const meta = data.metadata || {};
  const scales = data.scales || {};
  const tierStyle = getTierStyle(selectedScale.severityTier);
  const texts = getHeroMetaTexts(meta, loc, selectedScale, activeScale);

  setText("active-location-label", loc.label || "Selected Location");
  setText("active-location-coords", texts.coords);
  setClass("hero-severity-pill", `inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold tracking-wide uppercase font-mono ${tierStyle.pillBg}`);
  setText("hero-severity-text", texts.pillLabel);
  setText("hero-timestamp-label", texts.tsStr);
  setText("hero-aqi-value", fmt(selectedScale.value));
  setText("hero-aqi-category", (selectedScale.category || "Unavailable").toUpperCase());
  setClass("hero-aqi-category", `font-display text-lg font-bold leading-tight uppercase ${tierStyle.text}`);
  setText("hero-scale-subtitle", texts.scaleTitle);
  setText("hero-scale-caveat", texts.caveatText);
  setText("hero-scale-methodology-detail", selectedScale.methodologyNote || "Model-derived estimate from Open-Meteo hourly CAMS concentrations; not official CPCB station data.");
  setText("hero-advisory-text", selectedScale.guidance || (scales.indian_indicative || {}).guidance || "Check available pollutant concentrations before prolonged outdoor exertion.");
}

const KPI_SPECS = [
  { key: "pm2_5", title: "PM2.5", warnAt: 60, highAt: 90, lowLabel: "Lower", note: "Fine particulates (model)" },
  { key: "pm10", title: "PM10", warnAt: 100, highAt: 250, lowLabel: "Lower", note: "Coarse dust (model)" },
  { key: "no2", title: "NO₂", warnAt: 80, highAt: null, lowLabel: "Moderate/Low", note: "Combustion gas (model)" },
  { key: "o3", title: "O₃", warnAt: 100, highAt: null, lowLabel: "Standard", note: "Ground ozone (model)" },
  { key: "co", title: "CO", warnAt: 2, highAt: null, lowLabel: "Lower", note: "Carbon monoxide (model)" }
];

function resolveFallbackTone(spec, val) {
  if (val === null || val === undefined) return "text-slate-600";
  if (spec.highAt && val > spec.highAt) return "text-error";
  if (val > spec.warnAt) return "text-amber-700";
  return spec.lowLabel === "Lower" ? "text-emerald-700" : "text-slate-600";
}

function resolveMetricBadge(spec, m, val) {
  if (m.subIndex !== null && m.subIndex !== undefined) {
    return { text: `SI ${m.subIndex}`, cls: getTierStyle(m.subIndexTier).text };
  }
  const text = val !== null ? (val > spec.warnAt ? "Elevated" : spec.lowLabel) : "Unavailable";
  return { text, cls: resolveFallbackTone(spec, val) };
}

function formatMetricFooter(spec, m) {
  if (m.status === "unavailable") return "Unavailable";
  if (typeof m.rollingAvg === "number") return `${m.rollingHours || 1}h avg: ${m.rollingAvg} (${m.subIndexCategory})`;
  return spec.note;
}

function createPollutantCard(spec, metric) {
  const m = metric || {};
  const val = m.value !== undefined ? m.value : null;
  const badge = resolveMetricBadge(spec, m, val);

  const card = el("div", "p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/60 flex flex-col justify-between gap-1");
  card.title = `${spec.title} • Source: ${m.source || "Open-Meteo"} • ${m.averagingNote || ""} • Timestamp: ${fmt(m.timestamp)}`;

  const top = el("div", "flex items-center justify-between text-slate-600 text-[11px] gap-1");
  top.append(el("span", "font-semibold text-slate-800", spec.title), el("span", `font-bold font-mono text-[10px] ${badge.cls}`, badge.text));

  const mid = el("div", "my-0.5 flex items-baseline gap-1");
  mid.append(el("span", "font-mono text-xl font-bold text-slate-900", fmt(val)), el("span", "text-[10px] text-slate-500 font-mono", m.unit || ""));

  card.append(top, mid, el("div", "text-[10px] text-slate-600 truncate font-mono", formatMetricFooter(spec, m)));
  return card;
}

function extractWindWeatherFields(w) {
  const windObj = w.windSpeed || {};
  const tempObj = w.temperature || {};
  const humObj = w.humidity || {};
  return {
    ws: windObj.value !== undefined ? windObj.value : null,
    temp: tempObj.value !== undefined ? tempObj.value : null,
    hum: humObj.value !== undefined ? humObj.value : null,
    src: windObj.source || "Open-Meteo Weather",
    compass: w.windDirectionCompass || ""
  };
}

function createWindWeatherCard(w) {
  const { ws, temp, hum, src, compass } = extractWindWeatherFields(w);
  const card = el("div", "p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/60 flex flex-col justify-between");
  card.title = `Weather Source: ${src} • Temp: ${fmt(temp)}°C • Humidity: ${fmt(hum)}%`;

  const windTone = ws !== null && ws < 5 ? "text-amber-700" : "text-teal-700";
  const windLabel = ws === null ? "N/A" : ws < 5 ? "Low Wind" : "Breezy";
  const top = el("div", "flex items-center justify-between text-slate-600 text-[11px]");
  top.append(el("span", "font-semibold", "Wind / Weather"), el("span", `font-bold font-mono text-[10px] ${windTone}`, windLabel));

  const mid = el("div", "my-1.5 flex items-baseline gap-1");
  mid.append(
    el("span", "font-mono text-xl font-bold text-slate-900", fmt(ws)),
    el("span", "text-[10px] text-slate-500 font-mono", ws !== null ? `km/h ${compass}`.trim() : "")
  );

  const botText = temp !== null || hum !== null ? `${fmt(temp, "—")}°C • ${fmt(hum, "—")}% RH` : "Weather unavailable";
  card.append(top, mid, el("div", "text-[10px] text-slate-500 truncate", botText));
  return card;
}

function renderCoverageFootnotes(data, scales) {
  const ind = scales.indian_indicative || {};
  const meta = data.metadata || {};
  const loc = data.location || {};
  const so2Val = (data.pollutants || {}).so2?.value;
  const availArr = ind.availablePollutants || [];
  const missArr = ind.missingPollutants || [];
  const formatCodes = (arr) => arr.map((k) => k.toUpperCase()).join(", ") || "None";

  const so2Label = typeof so2Val === "number" ? `${so2Val} µg/m³` : "Unavailable";
  setText("metrics-availability-note", `SO₂: ${so2Label} • NH₃ & Pb: Unavailable from Open-Meteo CAMS (${availArr.length}/8 CPCB pollutants)`);
  setText("metrics-grid-caveat", meta.isDemo ? "Sample Demonstration Dataset" : `Model Grid (${fmt(loc.gridLatitude, "—")}°, ${fmt(loc.gridLongitude, "—")}°)`);
  setText("cpcb-coverage-summary", `8-Pollutant CPCB Reference Coverage → Supplied via Open-Meteo CAMS (hourly model): [${formatCodes(availArr)}] | Unavailable from provider: [${formatCodes(missArr)}] | Status: ${ind.status || "unavailable"}`);
}

export function renderVayuBot(severityTier = "unavailable", windSpeedKmh = null, categoryLabel = "") {
  const theme = getBotTheme(severityTier);
  const tierStyle = getTierStyle(severityTier);
  const wind = getWindSpeedProfile(windSpeedKmh);

  setClass("hero-aqi-accent-bar", `absolute top-0 left-0 right-0 h-1.5 transition-colors ${tierStyle.bar}`);
  const stage = setClass("vayubot-stage", `mt-3.5 p-3 rounded-xl border flex items-center gap-3.5 transition-colors ${theme.stageClass}`);
  if (stage) stage.dataset.aqiTier = severityTier;

  const spriteBox = document.getElementById("vayubot-sprite-box");
  if (spriteBox) {
    spriteBox.replaceChildren();
    const skyBackdrop = el("div", "absolute inset-0 rounded-xl overflow-hidden border border-black/10 shadow-xs");
    skyBackdrop.style.background = theme.skyBg;
    for (let i = 0; i < theme.hazeCount; i++) {
      const mote = el("span", "pixel-mote");
      mote.style.top = `${12 + ((i * 17) % 68)}px`;
      mote.style.left = `${(i * 11) % 34}px`;
      mote.style.backgroundColor = theme.accent;
      mote.style.animationDelay = `${(i * 0.38).toFixed(2)}s`;
      skyBackdrop.appendChild(mote);
    }
    const svg = buildSmoothCompanionSvg(severityTier, windSpeedKmh, 102);
    spriteBox.append(skyBackdrop, svg);
    spriteBox.onclick = () => {
      const bodyGrp = svg.querySelector(".vayu-body-group");
      if (!bodyGrp) return;
      bodyGrp.classList.remove("vayu-cheer-burst");
      void bodyGrp.offsetWidth;
      bodyGrp.classList.add("vayu-cheer-burst");
      setTimeout(() => bodyGrp.classList.remove("vayu-cheer-burst"), 700);
    };
  }

  setClass("vayubot-status-badge", `px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${theme.badgeClass}`);
  setText("vayubot-status-badge", theme.statusLabel);
  setText("vayubot-mask-cue", theme.maskCue);
  setText("vayubot-wind-text", `Wind dispersion: ${wind.label}`);

  const sceneImg = document.getElementById("hero-aqi-scene-img");
  if (sceneImg && theme.sceneImage) {
    sceneImg.src = theme.sceneImage;
    sceneImg.alt = theme.sceneAlt || "Atmospheric city skyline reflecting air quality";
  }
  setText("hero-aqi-scene-tag", categoryLabel ? `${categoryLabel} Atmosphere` : "Air Scene");
}

export function renderHeroAndMetrics(data, activeScale) {
  const scales = data.scales || {};
  const selectedScale = scales[activeScale] || scales.indian_indicative || {};
  const weather = data.weather || {};
  const windVal = weather.windSpeed ? weather.windSpeed.value : null;

  renderHeroScaleSummary(data, selectedScale, activeScale);
  renderVayuBot(selectedScale.severityTier || "unavailable", windVal, selectedScale.category);

  const grid = document.getElementById("pollutant-metrics-grid");
  if (grid) {
    grid.replaceChildren();
    const pollutants = data.pollutants || {};
    for (const spec of KPI_SPECS) {
      grid.appendChild(createPollutantCard(spec, pollutants[spec.key]));
    }
    grid.appendChild(createWindWeatherCard(weather));
  }

  renderCoverageFootnotes(data, scales);
  renderForecastBars(data, activeScale);
}

export function renderCompanionPlaybook(playbook, onQuickPrompt) {
  const gridEl = document.getElementById("companion-playbook-grid");
  const chipsRow = document.getElementById("chat-quick-prompts");
  if (!playbook || !gridEl) return;

  setText("companion-greeting-text", playbook.greeting || "");
  setText("companion-wind-insight", [playbook.windInsight, playbook.weatherNote].filter(Boolean).join(" "));

  gridEl.replaceChildren();
  for (const step of playbook.steps || []) {
    const card = el("div", "p-3 rounded-lg bg-white border border-teal-200/70 shadow-2xs space-y-1 interactive-card");
    card.append(
      el("div", "text-[10px] font-mono font-bold uppercase tracking-wide text-primary", step.phase),
      el("div", "font-display text-xs font-bold text-slate-900 leading-snug", step.title),
      el("p", "text-[11px] text-slate-600 leading-relaxed", step.detail)
    );
    gridEl.appendChild(card);
  }

  if (chipsRow && Array.isArray(playbook.quickPrompts) && playbook.quickPrompts.length > 0 && typeof onQuickPrompt === "function") {
    chipsRow.replaceChildren();
    for (const q of [...playbook.quickPrompts, "What is the difference between AQI and PM2.5?"]) {
      const btn = el(
        "button",
        "quick-prompt-btn px-2.5 py-1.5 rounded-full bg-surface-container-low hover:bg-surface-container text-slate-700 whitespace-nowrap transition-colors border border-outline-variant/60",
        q
      );
      btn.type = "button";
      btn.addEventListener("click", () => onQuickPrompt(q));
      chipsRow.appendChild(btn);
    }
  }
}
