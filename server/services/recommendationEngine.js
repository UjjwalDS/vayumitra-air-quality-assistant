/**
 * Deterministic Household Personalization & Chronological Action Engine
 *
 * Design principles:
 * 1. Never invent environmental numbers or unsupported reduction percentages.
 * 2. Distinguish outdoor pollution concentration, personal exposure, potential
 *    inhaled dose, emissions avoided, and indoor air-quality improvement.
 * 3. Determine lower- and higher-concentration time blocks strictly from
 *    available forecast hours rather than fixed diurnal assumptions.
 * 4. Never promise that any outdoor time window is completely safe.
 */

import {
  PERSONA_META,
  bandFromPm25OrAqi,
  buildChecklistForPersona,
  buildCompanionPlaybook
} from "../data/personaPlaybooks.js";

export { PERSONA_META, buildChecklistForPersona, buildCompanionPlaybook };

const PERIOD_BUCKETS = [
  { key: "morning", title: "Morning", timeRange: "06:00 – 11:59", hours: [6, 7, 8, 9, 10, 11] },
  { key: "afternoon", title: "Afternoon", timeRange: "12:00 – 16:59", hours: [12, 13, 14, 15, 16] },
  { key: "evening", title: "Evening", timeRange: "17:00 – 20:59", hours: [17, 18, 19, 20] },
  { key: "night", title: "Night", timeRange: "21:00 – 05:59", hours: [21, 22, 23, 0, 1, 2, 3, 4, 5] }
];

