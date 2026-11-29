/**
 * Forecast Trajectory, Chronological Action Plan, and 3-Pillar Interventions Renderers.
 */

import { el, formatShortTimestamp, getTierStyle, setText } from "./domUtils.js";

function getMetricForScale(entry, activeScale) {
  if (activeScale === "european_aqi") return entry.europeanAqi;
  if (activeScale === "us_aqi") return entry.usAqi;
  return typeof entry.indianIndicativeAqi === "number" ? entry.indianIndicativeAqi : entry.pm2_5;
}

function getForecastBarColor(val, minVal, maxVal, activeScale) {
  if (typeof val !== "number") return "bg-slate-400 text-white";
  if (val === minVal) return "bg-emerald-500 text-white ring-2 ring-emerald-700/40";
  if (val === maxVal) return "bg-rose-700 text-white";
  if (activeScale === "european_aqi") {
    if (val <= 40) return "bg-teal-500 text-white";
    return val <= 60 ? "bg-amber-400 text-slate-900" : "bg-orange-500 text-white";
  }
  if (val <= 100) return "bg-teal-500 text-white";
  if (val <= 200) return "bg-amber-400 text-slate-900";
  return val <= 300 ? "bg-orange-500 text-white" : "bg-error text-white";
}

function sampleForecastHours(hourly) {
  const step = Math.max(1, Math.floor(hourly.length / 8));
  const samples = [];
  for (let i = 0; i < hourly.length && samples.length < 8; i += step) {
    samples.push(hourly[i]);
  }
  return samples;
}

function createForecastColumn(s, activeScale, minVal, maxVal, minHour, maxHour) {
  const val = getMetricForScale(s, activeScale);
  const col = el("div", "flex flex-col items-center justify-end gap-1 h-24");
  const ratio = typeof val === "number" ? Math.max(0.22, Math.min(1, val / maxVal)) : 0.25;
  const barText = val !== null && val !== undefined ? String(val) : "—";
  const bar = el(
    "div",
    `w-full rounded-t flex items-end justify-center pb-1 text-[10px] font-bold transition-all ${getForecastBarColor(val, minVal, maxVal, activeScale)}`,
    barText
  );
  bar.style.height = `${Math.round(ratio * 72)}px`;
  bar.title = `${s.hourLabel}: Value ${barText} | PM2.5: ${s.pm2_5 ?? "N/A"} µg/m³ | Wind: ${s.windSpeed ?? "N/A"} km/h`;

  const lblTone = s.hourLabel === minHour ? "text-emerald-800 font-bold" : s.hourLabel === maxHour ? "text-error font-bold" : "text-slate-600";
  col.append(bar, el("span", `text-[10px] ${lblTone}`, s.hourLabel));
  return col;
}

function resolveLegendHours(samples, activeScale, minVal, maxVal) {
  let minHour = null;
  let maxHour = null;
  for (const s of samples) {
    const val = getMetricForScale(s, activeScale);
    if (val === minVal && minHour === null) minHour = s.hourLabel;
    if (val === maxVal && maxHour === null) maxHour = s.hourLabel;
  }
  return { minHour, maxHour };
}

export function renderForecastBars(data, activeScale) {
  const container = document.getElementById("forecast-bars-container");
  if (!container) return;

  container.replaceChildren();
  const hourly = Array.isArray(data.hourlyForecast) ? data.hourlyForecast : [];
  const meta = data.metadata || {};
  setText("forecast-source-tag", meta.isDemo ? "Demonstration Forecast Curve" : "Open-Meteo CAMS Hourly Forecast");

  if (hourly.length === 0) {
    container.appendChild(el("div", "col-span-full text-xs text-slate-500 py-4 text-center", "Hourly forecast trajectory unavailable."));
    return;
  }

  const samples = sampleForecastHours(hourly);
  const vals = samples.map((h) => getMetricForScale(h, activeScale)).filter((v) => typeof v === "number");
  const maxVal = vals.length ? Math.max(...vals, 1) : 100;
  const minVal = vals.length ? Math.min(...vals) : null;
  const { minHour, maxHour } = resolveLegendHours(samples, activeScale, minVal, maxVal);

  setText("forecast-best-legend", minHour ? `Lower Hour (${minHour})` : "Lower-Concentration Hour");
  setText("forecast-worst-legend", maxHour ? `Peak Hour (${maxHour})` : "Peak Forecast Hour");

  for (const s of samples) {
    container.appendChild(createForecastColumn(s, activeScale, minVal, maxVal, minHour, maxHour));
  }
}

