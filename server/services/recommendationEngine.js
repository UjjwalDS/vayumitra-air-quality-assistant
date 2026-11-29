/**
 * Deterministic Household Personalization & Chronological Action Engine
 */

import {
  PERSONA_META,
  bandFromPm25OrAqi,
  buildChecklistForPersona,
  buildCompanionPlaybook
} from "../data/personaPlaybooks.js";
import { buildCivicCard, buildIndoorCard, buildRoutineCard } from "../data/interventionTemplates.js";

export { PERSONA_META, buildChecklistForPersona, buildCompanionPlaybook };

const PERIOD_BUCKETS = [
  { key: "morning", title: "Morning", timeRange: "06:00 – 11:59", hours: [6, 7, 8, 9, 10, 11] },
  { key: "afternoon", title: "Afternoon", timeRange: "12:00 – 16:59", hours: [12, 13, 14, 15, 16] },
  { key: "evening", title: "Evening", timeRange: "17:00 – 20:59", hours: [17, 18, 19, 20] },
  { key: "night", title: "Night", timeRange: "21:00 – 05:59", hours: [21, 22, 23, 0, 1, 2, 3, 4, 5] }
];

const ACTIVITY_HINTS = {
  exercise: "Vigorous outdoor exercise increases minute ventilation and inhaled particle dose; shift strenuous workouts indoors during Poor or worse bands.",
  commute: "Plan travel with closed-cabin transit or a snug N95/FFP2 respirator when particulate levels are elevated.",
  outdoor_play: "Keep children's outdoor time shorter during elevated bands and choose lower-concentration hours when outdoor time is needed.",
  general: "Align essential errands with lower-concentration hours where practical."
};

function avg(arr) {
  return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
}

function getRelativeNote(isRelativelyBest, isWorst) {
  if (isRelativelyBest) return "Forecast shows comparatively lower concentrations than other windows today, though not guaranteed risk-free.";
  if (isWorst) return "Forecast shows one of the higher-concentration windows in the next 24 hours.";
  return "Monitor hourly shifts; keep duration brief if stepping outside.";
}

function buildFamilyAndElderlyBlocks({ highBand, modBand, isRelativelyBest, activityHint, hepaHint, relNote }) {
  const bestWalk = isRelativelyBest
    ? "If cleared by your doctor, keep gentle outdoor walks brief during this comparatively lower-concentration window."
    : "Prefer light indoor activity if you notice throat irritation or wheezing.";
  const bestPlay = isRelativelyBest
    ? "Prefer this lower-concentration window for essential errands or brief supervised outdoor play."
    : "Short outdoor walks are generally tolerable; watch for local dust or traffic smoke.";
  const famPlay = isRelativelyBest
    ? "If brief outdoor fresh-air break is needed, limit it to this comparatively lower-concentration window."
    : "Use indoor active games instead of park visits.";

  return {
    family: {
      recommendedActivities: highBand ? ["Keep children's play and study indoors.", famPlay] : [bestPlay, activityHint],
      activitiesToReconsider: highBand
        ? ["Prolonged outdoor sports, playground visits, or stroller walks near busy roads.", "Opening balcony doors or cross-ventilating during high-particulate hours."]
        : [modBand ? "Extended high-intensity sports next to arterial traffic corridors." : "Idling vehicles near school pickup gates."],
      precautions: [hepaHint, "Use kitchen exhaust during frying/tempering so indoor PM2.5 does not accumulate."],
      reasoning: `${relNote} Children inhale more air per kg body weight during active play, so timing and duration directly govern personal exposure.`
    },
    elderly: {
      recommendedActivities: highBand
        ? ["Stay indoors in a closed, cleaner-air room; shift gentle mobility or stretching indoors.", "Keep prescribed inhalers/reliever medications accessible."]
        : [bestWalk],
      activitiesToReconsider: highBand
        ? ["Early-morning or evening outdoor walks, brisk exertion, and exposure to cold stagnant air."]
        : [modBand ? "Sustained outdoor exertion when NO₂ or PM2.5 rises near traffic." : "Exposure to incense, mosquito coils, or biomass smoke indoors."],
      precautions: [hepaHint, "Consult a healthcare professional promptly if coughing, chest tightness, or breathlessness worsens."],
      reasoning: `${relNote} Older adults and asthmatic individuals are more sensitive to short-term particulate and NO₂ spikes.`
    }
  };
}

