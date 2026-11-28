import { buildSmoothCompanionSvg, getBotTheme, getWindSpeedProfile } from "./vayubot.js";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

const TIER_STYLES = {
  good: {
    pillBg: "bg-emerald-50 text-emerald-800 border border-emerald-200",
    text: "text-emerald-700",
    bar: "bg-emerald-500",
    border: "border-emerald-600"
  },
  satisfactory: {
    pillBg: "bg-teal-50 text-teal-800 border border-teal-200",
    text: "text-teal-700",
    bar: "bg-teal-500",
    border: "border-teal-600"
  },
  moderate: {
    pillBg: "bg-amber-50 text-amber-800 border border-amber-200",
    text: "text-amber-700",
    bar: "bg-amber-400",
    border: "border-amber-500"
  },
  poor: {
    pillBg: "bg-orange-50 text-orange-800 border border-orange-200",
    text: "text-orange-700",
    bar: "bg-orange-500",
    border: "border-orange-500"
  },
  very_poor: {
    pillBg: "bg-error-container text-error border border-error/20",
    text: "text-error",
    bar: "bg-error",
    border: "border-error"
  },
  severe: {
    pillBg: "bg-rose-100 text-rose-900 border border-rose-300",
    text: "text-rose-800",
    bar: "bg-rose-700",
    border: "border-rose-700"
  },
  unavailable: {
    pillBg: "bg-slate-100 text-slate-700 border border-slate-200",
    text: "text-slate-600",
    bar: "bg-slate-400",
    border: "border-slate-400"
  }
};

export function getTierStyle(tier) {
  return TIER_STYLES[tier] || TIER_STYLES.unavailable;
}

export function formatShortTimestamp(isoString) {
  if (!isoString) return "Time unavailable";
  // Handle YYYY-MM-DDTHH:MM strings cleanly without shifting timezone
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(isoString)) {
    return `${isoString.slice(0, 10)} ${isoString.slice(11, 16)}`;
  }
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return d.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function formatRelativeAge(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  const mins = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins === 1) return "1m ago";
  return `${mins}m ago`;
}