function createActionBlockCard(b, isBest) {
  const tierStyle = getTierStyle(b.severityTier);
  const cardBg = isBest ? "bg-teal-50/70 border-emerald-600" : `bg-surface-container-low/70 ${tierStyle.border}`;
  const card = el("article", `p-3.5 rounded-lg border-l-4 transition-colors ${cardBg}`);

  const header = el("div", "flex flex-wrap items-center justify-between gap-2 text-xs");
  const leftMeta = el("div", "flex flex-wrap items-center gap-1.5");
  leftMeta.appendChild(el("span", "font-mono font-bold text-slate-900", `${b.title} (${b.timeRange})`));
  leftMeta.appendChild(el("span", `px-2 py-0.5 rounded text-[10px] font-bold uppercase ${isBest ? "bg-emerald-100 text-emerald-900" : tierStyle.pillBg}`, b.statusLabel));
  leftMeta.appendChild(el("span", "px-1.5 py-0.5 rounded text-[10px] font-mono bg-white border border-outline-variant text-slate-600", b.basis));
  header.append(leftMeta, el("span", "text-slate-600 text-[11px] font-mono", b.metricsSummary));

  const recs = b.recommendedActivities || [];
  const avoids = b.activitiesToReconsider || [];
  const quickGrid = el("div", "mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs");
  const doBox = el("div", "text-slate-700 leading-snug");
  doBox.append(el("strong", "text-teal-900", "Guidance: "), document.createTextNode(recs[0] || "Follow standard precautions."));
  const avoidBox = el("div", "text-slate-700 leading-snug");
  avoidBox.append(el("strong", "text-slate-900", "Reconsider: "), document.createTextNode(avoids[0] || "Minimize unnecessary exposure."));
  quickGrid.append(doBox, avoidBox);

  const detailsEl = el("details", "mt-2 text-[11px] text-slate-600");
  if (isBest) detailsEl.open = true;
  detailsEl.appendChild(el("summary", "cursor-pointer font-medium text-primary hover:underline select-none", "Additional precautions & reasoning"));

  const extraWrap = el("div", "mt-1.5 pt-1.5 border-t border-outline-variant/60 space-y-1.5 leading-relaxed");
  const bullets = [...recs.slice(1), ...(b.precautions || []), ...avoids.slice(1).map((item) => `Reconsider: ${item}`)];
  if (bullets.length > 0) {
    const ul = el("ul", "list-disc list-inside space-y-0.5 text-slate-700");
    for (const item of bullets) ul.appendChild(el("li", "", item));
    extraWrap.appendChild(ul);
  }
  if (b.reasoning) {
    const rP = el("p", "text-slate-600");
    rP.append(el("strong", "text-slate-800", "Why: "), document.createTextNode(b.reasoning));
    extraWrap.appendChild(rP);
  }
  detailsEl.appendChild(extraWrap);
  card.append(header, quickGrid, detailsEl);
  return card;
}

export function renderActionPlan(actionPlan, metadata) {
  const blocksEl = document.getElementById("action-plan-blocks");
  if (!blocksEl) return;

  const plan = actionPlan || {};
  const meta = metadata || {};
  setText("action-plan-summary", plan.summaryNote || "Chronological household guidance based on available data.");
  const syncText = meta.isDemo
    ? "Demo Forecast"
    : plan.hasForecastData
      ? `Synced: ${formatShortTimestamp(meta.modelTimestamp)}`
      : "General Precautions";
  setText("action-plan-sync-badge", syncText);

  blocksEl.replaceChildren();
  for (const block of plan.blocks || []) {
    blocksEl.appendChild(createActionBlockCard(block, block.periodKey === plan.bestWindowKey));
  }
}