function buildCommuterAndRwaBlocks({ highBand, activityHint, relNote }) {
  return {
    commuter: {
      recommendedActivities: highBand
        ? ["Prefer enclosed public transit (e.g., Metro/AC bus) or carpooling with recirculated cabin air instead of open two-wheeler rides where feasible.", "If riding a two-wheeler, wear a well-sealed N95/FFP2 respirator without loose gaps."]
        : ["Check wind and corridor traffic before departure; prefer lower-traffic side streets over heavy diesel corridors.", activityHint],
      activitiesToReconsider: [highBand ? "Riding unmasked or using a loose cloth/surgical mask in congested traffic." : "Idling behind heavy diesel trucks at intersections."],
      precautions: ["Switch off the engine at red lights >15 seconds to reduce tailpipe emissions.", "Wash face and nasal passages after dusty commutes."],
      reasoning: `${relNote} Open-air riders inhale roadway emissions directly; closed transit or fitted N95 masks target personal exposure and inhaled dose.`
    },
    rwa: {
      recommendedActivities: highBand
        ? ["Coordinate wet-sweeping/water-sprinkling (avoid dry broom sweeping) on internal paved lanes.", "Ensure security/night staff have electric heating options so wood/trash fires are not lit."]
        : ["Encourage resident EV/carpool school & office shuttles during commute peaks.", "Schedule society maintenance or dust-generating repairs during lower-concentration hours with dust shrouds."],
      activitiesToReconsider: ["Dry sweeping of roads/courtyards, leaf/waste burning, and unnecessary diesel genset testing."],
      precautions: ["Post current local advisory notices at society gates and remind delivery/cab drivers not to idle engines."],
      reasoning: `${relNote} Community-level actions reduce primary local emissions and resuspended dust for all residents.`
    }
  };
}

function getPersonaBlockCopy(persona, band, isRelativelyBest, isWorst, hasHepa, plannedActivity) {
  const hepaHint = hasHepa
    ? "Run indoor HEPA air filtration continuously with doors/windows closed during high outdoor pollution."
    : "Without mechanical HEPA filtration, prioritize keeping exterior gaps closed during peak hours and minimizing indoor smoke/frying emissions.";

  if (band === "unavailable") {
    return {
      recommendedActivities: ["Check local conditions before planning prolonged outdoor exertion.", hepaHint],
      activitiesToReconsider: ["Unnecessary outdoor vigorous exertion if haze or smoke is visible."],
      precautions: ["Follow general low-smoke cooking practices and carry a well-fitting N95/FFP2 mask if visibility drops."],
      reasoning: "Hourly forecast data is unavailable for this time period, so general precautionary guidance is shown."
    };
  }

  const ctx = {
    relNote: getRelativeNote(isRelativelyBest, isWorst),
    activityHint: ACTIVITY_HINTS[plannedActivity] || ACTIVITY_HINTS.general,
    highBand: band === "poor" || band === "very_poor" || band === "severe",
    modBand: band === "moderate" || band === "satisfactory",
    isRelativelyBest,
    hepaHint
  };
  const combined = { ...buildFamilyAndElderlyBlocks(ctx), ...buildCommuterAndRwaBlocks(ctx) };
  return combined[persona] || combined.family;
}