function avg(arr) {
  if (!arr.length) return null;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function getPersonaBlockCopy(persona, band, isRelativelyBest, isWorst, hasHepa, plannedActivity) {
  const relNote = isRelativelyBest
    ? "Forecast shows comparatively lower concentrations than other windows today, though not guaranteed risk-free."
    : isWorst
      ? "Forecast shows one of the higher-concentration windows in the next 24 hours."
      : "Monitor hourly shifts; keep duration brief if stepping outside.";

  const activityHint =
    plannedActivity === "exercise"
      ? "Vigorous outdoor exercise increases minute ventilation and inhaled particle dose; shift strenuous workouts indoors during Poor or worse bands."
      : plannedActivity === "commute"
        ? "Plan travel with closed-cabin transit or a snug N95/FFP2 respirator when particulate levels are elevated."
        : plannedActivity === "outdoor_play"
          ? "Keep children's outdoor time shorter during elevated bands and choose lower-concentration hours when outdoor time is needed."
          : "Align essential errands with lower-concentration hours where practical.";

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

  const highBand = band === "poor" || band === "very_poor" || band === "severe";
  const modBand = band === "moderate" || band === "satisfactory";

  const personaMap = {
    family: {
      recommendedActivities: highBand
        ? ["Keep children's play and study indoors.", isRelativelyBest ? "If brief outdoor fresh-air break is needed, limit it to this comparatively lower-concentration window." : "Use indoor active games instead of park visits."]
        : [isRelativelyBest ? "Prefer this lower-concentration window for essential errands or brief supervised outdoor play." : "Short outdoor walks are generally tolerable; watch for local dust or traffic smoke.", activityHint],
      activitiesToReconsider: highBand
        ? ["Prolonged outdoor sports, playground visits, or stroller walks near busy roads.", "Opening balcony doors or cross-ventilating during high-particulate hours."]
        : modBand
          ? ["Extended high-intensity sports next to arterial traffic corridors."]
          : ["Idling vehicles near school pickup gates."],
      precautions: [hepaHint, "Use kitchen exhaust during frying/tempering so indoor PM2.5 does not accumulate."],
      reasoning: `${relNote} Children inhale more air per kg body weight during active play, so timing and duration directly govern personal exposure.`
    },
    elderly: {
      recommendedActivities: highBand
        ? ["Stay indoors in a closed, cleaner-air room; shift gentle mobility or stretching indoors.", "Keep prescribed inhalers/reliever medications accessible."]
        : [isRelativelyBest ? "If cleared by your doctor, keep gentle outdoor walks brief during this comparatively lower-concentration window." : "Prefer light indoor activity if you notice throat irritation or wheezing."],
      activitiesToReconsider: highBand
        ? ["Early-morning or evening outdoor walks, brisk exertion, and exposure to cold stagnant air."]
        : modBand
          ? ["Sustained outdoor exertion when NO₂ or PM2.5 rises near traffic."]
          : ["Exposure to incense, mosquito coils, or biomass smoke indoors."],
      precautions: [hepaHint, "Consult a healthcare professional promptly if coughing, chest tightness, or breathlessness worsens."],
      reasoning: `${relNote} Older adults and asthmatic individuals are more sensitive to short-term particulate and NO₂ spikes.`
    },
    commuter: {
      recommendedActivities: highBand
        ? ["Prefer enclosed public transit (e.g., Metro/AC bus) or carpooling with recirculated cabin air instead of open two-wheeler rides where feasible.", "If riding a two-wheeler, wear a well-sealed N95/FFP2 respirator without loose gaps."]
        : ["Check wind and corridor traffic before departure; prefer lower-traffic side streets over heavy diesel corridors.", activityHint],
      activitiesToReconsider: highBand
        ? ["Riding unmasked or using a loose cloth/surgical mask in congested traffic."]
        : ["Idling behind heavy diesel trucks at intersections."],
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

  return personaMap[persona] || personaMap.family;
}

export function buildChronologicalActionPlan({
  hourlyForecast = [],
  persona = "family",
  hasHepaFilter = false,
  plannedActivity = "general"
}) {
  if (!Array.isArray(hourlyForecast) || hourlyForecast.length === 0) {
    return {
      hasForecastData: false,
      bestWindowKey: null,
      worstWindowKey: null,
      summaryNote:
        "Hourly forecast data is currently unavailable. Showing general precautionary guidance organized by time of day.",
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

  // Group available forecast hours into the 4 chronological periods
  const grouped = PERIOD_BUCKETS.map((bucket) => {
    const entries = hourlyForecast.filter((h) => {
      const hr = parseInt((h.hourLabel || "").slice(0, 2), 10);
      return Number.isFinite(hr) && bucket.hours.includes(hr);
    });
    const pm25Vals = entries.map((e) => e.pm2_5).filter((v) => typeof v === "number");
    const aqiVals = entries.map((e) => e.indianIndicativeAqi).filter((v) => typeof v === "number");
    const windVals = entries.map((e) => e.windSpeed).filter((v) => typeof v === "number");
    const tempVals = entries.map((e) => e.temperature).filter((v) => typeof v === "number");

    const avgPm25 = pm25Vals.length ? Number(avg(pm25Vals).toFixed(1)) : null;
    const minPm25 = pm25Vals.length ? Number(Math.min(...pm25Vals).toFixed(1)) : null;
    const maxPm25 = pm25Vals.length ? Number(Math.max(...pm25Vals).toFixed(1)) : null;
    const avgAqi = aqiVals.length ? Math.round(avg(aqiVals)) : null;
    const avgWind = windVals.length ? Number(avg(windVals).toFixed(1)) : null;
    const avgTemp = tempVals.length ? Number(avg(tempVals).toFixed(1)) : null;

    return {
      ...bucket,
      entries,
      avgPm25,
      minPm25,
      maxPm25,
      avgAqi,
      avgWind,
      avgTemp,
      band: bandFromPm25OrAqi({ pm25: avgPm25, indicativeAqi: avgAqi })
    };
  });

  // Identify relatively lowest and highest periods dynamically from actual forecast values
  const scoredPeriods = grouped.filter((g) => g.avgPm25 !== null || g.avgAqi !== null);
  let bestWindowKey = null;
  let worstWindowKey = null;

  if (scoredPeriods.length > 0) {
    scoredPeriods.sort((a, b) => {
      const scoreA = a.avgPm25 ?? a.avgAqi ?? 9999;
      const scoreB = b.avgPm25 ?? b.avgAqi ?? 9999;
      return scoreA - scoreB;
    });
    bestWindowKey = scoredPeriods[0].key;
    worstWindowKey = scoredPeriods[scoredPeriods.length - 1].key;
  }

  // Pick specific best hour range inside forecast for display
  let lowestHourEntry = null;
  const hoursWithPm25 = hourlyForecast.filter((h) => typeof h.pm2_5 === "number");
  if (hoursWithPm25.length > 0) {
    lowestHourEntry = hoursWithPm25.reduce((minH, cur) => (cur.pm2_5 < minH.pm2_5 ? cur : minH), hoursWithPm25[0]);
  }

  const blocks = grouped.map((g) => {
    const isRelativelyBest = g.key === bestWindowKey;
    const isWorst = g.key === worstWindowKey && bestWindowKey !== worstWindowKey;

    let statusLabel = "Moderate / Mixed Window";
    if (g.band === "unavailable") {
      statusLabel = "Forecast Unavailable";
    } else if (isRelativelyBest && (g.band === "good" || g.band === "satisfactory")) {
      statusLabel = "Relatively Better Window";
    } else if (isRelativelyBest) {
      statusLabel = "Lowest-Concentration Window (Caution Still Advised)";
    } else if (isWorst || g.band === "severe" || g.band === "very_poor") {
      statusLabel = "Peak Caution / High Concentration";
    } else if (g.band === "poor" || g.band === "moderate") {
      statusLabel = "Elevated Exposure Window";
    } else {
      statusLabel = "Favorable Relative Window";
    }

    const parts = [];
    if (g.avgPm25 !== null) {
      parts.push(`PM2.5: ${g.minPm25}–${g.maxPm25} µg/m³ (avg ${g.avgPm25})`);
    }
    if (g.avgAqi !== null) {
      parts.push(`Indicative NAQI ~${g.avgAqi}`);
    }
    if (g.avgWind !== null) {
      parts.push(`Wind ${g.avgWind} km/h`);
    }
    if (g.avgTemp !== null) {
      parts.push(`${g.avgTemp}°C`);
    }

    return {
      periodKey: g.key,
      title: g.title,
      timeRange: g.timeRange,
      statusLabel,
      severityTier: g.band,
      basis: g.entries.length > 0 ? "Data-Driven Forecast" : "General Precaution",
      metricsSummary: parts.length ? parts.join(" • ") : "No hourly forecast points in window",
      avgPm25: g.avgPm25,
      avgAqi: g.avgAqi,
      avgWind: g.avgWind,
      ...getPersonaBlockCopy(persona, g.band, isRelativelyBest, isWorst, hasHepaFilter, plannedActivity)
    };
  });

  const bestBlock = blocks.find((b) => b.periodKey === bestWindowKey);
  const summaryNote = lowestHourEntry
    ? `Based on Open-Meteo hourly CAMS forecast, comparatively lower PM2.5 occurs during ${bestBlock?.title || "the lowest window"} (around ${lowestHourEntry.hourLabel} at ~${lowestHourEntry.pm2_5} µg/m³). Lower concentration reduces relative exposure but does not imply completely clean air.`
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

export function buildInterventions({
  environmentalData,
  actionPlan,
  persona = "family",
  hasHepaFilter = false,
  plannedActivity = "general"
}) {
  const pm25 = environmentalData?.pollutants?.pm2_5?.value ?? null;
  const pm10 = environmentalData?.pollutants?.pm10?.value ?? null;
  const no2 = environmentalData?.pollutants?.no2?.value ?? null;
  const wind = environmentalData?.weather?.windSpeed?.value ?? null;
  const aqi = environmentalData?.scales?.indian_indicative?.value ?? null;
  const band = bandFromPm25OrAqi({ pm25, indicativeAqi: aqi });
  const highPollution = band === "poor" || band === "very_poor" || band === "severe";
  const hasMeasurements = pm25 !== null || aqi !== null;

  const bestPeriodTitle = actionPlan?.blocks?.find((b) => b.periodKey === actionPlan.bestWindowKey)?.title || "lower-concentration hours";
  const lowestHourText = actionPlan?.lowestHour
    ? `${actionPlan.lowestHour.hour} (~${actionPlan.lowestHour.pm2_5} µg/m³ forecast)`
    : "comparatively lower-forecast hours";

  const dataTriggerText = hasMeasurements
    ? `Current model grid PM2.5: ${pm25 !== null ? `${pm25} µg/m³` : "Unavailable"}${pm10 !== null ? `, PM10: ${pm10} µg/m³` : ""}${wind !== null ? `, Wind: ${wind} km/h` : ""}${aqi !== null ? `, Indicative NAQI: ${aqi}` : ""}.`
    : "Live/model measurements unavailable; applying general winter smog precautions.";

  const basis = hasMeasurements ? "Data-Driven" : "General Precaution";

  // Pillar A: Low-Emission Routines
  const routineCardByPersona = {
    family: {
      title: `Shift Children's Outdoor Play to ${bestPeriodTitle} Window (${lowestHourText})`,
      whatToDo:
        plannedActivity === "outdoor_play"
          ? `Move outdoor play out of peak-concentration hours into the ${bestPeriodTitle} interval and keep active exertion brief.`
          : `Schedule essential errands and school transit with reduced outdoor waiting during the ${bestPeriodTitle} window.`,
      whyRecommended:
        "Outdoor concentration varies substantially across the day; avoiding peak hours lowers cumulative personal exposure and inhaled dose during active breathing.",
      expectedBenefit:
        "Qualitative reduction in potential inhaled particulate dose compared with peak-pollution hours, proportional to concentration difference and activity duration.",
      formulaOrMethod: "Exposure Dose ∝ Concentration (µg/m³) × Minute Ventilation (L/min) × Duration (min)",
      assumptions: "Assumes children breathe at higher minute ventilation during active play than at rest, and hourly forecast direction holds locally.",
      units: "µg/m³ × L/min × min",
      limitations: "Model forecast is grid-level (~40 km) and cannot capture hyper-local roadside smoke or sudden wind shifts."
    },
    elderly: {
      title: `Move Walks Indoors During Elevated Hours; Limit Outings to ${bestPeriodTitle}`,
      whatToDo:
        highPollution
          ? "Replace outdoor walks with gentle indoor mobility exercises; keep only essential medical trips brief during lower-concentration hours."
          : "Keep outdoor strolls gentle and short during the comparatively cleaner forecast window, avoiding high-traffic roads.",
      whyRecommended:
        "Physical exertion increases breathing rate and airway deposition of fine PM2.5 and NO₂, which can irritate sensitive airways.",
      expectedBenefit:
        "Lowers acute personal exposure and respiratory irritation triggers compared with exercising outdoors during peak particulate hours.",
      formulaOrMethod: "Relative Exposure Reduction via Activity Timing & Ventilation Moderation",
      assumptions: "Indoor air quality is better than outdoor ambient air or actively filtered; individual sensitivity varies.",
      units: "Qualitative exposure tier",
      limitations: "Does not replace prescribed medical management; consult a clinician for asthma/COPD flare plans."
    },
    commuter: {
      title: "Prefer Enclosed Transit or Well-Sealed N95/FFP2 + Low-Traffic Route",
      whatToDo:
        highPollution
          ? "Use enclosed Metro/bus or carpool with recirculated cabin air when possible; for essential two-wheeler rides, wear a snug headband-style N95/FFP2 respirator."
          : "Choose lower-congestion corridors away from heavy diesel trucks and turn off engines during waits >15 seconds.",
      whyRecommended:
        "Two-wheeler commuters sit directly inside vehicular tailpipe plumes and resuspended road dust, amplifying both personal exposure and emissions when idling.",
      expectedBenefit:
        "Substantially reduces personal inhaled particulate dose when properly fitted (no facial seal gaps) and avoids unnecessary roadside tailpipe emissions.",
      formulaOrMethod: "Assigned Filtration Fit + Corridor Avoidance Principle",
      assumptions: "Filtration performance depends heavily on tight facial seal; loose cloth or surgical masks allow substantial edge leakage.",
      units: "Qualitative personal exposure & emissions avoided",
      limitations: "Does not filter gaseous pollutants (NO₂/CO) unless specialized sorbent cartridges are used; comfort/heat may limit prolonged mask wear."
    },
    rwa: {
      title: "Coordinate School & Office Carpool / EV Shuttle Schedules",
      whatToDo:
        "Organize cluster carpools or shared electric shuttles for residents during morning and evening school/office peaks, and enforce a no-idling zone at society gates.",
      whyRecommended:
        "Cold-start idling and single-occupancy vehicle queues create localized PM2.5 and NO₂ hotspots right outside residential entrances.",
      expectedBenefit:
        "Reduces tailpipe emissions avoided per trip and lowers localized concentration spikes at pedestrian and children's breathing height.",
      formulaOrMethod: "Trip Consolidation × Idling Duration Avoided",
      assumptions: "Benefits scale with resident participation and whether electric/cleaner vehicles replace combustion trips.",
      units: "Trips & idling minutes avoided",
      limitations: "Improves hyper-local gate emissions; regional background smog still requires city-wide action."
    }
  };

  const r = routineCardByPersona[persona] || routineCardByPersona.family;

  const routineCard = {
    id: `${persona}-routine`,
    pillar: "routine",
    pillarLabel: "Low-Emission Routines",
    priorityLabel: highPollution ? "High Priority" : "Recommended",
    severityTier: highPollution ? "high" : "moderate",
    timingWindow: actionPlan?.lowestHour ? `Best Forecast Window: ~${actionPlan.lowestHour.hour}` : "Daytime Planning",
    title: r.title,
    whatToDo: r.whatToDo,
    whyRecommended: r.whyRecommended,
    dataInfluenced: dataTriggerText,
    impactDimension: "Personal Exposure & Potential Inhaled Dose",
    expectedBenefit: r.expectedBenefit,
    formulaOrMethod: r.formulaOrMethod,
    assumptions: r.assumptions,
    units: r.units,
    source: "WHO Air Quality Guidelines (2021) exposure principles & Open-Meteo hourly forecast",
    limitations: r.limitations,
    basis
  };

  // Pillar B: Indoor Air-Quality Practices
  const indoorCard = {
    id: `${persona}-sanctuary`,
    pillar: "sanctuary",
    pillarLabel: "Indoor Air-Quality Practices",
    priorityLabel: highPollution ? "Essential Indoor Step" : "Preventive Practice",
    severityTier: highPollution ? "high" : "teal",
    timingWindow: highPollution ? "Keep Sealed During Peak Hours" : "Ventilate Selectively",
    title: hasHepaFilter
      ? "Run True-HEPA Filtration with Closed Envelope & Exhaust Control"
      : "Seal Drafts During Peak Outdoor Pollution & Control Indoor Combustion",
    whatToDo: hasHepaFilter
      ? "Keep exterior windows/balcony doors closed during high outdoor PM2.5 hours, run your HEPA purifier continuously (pre-cleaning bedroom 30–45 min before sleep), and check pre-filter dust buildup weekly."
      : "Close exterior doors and seal obvious under-door gaps during peak outdoor hours; always run a kitchen chimney/exhaust fan during frying or tempering and avoid incense/mosquito coils.",
    whyRecommended:
      "Uncontrolled outdoor infiltration and indoor cooking/combustion emissions can rapidly raise indoor PM2.5 concentrations in closed rooms.",
    dataInfluenced: `${dataTriggerText} Indoor HEPA available: ${hasHepaFilter ? "Yes" : "No"}.`,
    impactDimension: "Indoor Air-Quality Improvement",
    expectedBenefit: hasHepaFilter
      ? "Actively removes fine indoor particulate matter when room doors remain closed and purifier CADR matches room volume."
      : "Limits outdoor particulate infiltration during peak smog hours and prevents compounding indoor smoke buildup.",
    formulaOrMethod: "Single-Zone Indoor Mass Balance: C_in depends on infiltration rate, indoor sources, and CADR",
    assumptions: hasHepaFilter
      ? "Assumes purifier uses an intact HEPA filter sized appropriately for the room and pre-filters are cleaned regularly."
      : "Assumes window/door frames are mostly intact; without mechanical filtration, prolonged indoor cooking without exhaust can elevate indoor PM2.5.",
    units: "Indoor concentration direction (µg/m³)",
    source: "US EPA / LBNL Residential Indoor Air Filtration Guidance",
    limitations:
      "Particle filtration alone does not remove gaseous pollutants or CO₂; brief selective ventilation during lower-concentration outdoor hours is needed if CO₂ builds up.",
    basis
  };

  // Pillar C: Sustainable Community Alternatives
  const civicCard = {
    id: `${persona}-civic`,
    pillar: "civic",
    pillarLabel: "Sustainable Community Alternatives",
    priorityLabel: "Community Action",
    severityTier: "info",
    timingWindow: "Daily Community Practice",
    title:
      persona === "rwa"
        ? "Enforce Zero Biomass Burning & Wet Dust Suppression in Society Grounds"
        : "Adopt Shared Clean Transit & Support No-Burning / No-Idling Norms",
    whatToDo:
      persona === "rwa"
        ? "Provide electric/safe heating for security guards to eliminate night wood/trash fires, mandate wet-mopping or water misting instead of dry sweeping, and cover construction debris."
        : "Use shared transit or carpooling for routine commutes, switch off engines at signals/gates, and report open leaf or garbage burning to local civic helplines.",
    whyRecommended:
      "Local solid-fuel burning, dry road-dust sweeping, and vehicle idling directly increase primary PM2.5, PM10, and NO₂ concentrations at neighborhood breathing height.",
    dataInfluenced: `${pm10 !== null ? `Coarse PM10: ${pm10} µg/m³. ` : ""}${no2 !== null ? `NO₂: ${no2} µg/m³. ` : ""}${dataTriggerText}`,
    impactDimension: "Emissions Avoided & Outdoor Concentration",
    expectedBenefit:
      "Eliminates avoidable hyper-local smoke plumes and reduces resuspended coarse dust around residential blocks and school gates.",
    formulaOrMethod: "Source Elimination (Zero Open Burning & Zero Dry Sweeping)",
    assumptions: "Requires consistent community participation and alternative heating/sweeping equipment.",
    units: "Source emissions avoided (qualitative)",
    source: "CPCB Clean Air Action Principles & Urban Dust Control Guidance",
    limitations: "Neighborhood measures meaningfully reduce local hotspots, while regional winter air quality depends on broader airshed reductions.",
    basis
  };

  return [routineCard, indoorCard, civicCard];
}