export function renderTopBannerAndHeader(data) {
  const banner = document.getElementById("smog-advisory-banner");
  const bannerBadge = document.getElementById("advisory-banner-badge");
  const bannerBody = document.getElementById("advisory-banner-body");
  const lastUpdatedText = document.getElementById("last-updated-text");
  const livePulseDot = document.getElementById("live-pulse-dot");
  const statusAlertDot = document.getElementById("status-alert-dot");
  const statusPopoverBody = document.getElementById("status-popover-body");

  const meta = data.metadata || {};
  const loc = data.location || {};
  const indScale = data.scales?.indian_indicative;
  const tier = indScale?.severityTier || "unavailable";
  const tzLabel = loc.timezoneAbbreviation || loc.timezone || "";
  const timeText = meta.modelTimestamp ? `${formatShortTimestamp(meta.modelTimestamp)} ${tzLabel}`.trim() : "Time unavailable";

  if (lastUpdatedText) {
    const fetchedTime = meta.fetchedAt
      ? new Date(meta.fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : "—";
    const rel = formatRelativeAge(meta.fetchedAt);
    lastUpdatedText.textContent = meta.isDemo
      ? `Sample Profile • ${fetchedTime}`
      : meta.isStale
        ? `Cached ${fetchedTime} (${rel})`
        : `Updated ${fetchedTime}${rel ? ` (${rel})` : ""}`;
  }
  if (livePulseDot) {
    livePulseDot.className = `h-2 w-2 rounded-full ${
      meta.isDemo ? "bg-amber-500" : meta.isStale ? "bg-orange-500" : "bg-emerald-500"
    }`;
  }
  if (statusAlertDot) {
    statusAlertDot.classList.toggle("hidden", !(meta.isDemo || meta.isStale));
  }

  // Banner styling and honest message
  if (banner && bannerBadge && bannerBody) {
    banner.classList.remove("hidden");
    banner.className = "w-full border-b px-4 py-2 text-xs transition-all";
    if (meta.isDemo) {
      banner.classList.add("bg-amber-100", "border-amber-300", "text-amber-950");
      bannerBadge.textContent = "Sample Offline Profile";
      bannerBody.textContent =
        "Showing sample winter smog profile because live data was unavailable — not live measurements.";
    } else if (meta.isStale) {
      banner.classList.add("bg-orange-100", "border-orange-300", "text-orange-950");
      bannerBadge.textContent = "Cached Snapshot";
      bannerBody.textContent = meta.staleReason || "Upstream request failed; showing last successful snapshot.";
    } else if (tier === "severe" || tier === "very_poor" || tier === "poor") {
      banner.classList.add("bg-error-container/90", "border-error/20", "text-on-error-container");
      bannerBadge.textContent = `Elevated Air (${indScale.category})`;
      bannerBody.textContent = `Model forecast for ${loc.label} shows Indicative Indian AQI ~${indScale.value} (${timeText}). Reduce prolonged outdoor exertion and wear a fitted N95 outdoors.`;
    } else {
      banner.classList.add("bg-teal-50", "border-teal-200", "text-teal-950");
      bannerBadge.textContent = "Live Forecast Synced";
      bannerBody.textContent = `${loc.label} • Forecast slot ${timeText}. Tap tabs above to switch between Overview, 24h Forecast, Interventions, and Methodology.`;
    }
  }

  // Provenance Popover
  if (statusPopoverBody) {
    statusPopoverBody.replaceChildren();
    const lines = [
      `Location: ${loc.label || "Unknown"} (Grid ${loc.gridLatitude}°, ${loc.gridLongitude}°)`,
      `Timezone: ${loc.timezone || "UTC"} (${tzLabel || "local"})`,
      `Model Forecast Slot: ${meta.modelTimestamp || "Unavailable"}`,
      `Last Fetched: ${meta.fetchedAt ? new Date(meta.fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : "N/A"}`,
      `Status: ${meta.isDemo ? "Sample Offline Profile (Not Live)" : meta.isStale ? "Stale Cache Fallback" : "Live Model Sync"}`,
      `Sources: ${(meta.sources || []).join("; ")}`,
      `Caveat: ${loc.gridCaveat || "Regional model grid estimate."}`
    ];
    for (const line of lines) {
      statusPopoverBody.appendChild(el("p", "", line));
    }
  }
}

export function renderHeroAndMetrics(data, activeScale) {
  const loc = data.location || {};
  const meta = data.metadata || {};
  const scales = data.scales || {};
  const selectedScale = scales[activeScale] || scales.indian_indicative || {};
  const tierStyle = getTierStyle(selectedScale.severityTier);

  const locLabelEl = document.getElementById("active-location-label");
  const locCoordsEl = document.getElementById("active-location-coords");
  if (locLabelEl) locLabelEl.textContent = loc.label || "Selected Location";
  if (locCoordsEl) {
    const latStr = typeof loc.gridLatitude === "number" ? `${loc.gridLatitude.toFixed(2)}°` : "—";
    const lonStr = typeof loc.gridLongitude === "number" ? `${loc.gridLongitude.toFixed(2)}°` : "—";
    locCoordsEl.textContent = `Grid ~${latStr}, ${lonStr} • ${loc.timezoneAbbreviation || loc.timezone || ""}`.trim();
  }

  const pillEl = document.getElementById("hero-severity-pill");
  const pillTextEl = document.getElementById("hero-severity-text");
  const tsEl = document.getElementById("hero-timestamp-label");
  const valEl = document.getElementById("hero-aqi-value");
  const catEl = document.getElementById("hero-aqi-category");
  const subEl = document.getElementById("hero-scale-subtitle");
  const caveatEl = document.getElementById("hero-scale-caveat");
  const detailEl = document.getElementById("hero-scale-methodology-detail");
  const advisoryEl = document.getElementById("hero-advisory-text");

  if (pillEl) {
    pillEl.className = `inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold tracking-wide uppercase font-mono ${tierStyle.pillBg}`;
  }
  if (pillTextEl) {
    pillTextEl.textContent = meta.isDemo
      ? "Demo Data"
      : selectedScale.status === "indicative_partial"
        ? "Indicative Partial"
        : "Model Forecast";
  }
  if (tsEl) {
    tsEl.textContent = meta.modelTimestamp
      ? `${formatShortTimestamp(meta.modelTimestamp)} ${loc.timezoneAbbreviation || ""}`.trim()
      : "Timestamp unavailable";
  }
  if (valEl) {
    valEl.textContent = selectedScale.value !== null && selectedScale.value !== undefined ? String(selectedScale.value) : "N/A";
  }
  if (catEl) {
    catEl.textContent = (selectedScale.category || "Unavailable").toUpperCase();
    catEl.className = `font-display text-lg font-bold leading-tight uppercase ${tierStyle.text}`;
  }
  if (subEl) {
    subEl.textContent = selectedScale.scaleName || "Indicative Indian AQI (model-derived)";
  }
  if (caveatEl) {
    caveatEl.textContent =
      activeScale === "indian_indicative"
        ? "Hourly Open-Meteo CAMS model estimate • Not official CPCB station data."
        : `${selectedScale.scaleName || "Model AQI"} from Open-Meteo CAMS grid.`;
  }
  if (detailEl) {
    detailEl.textContent =
      selectedScale.methodologyNote ||
      "Model-derived estimate from Open-Meteo hourly CAMS concentrations; not official CPCB station data.";
  }
  if (advisoryEl) {
    advisoryEl.textContent =
      selectedScale.guidance ||
      data.scales?.indian_indicative?.guidance ||
      "Check available pollutant concentrations and local advisories before prolonged outdoor exertion.";
  }

  // Render Wind- & AQI-reactive Vector Companion + Dynamic Sky Scene
  const windVal = data.weather?.windSpeed?.value ?? null;
  renderVayuBot(selectedScale.severityTier || "unavailable", windVal, selectedScale.category);

  // Render 6 Physical Metrics Cards
  const grid = document.getElementById("pollutant-metrics-grid");
  if (grid) {
    grid.replaceChildren();
    const p = data.pollutants || {};
    const w = data.weather || {};

    const cards = [
      {
        title: "PM2.5",
        metric: p.pm2_5,
        badge: p.pm2_5?.value !== null ? (p.pm2_5.value > 60 ? "Elevated" : "Lower") : "Unavailable",
        badgeClass: p.pm2_5?.value > 90 ? "text-error" : p.pm2_5?.value > 60 ? "text-amber-700" : "text-emerald-700",
        note: "Fine particulates (model)"
      },
      {
        title: "PM10",
        metric: p.pm10,
        badge: p.pm10?.value !== null ? (p.pm10.value > 100 ? "Elevated" : "Lower") : "Unavailable",
        badgeClass: p.pm10?.value > 250 ? "text-error" : p.pm10?.value > 100 ? "text-amber-700" : "text-emerald-700",
        note: "Coarse dust (model)"
      },
      {
        title: "NO₂",
        metric: p.no2,
        badge: p.no2?.value !== null ? (p.no2.value > 80 ? "Elevated" : "Moderate/Low") : "Unavailable",
        badgeClass: p.no2?.value > 80 ? "text-amber-700" : "text-slate-600",
        note: "Combustion gas (model)"
      },
      {
        title: "O₃",
        metric: p.o3,
        badge: p.o3?.value !== null ? (p.o3.value > 100 ? "Elevated" : "Standard") : "Unavailable",
        badgeClass: p.o3?.value > 100 ? "text-amber-700" : "text-slate-600",
        note: "Ground ozone (model)"
      },
      {
        title: "CO",
        metric: p.co,
        badge: p.co?.value !== null ? (p.co.value > 2 ? "Elevated" : "Lower") : "Unavailable",
        badgeClass: p.co?.value > 2 ? "text-amber-700" : "text-emerald-700",
        note: "Carbon monoxide (model)"
      }
    ];

    for (const c of cards) {
      const m = c.metric || {};
      const subTier = getTierStyle(m.subIndexTier);
      const card = el("div", "p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/60 flex flex-col justify-between gap-1");
      card.title = `${c.title} • Source: ${m.source || "Open-Meteo"} • ${m.averagingNote || ""} • Timestamp: ${m.timestamp || "N/A"}`;

      const top = el("div", "flex items-center justify-between text-slate-600 text-[11px] gap-1");
      top.appendChild(el("span", "font-semibold text-slate-800", c.title));
      const badgeLabel =
        m.subIndex !== null && m.subIndex !== undefined
          ? `SI ${m.subIndex}`
          : c.badge;
      const badgeCls =
        m.subIndex !== null && m.subIndex !== undefined
          ? subTier.text
          : c.badgeClass;
      top.appendChild(el("span", `font-bold font-mono text-[10px] ${badgeCls}`, badgeLabel));

      const mid = el("div", "my-0.5 flex items-baseline gap-1");
      const valTxt = m.value !== null && m.value !== undefined ? String(m.value) : "N/A";
      mid.appendChild(el("span", "font-mono text-xl font-bold text-slate-900", valTxt));
      mid.appendChild(el("span", "text-[10px] text-slate-500 font-mono", m.unit || ""));

      const botText =
        m.status === "unavailable"
          ? "Unavailable"
          : m.rollingAvg !== null && m.rollingAvg !== undefined
            ? `${m.rollingHours || 1}h avg: ${m.rollingAvg} (${m.subIndexCategory})`
            : c.note;
      const bot = el("div", "text-[10px] text-slate-600 truncate font-mono", botText);

      card.append(top, mid, bot);
      grid.appendChild(card);
    }

    // 6th Card: Surface Wind & Weather
    const windCard = el("div", "p-2.5 rounded-lg bg-surface-container-low border border-outline-variant/60 flex flex-col justify-between");
    const ws = w.windSpeed?.value;
    const temp = w.temperature?.value;
    const hum = w.humidity?.value;
    windCard.title = `Weather Source: ${w.windSpeed?.source || "Open-Meteo Weather"} • Temp: ${temp ?? "N/A"}°C • Humidity: ${hum ?? "N/A"}%`;

    const wTop = el("div", "flex items-center justify-between text-slate-600 text-[11px]");
    wTop.appendChild(el("span", "font-semibold", "Wind / Weather"));
    wTop.appendChild(
      el(
        "span",
        `font-bold font-mono text-[10px] ${ws !== null && ws < 5 ? "text-amber-700" : "text-teal-700"}`,
        ws !== null ? (ws < 5 ? "Low Wind" : "Breezy") : "N/A"
      )
    );
    const wMid = el("div", "my-1.5 flex items-baseline gap-1");
    wMid.appendChild(el("span", "font-mono text-xl font-bold text-slate-900", ws !== null && ws !== undefined ? String(ws) : "N/A"));
    wMid.appendChild(
      el(
        "span",
        "text-[10px] text-slate-500 font-mono",
        ws !== null ? `km/h ${w.windDirectionCompass || ""}`.trim() : ""
      )
    );
    const wBotText =
      temp !== null || hum !== null
        ? `${temp !== null ? `${temp}°C` : "—"} • ${hum !== null ? `${hum}% RH` : "—"}`
        : "Weather unavailable";
    windCard.append(wTop, wMid, el("div", "text-[10px] text-slate-500 truncate", wBotText));
    grid.appendChild(windCard);
  }

  // Availability & 8-pollutant coverage footnote
  const availNote = document.getElementById("metrics-availability-note");
  const gridCaveatEl = document.getElementById("metrics-grid-caveat");
  const cpcbSummary = document.getElementById("cpcb-coverage-summary");
  const ind = scales.indian_indicative || {};
  const so2Val = data.pollutants?.so2?.value;

  if (availNote) {
    availNote.textContent = `SO₂: ${so2Val !== null && so2Val !== undefined ? `${so2Val} µg/m³` : "Unavailable"} • NH₃ & Pb: Unavailable from Open-Meteo CAMS (${ind.availablePollutants?.length || 0}/8 CPCB pollutants)`;
  }
  if (gridCaveatEl) {
    gridCaveatEl.textContent = meta.isDemo
      ? "Sample Demonstration Dataset"
      : `Model Grid (${loc.gridLatitude ?? "—"}°, ${loc.gridLongitude ?? "—"}°)`;
  }
  if (cpcbSummary) {
    const availList = (ind.availablePollutants || []).map((k) => k.toUpperCase()).join(", ") || "None";
    const missList = (ind.missingPollutants || []).map((k) => k.toUpperCase()).join(", ") || "None";
    cpcbSummary.textContent = `8-Pollutant CPCB Reference Coverage → Supplied via Open-Meteo CAMS (hourly model): [${availList}] | Unavailable from provider: [${missList}] | Status: ${ind.status || "unavailable"}`;
  }

  renderForecastBars(data, activeScale);
}

export function renderVayuBot(severityTier = "unavailable", windSpeedKmh = null, categoryLabel = "") {
  const theme = getBotTheme(severityTier);
  const tierStyle = getTierStyle(severityTier);
  const wind = getWindSpeedProfile(windSpeedKmh);

  const accentBar = document.getElementById("hero-aqi-accent-bar");
  if (accentBar) {
    accentBar.className = `absolute top-0 left-0 right-0 h-1.5 transition-colors ${tierStyle.bar}`;
  }

  const stage = document.getElementById("vayubot-stage");
  const spriteBox = document.getElementById("vayubot-sprite-box");
  const statusBadge = document.getElementById("vayubot-status-badge");
  const maskCue = document.getElementById("vayubot-mask-cue");
  const windText = document.getElementById("vayubot-wind-text");
  const sceneImg = document.getElementById("hero-aqi-scene-img");
  const sceneTag = document.getElementById("hero-aqi-scene-tag");

  if (stage) {
    stage.className = `mt-3.5 p-3 rounded-xl border flex items-center gap-3.5 transition-colors ${theme.stageClass}`;
    stage.dataset.aqiTier = severityTier;
  }

  if (spriteBox) {
    spriteBox.replaceChildren();

    // Inner clipped sky backdrop so clouds/haze stay neatly framed while Vayu can leap & dance out of the box!
    const skyBackdrop = document.createElement("div");
    skyBackdrop.className = "absolute inset-0 rounded-xl overflow-hidden border border-black/10 shadow-xs";
    skyBackdrop.style.background = theme.skyBg;

    for (let i = 0; i < theme.hazeCount; i++) {
      const mote = document.createElement("span");
      mote.className = "pixel-mote";
      mote.style.top = `${12 + ((i * 17) % 68)}px`;
      mote.style.left = `${(i * 11) % 34}px`;
      mote.style.backgroundColor = theme.accent;
      mote.style.animationDelay = `${(i * 0.38).toFixed(2)}s`;
      skyBackdrop.appendChild(mote);
    }

    const svg = buildSmoothCompanionSvg(severityTier, windSpeedKmh, 102);
    spriteBox.append(skyBackdrop, svg);

    // Interactive click-to-dance companion reaction
    spriteBox.onclick = () => {
      const bodyGrp = svg.querySelector(".vayu-body-group");
      if (!bodyGrp) return;
      bodyGrp.classList.remove("vayu-cheer-burst");
      void bodyGrp.offsetWidth;
      bodyGrp.classList.add("vayu-cheer-burst");
      setTimeout(() => bodyGrp.classList.remove("vayu-cheer-burst"), 700);
    };
  }

  if (statusBadge) {
    statusBadge.className = `px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase ${theme.badgeClass}`;
    statusBadge.textContent = theme.statusLabel;
  }

  if (maskCue) {
    maskCue.textContent = theme.maskCue;
  }

  if (windText) {
    windText.textContent = `Wind dispersion: ${wind.label}`;
  }

  if (sceneImg && theme.sceneImage) {
    sceneImg.src = theme.sceneImage;
    sceneImg.alt = theme.sceneAlt || "Atmospheric city skyline reflecting air quality";
  }
  if (sceneTag) {
    sceneTag.textContent = categoryLabel ? `${categoryLabel} Atmosphere` : "Air Scene";
  }
}

export function renderCompanionPlaybook(playbook, onQuickPrompt) {
  const greetingEl = document.getElementById("companion-greeting-text");
  const windEl = document.getElementById("companion-wind-insight");
  const gridEl = document.getElementById("companion-playbook-grid");
  const chipsRow = document.getElementById("chat-quick-prompts");
  if (!playbook || !gridEl) return;

  if (greetingEl) greetingEl.textContent = playbook.greeting || "";
  if (windEl) windEl.textContent = [playbook.windInsight, playbook.weatherNote].filter(Boolean).join(" ");

  gridEl.replaceChildren();
  for (const step of playbook.steps || []) {
    const card = el(
      "div",
      "p-3 rounded-lg bg-white border border-teal-200/70 shadow-2xs space-y-1 interactive-card"
    );
    card.appendChild(el("div", "text-[10px] font-mono font-bold uppercase tracking-wide text-primary", step.phase));
    card.appendChild(el("div", "font-display text-xs font-bold text-slate-900 leading-snug", step.title));
    card.appendChild(el("p", "text-[11px] text-slate-600 leading-relaxed", step.detail));
    gridEl.appendChild(card);
  }

  // Update AI Assistant quick prompt chips dynamically for the active persona
  if (chipsRow && Array.isArray(playbook.quickPrompts) && playbook.quickPrompts.length > 0 && typeof onQuickPrompt === "function") {
    chipsRow.replaceChildren();
    const allPrompts = [...playbook.quickPrompts, "What is the difference between AQI and PM2.5?"];
    for (const q of allPrompts) {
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

export function renderForecastBars(data, activeScale) {
  const container = document.getElementById("forecast-bars-container");
  const bestLegend = document.getElementById("forecast-best-legend");
  const worstLegend = document.getElementById("forecast-worst-legend");
  const sourceTag = document.getElementById("forecast-source-tag");
  if (!container) return;

  container.replaceChildren();
  const hourly = Array.isArray(data.hourlyForecast) ? data.hourlyForecast : [];
  if (sourceTag) {
    sourceTag.textContent = data.metadata?.isDemo
      ? "Demonstration Forecast Curve"
      : "Open-Meteo CAMS Hourly Forecast";
  }

  if (hourly.length === 0) {
    container.appendChild(
      el("div", "col-span-full text-xs text-slate-500 py-4 text-center", "Hourly forecast trajectory unavailable.")
    );
    return;
  }

  // Pick up to 8 evenly spaced hours across the 24h window
  const step = Math.max(1, Math.floor(hourly.length / 8));
  const samples = [];
  for (let i = 0; i < hourly.length && samples.length < 8; i += step) {
    samples.push(hourly[i]);
  }

  const getMetricForScale = (h) => {
    if (activeScale === "european_aqi") return h.europeanAqi;
    if (activeScale === "us_aqi") return h.usAqi;
    return h.indianIndicativeAqi ?? h.pm2_5;
  };

  const vals = samples.map(getMetricForScale).filter((v) => typeof v === "number");
  const maxVal = vals.length ? Math.max(...vals, 1) : 100;
  const minVal = vals.length ? Math.min(...vals) : null;

  let minHour = null;
  let maxHour = null;
  for (const s of samples) {
    const v = getMetricForScale(s);
    if (v === minVal && minHour === null) minHour = s.hourLabel;
    if (v === maxVal && maxHour === null) maxHour = s.hourLabel;
  }

  if (bestLegend) bestLegend.textContent = minHour ? `Lower Hour (${minHour})` : "Lower-Concentration Hour";
  if (worstLegend) worstLegend.textContent = maxHour ? `Peak Hour (${maxHour})` : "Peak Forecast Hour";

  for (const s of samples) {
    const val = getMetricForScale(s);
    const col = el("div", "flex flex-col items-center justify-end gap-1 h-24");

    let barColor = "bg-slate-400 text-white";
    if (typeof val === "number") {
      if (val === minVal) barColor = "bg-emerald-500 text-white ring-2 ring-emerald-700/40";
      else if (val === maxVal) barColor = "bg-rose-700 text-white";
      else if (activeScale === "european_aqi") {
        barColor = val <= 40 ? "bg-teal-500 text-white" : val <= 60 ? "bg-amber-400 text-slate-900" : "bg-orange-500 text-white";
      } else {
        barColor = val <= 100 ? "bg-teal-500 text-white" : val <= 200 ? "bg-amber-400 text-slate-900" : val <= 300 ? "bg-orange-500 text-white" : "bg-error text-white";
      }
    }

    const ratio = typeof val === "number" ? Math.max(0.22, Math.min(1, val / maxVal)) : 0.25;
    const heightPx = Math.round(ratio * 72);
    const bar = el(
      "div",
      `w-full rounded-t flex items-end justify-center pb-1 text-[10px] font-bold transition-all ${barColor}`,
      val !== null && val !== undefined ? String(val) : "—"
    );
    bar.style.height = `${heightPx}px`;
    bar.title = `${s.hourLabel}: Value ${val ?? "N/A"} | PM2.5: ${s.pm2_5 ?? "N/A"} µg/m³ | Wind: ${s.windSpeed ?? "N/A"} km/h`;

    const lbl = el(
      "span",
      `text-[10px] ${s.hourLabel === minHour ? "text-emerald-800 font-bold" : s.hourLabel === maxHour ? "text-error font-bold" : "text-slate-600"}`,
      s.hourLabel
    );

    col.append(bar, lbl);
    container.appendChild(col);
  }
}

export function renderActionPlan(actionPlan, metadata) {
  const summaryEl = document.getElementById("action-plan-summary");
  const syncBadge = document.getElementById("action-plan-sync-badge");
  const blocksEl = document.getElementById("action-plan-blocks");
  if (!blocksEl) return;

  if (summaryEl) {
    summaryEl.textContent = actionPlan?.summaryNote || "Chronological household guidance based on available data.";
  }
  if (syncBadge) {
    syncBadge.textContent = metadata?.isDemo
      ? "Demo Forecast"
      : actionPlan?.hasForecastData
        ? `Synced: ${formatShortTimestamp(metadata?.modelTimestamp)}`
        : "General Precautions";
  }

  blocksEl.replaceChildren();
  const blocks = actionPlan?.blocks || [];

  for (const b of blocks) {
    const isBest = b.periodKey === actionPlan.bestWindowKey;
    const tierStyle = getTierStyle(b.severityTier);

    const card = el(
      "article",
      `p-3.5 rounded-lg border-l-4 transition-colors ${
        isBest ? "bg-teal-50/70 border-emerald-600" : `bg-surface-container-low/70 ${tierStyle.border}`
      }`
    );

    const header = el("div", "flex flex-wrap items-center justify-between gap-2 text-xs");
    const leftMeta = el("div", "flex flex-wrap items-center gap-1.5");
    leftMeta.appendChild(el("span", "font-mono font-bold text-slate-900", `${b.title} (${b.timeRange})`));
    leftMeta.appendChild(
      el(
        "span",
        `px-2 py-0.5 rounded text-[10px] font-bold uppercase ${isBest ? "bg-emerald-100 text-emerald-900" : tierStyle.pillBg}`,
        b.statusLabel
      )
    );
    leftMeta.appendChild(
      el("span", "px-1.5 py-0.5 rounded text-[10px] font-mono bg-white border border-outline-variant text-slate-600", b.basis)
    );

    header.appendChild(leftMeta);
    header.appendChild(el("span", "text-slate-600 text-[11px] font-mono", b.metricsSummary));

    // Compact scannable summary (1 primary action + 1 activity to reconsider)
    const quickGrid = el("div", "mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs");
    const primaryRec = (b.recommendedActivities || [])[0] || "Follow standard precautions.";
    const primaryAvoid = (b.activitiesToReconsider || [])[0] || "Minimize unnecessary exposure.";

    const doBox = el("div", "text-slate-700 leading-snug");
    doBox.append(el("strong", "text-teal-900", "Guidance: "), document.createTextNode(primaryRec));

    const avoidBox = el("div", "text-slate-700 leading-snug");
    avoidBox.append(el("strong", "text-slate-900", "Reconsider: "), document.createTextNode(primaryAvoid));

    quickGrid.append(doBox, avoidBox);

    // Progressive disclosure for extra precautions + reasoning
    const detailsEl = document.createElement("details");
    detailsEl.className = "mt-2 text-[11px] text-slate-600";
    if (isBest) detailsEl.open = true;

    const summaryEl = el(
      "summary",
      "cursor-pointer font-medium text-primary hover:underline select-none",
      "Additional precautions & reasoning"
    );
    detailsEl.appendChild(summaryEl);

    const extraWrap = el("div", "mt-1.5 pt-1.5 border-t border-outline-variant/60 space-y-1.5 leading-relaxed");
    const extraBullets = [
      ...(b.recommendedActivities || []).slice(1),
      ...(b.precautions || []),
      ...(b.activitiesToReconsider || []).slice(1).map((item) => `Reconsider: ${item}`)
    ];
    if (extraBullets.length > 0) {
      const ul = el("ul", "list-disc list-inside space-y-0.5 text-slate-700");
      for (const item of extraBullets) ul.appendChild(el("li", "", item));
      extraWrap.appendChild(ul);
    }
    if (b.reasoning) {
      const rP = el("p", "text-slate-600");
      rP.append(el("strong", "text-slate-800", "Why: "), document.createTextNode(b.reasoning));
      extraWrap.appendChild(rP);
    }
    detailsEl.appendChild(extraWrap);

    card.append(header, quickGrid, detailsEl);
    blocksEl.appendChild(card);
  }
}

export function renderInterventions(interventions = [], activeFilter = "all") {
  const container = document.getElementById("interventions-container");
  if (!container) return;

  container.replaceChildren();

  // Update "All (N)" filter count dynamically
  const allBtn = document.querySelector('.filter-btn[data-filter="all"]');
  if (allBtn) allBtn.textContent = `All (${interventions.length})`;

  for (let idx = 0; idx < interventions.length; idx++) {
    const item = interventions[idx];
    const isVisible = activeFilter === "all" || item.pillar === activeFilter;

    const card = el(
      "article",
      `intervention-card ${item.pillar} p-5 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-xs flex-col gap-4`
    );
    card.style.display = isVisible ? "flex" : "none";

    // Top row
    const topRow = el("div", "flex flex-wrap items-center justify-between gap-2");
    const leftTags = el("div", "flex flex-wrap items-center gap-2");
    const prioClass =
      item.severityTier === "high"
        ? "bg-error-container text-error"
        : item.severityTier === "moderate"
          ? "bg-amber-100 text-amber-900"
          : "bg-teal-100 text-teal-900";

    leftTags.appendChild(el("span", `px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase ${prioClass}`, item.priorityLabel));
    leftTags.appendChild(el("span", "text-xs text-slate-600 font-medium", item.pillarLabel));
    leftTags.appendChild(el("span", "text-xs text-slate-500", `• ${item.timingWindow}`));

    const basisBadge = el(
      "span",
      "px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-900 text-[11px] font-mono font-medium",
      item.basis
    );
    topRow.append(leftTags, basisBadge);

    // Title & What to do
    const titleWrap = el("div", "space-y-1.5");
    titleWrap.appendChild(el("h3", "font-display text-sm font-bold text-slate-900", item.title));
    titleWrap.appendChild(el("p", "text-xs text-slate-700 leading-relaxed", item.whatToDo));

    // Explainable Impact Dimension Box (concise; detailed data triggers tucked inside expandable methodology)
    const impactBox = el("div", "p-3 rounded-lg bg-surface-container-low border border-outline-variant/60 space-y-1 text-xs");
    const dimRow = el("div", "flex flex-wrap items-center justify-between gap-2");
    dimRow.appendChild(el("span", "font-semibold text-slate-800", "Impact Dimension:"));
    dimRow.appendChild(el("span", "font-mono font-bold text-primary", item.impactDimension));
    impactBox.appendChild(dimRow);
    impactBox.appendChild(el("p", "text-[11px] text-slate-700 leading-relaxed", item.expectedBenefit));

    // Expandable "Why this recommendation?" & Methodology Accordion
    const accWrap = el("div", "border-t border-outline-variant pt-2.5");
    const panelId = `rationale-panel-${idx}`;
    const accBtn = el(
      "button",
      "rationale-toggle text-xs font-semibold text-primary hover:text-teal-900 flex items-center justify-between w-full text-left py-1 focus-visible:ring-2 focus-visible:ring-primary rounded"
    );
    accBtn.type = "button";
    accBtn.setAttribute("aria-expanded", "false");
    accBtn.setAttribute("aria-controls", panelId);

    const btnLeft = el("span", "flex items-center gap-1.5");
    const sciIcon = el("span", "material-symbols-outlined text-sm", "science");
    sciIcon.setAttribute("aria-hidden", "true");
    btnLeft.append(sciIcon, el("span", "", "Why this recommendation? Data, Assumptions & Limitations"));

    const expandIcon = el("span", "material-symbols-outlined text-sm", "expand_more");
    expandIcon.setAttribute("aria-hidden", "true");
    accBtn.append(btnLeft, expandIcon);

    const panel = el(
      "div",
      "hidden mt-2 p-3 rounded-md bg-surface-container-low text-[11px] text-slate-700 space-y-1.5 font-mono leading-relaxed"
    );
    panel.id = panelId;

    const addDetail = (label, text) => {
      const row = el("div", "");
      row.append(el("strong", "text-slate-900", `${label}: `), document.createTextNode(text || ""));
      panel.appendChild(row);
    };
    addDetail("Influencing data", item.dataInfluenced);
    addDetail("Why recommended", item.whyRecommended);
    addDetail("Method / Relationship", item.formulaOrMethod);
    addDetail("Assumptions", item.assumptions);
    addDetail("Units / Metric", item.units);
    addDetail("Source", item.source);
    addDetail("Limitations", item.limitations);

    accBtn.addEventListener("click", () => {
      const isHidden = panel.classList.contains("hidden");
      panel.classList.toggle("hidden", !isHidden);
      accBtn.setAttribute("aria-expanded", String(isHidden));
      expandIcon.textContent = isHidden ? "expand_less" : "expand_more";
    });

    accWrap.append(accBtn, panel);
    card.append(topRow, titleWrap, impactBox, accWrap);
    container.appendChild(card);
  }
}

export function renderChecklist(items = [], checkedIds = new Set(), onToggle) {
  const container = document.getElementById("checklist-container");
  if (!container) return;

  container.replaceChildren();

  for (const item of items) {
    const label = el(
      "label",
      "flex items-start gap-2.5 p-2.5 rounded-lg bg-surface-container-low/60 hover:bg-surface-container-low transition-colors cursor-pointer border border-transparent hover:border-outline-variant"
    );

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "defense-check mt-0.5 h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary accent-primary cursor-pointer";
    checkbox.checked = checkedIds.has(item.id);
    checkbox.dataset.itemId = item.id;
    checkbox.dataset.weight = String(item.weight);

    const textCol = el("div", "flex-1 flex flex-col gap-0.5");
    textCol.appendChild(el("span", "font-medium text-slate-900 leading-snug", item.label));

    const statusSub = el(
      "span",
      `text-[10px] font-mono ${checkbox.checked ? "text-teal-700 font-semibold" : "text-slate-500"}`,
      checkbox.checked ? `+${item.weight} pts (Completed)` : `+${item.weight} pts pending`
    );
    textCol.appendChild(statusSub);

    checkbox.addEventListener("change", () => {
      statusSub.textContent = checkbox.checked ? `+${item.weight} pts (Completed)` : `+${item.weight} pts pending`;
      statusSub.className = `text-[10px] font-mono ${checkbox.checked ? "text-teal-700 font-semibold" : "text-slate-500"}`;
      onToggle(item.id, checkbox.checked);
    });

    label.append(checkbox, textCol);
    container.appendChild(label);
  }

  updateChecklistScoreDisplay(items, checkedIds);
}

export function updateChecklistScoreDisplay(items = [], checkedIds = new Set()) {
  let totalWeight = 0;
  let completedWeight = 0;
  let pendingCount = 0;

  for (const item of items) {
    const w = Number(item.weight || 0);
    totalWeight += w;
    if (checkedIds.has(item.id)) completedWeight += w;
    else pendingCount++;
  }

  const score = totalWeight > 0 ? Math.round((completedWeight / totalWeight) * 100) : 0;

  const display = document.getElementById("defense-score-display");
  const bar = document.getElementById("defense-progress-bar");
  const roleEl = document.getElementById("defense-progress-role");
  const statusText = document.getElementById("defense-status-text");
  const pendingText = document.getElementById("defense-pending-text");

  if (display) display.textContent = `${score} / 100`;
  if (bar) bar.style.width = `${score}%`;
  if (roleEl) roleEl.setAttribute("aria-valuenow", String(score));

  if (pendingText) {
    pendingText.textContent =
      pendingCount === 0
        ? "All household actions completed"
        : `${pendingCount} action${pendingCount > 1 ? "s" : ""} remaining`;
  }

  if (statusText) {
    statusText.replaceChildren();
    statusText.appendChild(document.createTextNode("Status: "));
    const strong = el(
      "strong",
      score === 100
        ? "text-emerald-700 font-semibold"
        : score >= 60
          ? "text-teal-700 font-semibold"
          : "text-amber-700 font-semibold",
      score === 100 ? "Checklist Complete" : score >= 60 ? "In Progress" : "Needs Attention"
    );
    statusText.appendChild(strong);
  }

  return { score, pendingCount, total: items.length };
}

export function appendUserChatBubble(container, text) {
  const wrap = el("div", "flex flex-col items-end gap-1");
  const bubble = el("div", "max-w-[88%] p-3 rounded-xl rounded-tr-xs bg-primary text-white leading-relaxed", text);
  const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  wrap.append(bubble, el("span", "text-[10px] text-slate-500 font-mono", `${timeStr} • You`));
  container.appendChild(wrap);
  container.scrollTop = container.scrollHeight;
}

export function appendAssistantChatBubble(container, responsePayload) {
  const s = responsePayload?.structured || {};
  const isFallback = Boolean(responsePayload?.isFallback);

  const wrap = el("div", "flex flex-col items-start gap-1");
  const borderClass =
    s.cautionLevel === "high" ? "border-error" : s.cautionLevel === "low" ? "border-emerald-600" : "border-teal-600";

  const card = el(
    "div",
    `max-w-[98%] p-3.5 rounded-xl rounded-tl-xs bg-surface-container-low text-slate-800 leading-relaxed border-l-4 ${borderClass} space-y-2`
  );

  // Header badges
  const head = el("div", "flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono");
  const modeBadge = el(
    "span",
    `font-bold uppercase px-1.5 py-0.5 rounded ${isFallback ? "bg-amber-100 text-amber-900" : "bg-teal-100 text-teal-900"}`,
    isFallback ? "Rule-Based Fallback (Gemini Unavailable)" : `Gemini AI (${responsePayload.model || "configured"})`
  );
  const cautionBadge = el("span", "text-slate-600 uppercase font-semibold", `Caution: ${s.cautionLevel || "moderate"}`);
  head.append(modeBadge, cautionBadge);
  card.appendChild(head);

  if (isFallback && responsePayload.fallbackReason) {
    card.appendChild(el("div", "text-[10px] text-amber-900 font-mono", responsePayload.fallbackReason));
  }

  // Structured sections
  const addSection = (title, body) => {
    if (!body) return;
    const p = el("p", "text-xs leading-relaxed text-slate-800");
    p.append(el("strong", "text-slate-900", `${title}: `), document.createTextNode(body));
    card.appendChild(p);
  };

  addSection("Direct Answer", s.directAnswer);
  addSection("Recommendation", s.recommendation);
  addSection("Reasoning", s.reasoning);
  addSection("Data Used", s.relevantDataUsed);
  addSection("Limitations", s.limitations);

  if (Array.isArray(s.sources) && s.sources.length > 0) {
    addSection("Sources", s.sources.join(" • "));
  }
  if (s.medicalDisclaimer) {
    card.appendChild(el("p", "text-[10px] text-slate-600 italic", s.medicalDisclaimer));
  }

  // Copy Bar
  const copyBar = el(
    "div",
    "p-2 rounded bg-surface-container-lowest border border-outline-variant/60 text-[11px] text-teal-900 flex items-center justify-between gap-2"
  );
  const copyStatus = el("span", "font-mono text-[10px] text-slate-600", "Copy structured summary");
  const copyBtn = el(
    "button",
    "text-slate-500 hover:text-slate-900 p-1 rounded focus-visible:ring-2 focus-visible:ring-primary flex items-center gap-1"
  );
  copyBtn.type = "button";
  copyBtn.title = "Copy assistant response";
  copyBtn.setAttribute("aria-label", "Copy assistant response");
  const copyIcon = el("span", "material-symbols-outlined text-sm", "content_copy");
  copyIcon.setAttribute("aria-hidden", "true");
  copyBtn.appendChild(copyIcon);

  const plainTextToCopy = [
    `Direct Answer: ${s.directAnswer || ""}`,
    `Recommendation: ${s.recommendation || ""}`,
    `Reasoning: ${s.reasoning || ""}`,
    `Data Used: ${s.relevantDataUsed || ""}`,
    `Limitations: ${s.limitations || ""}`
  ].join("\n");

  copyBtn.addEventListener("click", async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
      await navigator.clipboard.writeText(plainTextToCopy);
      copyIcon.textContent = "check";
      copyStatus.textContent = "Copied!";
    } catch {
      copyStatus.textContent = "Copy blocked by browser permissions";
    } finally {
      setTimeout(() => {
        copyIcon.textContent = "content_copy";
        copyStatus.textContent = "Copy structured summary";
      }, 1800);
    }
  });

  copyBar.append(copyStatus, copyBtn);
  card.appendChild(copyBar);

  const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  wrap.append(
    card,
    el(
      "span",
      "text-[10px] text-slate-500 font-mono ml-1",
      `${timeStr} • ${isFallback ? "Deterministic Fallback" : "Gemini Structured Output"}`
    )
  );
  container.appendChild(wrap);
  container.scrollTop = container.scrollHeight;
}