function summarizeBucket(bucket, hourlyForecast) {
  const entries = hourlyForecast.filter((h) => {
    const hr = parseInt((h.hourLabel || "").slice(0, 2), 10);
    return Number.isFinite(hr) && bucket.hours.includes(hr);
  });
  const numeric = (field) => entries.map((e) => e[field]).filter((v) => typeof v === "number");
  const pm25Vals = numeric("pm2_5");
  const aqiVals = numeric("indianIndicativeAqi");
  const windVals = numeric("windSpeed");
  const tempVals = numeric("temperature");

  const avgPm25 = pm25Vals.length ? Number(avg(pm25Vals).toFixed(1)) : null;
  const avgAqi = aqiVals.length ? Math.round(avg(aqiVals)) : null;

  return {
    ...bucket,
    entries,
    avgPm25,
    minPm25: pm25Vals.length ? Number(Math.min(...pm25Vals).toFixed(1)) : null,
    maxPm25: pm25Vals.length ? Number(Math.max(...pm25Vals).toFixed(1)) : null,
    avgAqi,
    avgWind: windVals.length ? Number(avg(windVals).toFixed(1)) : null,
    avgTemp: tempVals.length ? Number(avg(tempVals).toFixed(1)) : null,
    band: bandFromPm25OrAqi({ pm25: avgPm25, indicativeAqi: avgAqi })
  };
}

function resolveBlockStatusLabel(band, isRelativelyBest, isWorst) {
  if (band === "unavailable") return "Forecast Unavailable";
  if (isRelativelyBest) {
    return band === "good" || band === "satisfactory"
      ? "Relatively Better Window"
      : "Lowest-Concentration Window (Caution Still Advised)";
  }
  if (isWorst || band === "severe" || band === "very_poor") return "Peak Caution / High Concentration";
  if (band === "poor" || band === "moderate") return "Elevated Exposure Window";
  return "Favorable Relative Window";
}

function formatBlockMetricsSummary(g) {
  const parts = [];
  if (g.avgPm25 !== null) parts.push(`PM2.5: ${g.minPm25}–${g.maxPm25} µg/m³ (avg ${g.avgPm25})`);
  if (g.avgAqi !== null) parts.push(`Indicative NAQI ~${g.avgAqi}`);
  if (g.avgWind !== null) parts.push(`Wind ${g.avgWind} km/h`);
  if (g.avgTemp !== null) parts.push(`${g.avgTemp}°C`);
  return parts.length ? parts.join(" • ") : "No hourly forecast points in window";
}

function buildUnavailablePlan({ persona, hasHepaFilter, plannedActivity }) {
  return {
    hasForecastData: false,
    bestWindowKey: null,
    worstWindowKey: null,
    summaryNote: "Hourly forecast data is currently unavailable. Showing general precautionary guidance organized by time of day.",
    blocks: PERIOD_BUCKETS.map((bucket) => ({
      periodKey: bucket.key,
      title: bucket.title,
      timeRange: bucket.timeRange,
      statusLabel: "General Precaution (Forecast Unavailable)",
      severityTier: "unavailable",
      basis: "General Precaution",
      metricsSummary: "Forecast data unavailable",
      avgPm25: null,
      avgAqi: null,
      avgWind: null,
      ...getPersonaBlockCopy(persona, "unavailable", false, false, hasHepaFilter, plannedActivity)
    }))
  };
}

function pickWindowBounds(grouped, hourlyForecast) {
  const scored = grouped
    .filter((g) => g.avgPm25 !== null || g.avgAqi !== null)
    .sort((a, b) => (a.avgPm25 ?? a.avgAqi ?? 9999) - (b.avgPm25 ?? b.avgAqi ?? 9999));

  const bestWindowKey = scored[0] ? scored[0].key : null;
  const worstWindowKey = scored.length ? scored[scored.length - 1].key : null;
  const hoursWithPm25 = hourlyForecast.filter((h) => typeof h.pm2_5 === "number");
  const lowestHourEntry = hoursWithPm25.reduce(
    (minH, cur) => (cur.pm2_5 < minH.pm2_5 ? cur : minH),
    hoursWithPm25[0] || null
  );
  return { bestWindowKey, worstWindowKey, lowestHourEntry };
}

/**
 * Builds the 4-block chronological exposure plan directly from available forecast hours.
 */