function buildInterventionAccordion(item, idx) {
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

  const panel = el("div", "hidden mt-2 p-3 rounded-md bg-surface-container-low text-[11px] text-slate-700 space-y-1.5 font-mono leading-relaxed");
  panel.id = panelId;

  const rows = [
    ["Influencing data", item.dataInfluenced],
    ["Why recommended", item.whyRecommended],
    ["Method / Relationship", item.formulaOrMethod],
    ["Assumptions", item.assumptions],
    ["Units / Metric", item.units],
    ["Source", item.source],
    ["Limitations", item.limitations]
  ];
  for (const [label, text] of rows) {
    const row = el("div", "");
    row.append(el("strong", "text-slate-900", `${label}: `), document.createTextNode(text || ""));
    panel.appendChild(row);
  }

  accBtn.addEventListener("click", () => {
    const isHidden = panel.classList.contains("hidden");
    panel.classList.toggle("hidden", !isHidden);
    accBtn.setAttribute("aria-expanded", String(isHidden));
    expandIcon.textContent = isHidden ? "expand_less" : "expand_more";
  });

  accWrap.append(accBtn, panel);
  return accWrap;
}

function createInterventionCard(item, idx, isVisible) {
  const card = el(
    "article",
    `intervention-card ${item.pillar} p-5 rounded-xl bg-surface-container-lowest border border-outline-variant shadow-xs flex-col gap-4`
  );
  card.style.display = isVisible ? "flex" : "none";

  const prioClass = item.severityTier === "high"
    ? "bg-error-container text-error"
    : item.severityTier === "moderate"
      ? "bg-amber-100 text-amber-900"
      : "bg-teal-100 text-teal-900";

  const topRow = el("div", "flex flex-wrap items-center justify-between gap-2");
  const leftTags = el("div", "flex flex-wrap items-center gap-2");
  leftTags.append(
    el("span", `px-2 py-0.5 rounded text-[10px] font-bold font-mono uppercase ${prioClass}`, item.priorityLabel),
    el("span", "text-xs text-slate-600 font-medium", item.pillarLabel),
    el("span", "text-xs text-slate-500", `• ${item.timingWindow}`)
  );
  topRow.append(leftTags, el("span", "px-2 py-0.5 rounded bg-teal-50 border border-teal-200 text-teal-900 text-[11px] font-mono font-medium", item.basis));

  const titleWrap = el("div", "space-y-1.5");
  titleWrap.append(
    el("h3", "font-display text-sm font-bold text-slate-900", item.title),
    el("p", "text-xs text-slate-700 leading-relaxed", item.whatToDo)
  );

  const impactBox = el("div", "p-3 rounded-lg bg-surface-container-low border border-outline-variant/60 space-y-1 text-xs");
  const dimRow = el("div", "flex flex-wrap items-center justify-between gap-2");
  dimRow.append(
    el("span", "font-semibold text-slate-800", "Impact Dimension:"),
    el("span", "font-mono font-bold text-primary", item.impactDimension)
  );
  impactBox.append(dimRow, el("p", "text-[11px] text-slate-700 leading-relaxed", item.expectedBenefit));

  card.append(topRow, titleWrap, impactBox, buildInterventionAccordion(item, idx));
  return card;
}

export function renderInterventions(interventions = [], activeFilter = "all") {
  const container = document.getElementById("interventions-container");
  if (!container) return;

  container.replaceChildren();
  const allBtn = document.querySelector('.filter-btn[data-filter="all"]');
  if (allBtn) allBtn.textContent = `All (${interventions.length})`;

  for (let idx = 0; idx < interventions.length; idx++) {
    const item = interventions[idx];
    const isVisible = activeFilter === "all" || item.pillar === activeFilter;
    container.appendChild(createInterventionCard(item, idx, isVisible));
  }
}