export function buildChronologicalActionPlan({
  hourlyForecast = [],
  persona = "family",
  hasHepaFilter = false,
  plannedActivity = "general"
}) {
  if (!Array.isArray(hourlyForecast) || hourlyForecast.length === 0) {
    return buildUnavailablePlan({ persona, hasHepaFilter, plannedActivity });
  }

  const grouped = PERIOD_BUCKETS.map((b) => summarizeBucket(b, hourlyForecast));
  const { bestWindowKey, worstWindowKey, lowestHourEntry } = pickWindowBounds(grouped, hourlyForecast);

  const blocks = grouped.map((g) => {
    const isBest = g.key === bestWindowKey;
    const isWorst = g.key === worstWindowKey && bestWindowKey !== worstWindowKey;
    return {
      periodKey: g.key,
      title: g.title,
      timeRange: g.timeRange,
      statusLabel: resolveBlockStatusLabel(g.band, isBest, isWorst),
      severityTier: g.band,
      basis: g.entries.length > 0 ? "Data-Driven Forecast" : "General Precaution",
      metricsSummary: formatBlockMetricsSummary(g),
      avgPm25: g.avgPm25,
      avgAqi: g.avgAqi,
      avgWind: g.avgWind,
      ...getPersonaBlockCopy(persona, g.band, isBest, isWorst, hasHepaFilter, plannedActivity)
    };
  });

  const bestBlock = blocks.find((b) => b.periodKey === bestWindowKey);
  const summaryNote = lowestHourEntry
    ? `Based on Open-Meteo hourly CAMS forecast, comparatively lower PM2.5 occurs during ${bestBlock ? bestBlock.title : "the lowest window"} (around ${lowestHourEntry.hourLabel} at ~${lowestHourEntry.pm2_5} µg/m³). Lower concentration reduces relative exposure but does not imply completely clean air.`
    : "Organised from available hourly forecast intervals.";

  return {
    hasForecastData: true,
    bestWindowKey,
    worstWindowKey,
    lowestHour: lowestHourEntry ? { hour: lowestHourEntry.hourLabel, pm2_5: lowestHourEntry.pm2_5 } : null,
    summaryNote,
    blocks
  };
}

function formatTriggerSummary({ pm25, pm10, wind, aqi }) {
  if (pm25 === null && aqi === null) {
    return { basis: "General Precaution", dataTriggerText: "Live/model measurements unavailable; applying general winter smog precautions." };
  }
  const parts = [
    `Current model grid PM2.5: ${pm25 !== null ? `${pm25} µg/m³` : "Unavailable"}`,
    pm10 !== null ? `, PM10: ${pm10} µg/m³` : "",
    wind !== null ? `, Wind: ${wind} km/h` : "",
    aqi !== null ? `, Indicative NAQI: ${aqi}` : ""
  ];
  return { basis: "Data-Driven", dataTriggerText: `${parts.join("")}.` };
}

/**
 * Generates explainable interventions across all 3 mitigation pillars.
 */
export function buildInterventions({
  environmentalData = {},
  actionPlan,
  persona = "family",
  hasHepaFilter = false,
  plannedActivity = "general"
}) {
  const pollutants = environmentalData.pollutants || {};
  const weather = environmentalData.weather || {};
  const scales = environmentalData.scales || {};
  const metricVal = (obj) => (obj ? obj.value ?? null : null);

  const pm25 = metricVal(pollutants.pm2_5);
  const pm10 = metricVal(pollutants.pm10);
  const no2 = metricVal(pollutants.no2);
  const wind = metricVal(weather.windSpeed);
  const aqi = metricVal(scales.indian_indicative);

  const band = bandFromPm25OrAqi({ pm25, indicativeAqi: aqi });
  const highPollution = band === "poor" || band === "very_poor" || band === "severe";
  const { basis, dataTriggerText } = formatTriggerSummary({ pm25, pm10, wind, aqi });

  return [
    buildRoutineCard({ persona, plannedActivity, highPollution, actionPlan, dataTriggerText, basis }),
    buildIndoorCard({ persona, hasHepaFilter, highPollution, dataTriggerText, basis }),
    buildCivicCard({ persona, pm10, no2, dataTriggerText, basis })
  ];
}
