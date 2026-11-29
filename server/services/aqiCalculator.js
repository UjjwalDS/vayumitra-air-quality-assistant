/**
 * CPCB National Air Quality Index (NAQI 2014) & Multi-Scale Calculator
 */

import {
  CPCB_BREAKPOINTS,
  CPCB_POLLUTANT_SPECS,
  EUROPEAN_AQI_BANDS,
  INDIAN_AQI_BANDS,
  US_EPA_AQI_BANDS
} from "../data/cpcbBreakpoints.js";

export { CPCB_POLLUTANT_SPECS };

export function computeSubIndex(pollutantKey, concentration) {
  if (typeof concentration !== "number" || Number.isNaN(concentration) || concentration < 0) {
    return null;
  }
  const bands = CPCB_BREAKPOINTS[pollutantKey];
  if (!bands) return null;

  for (const [blo, bhi, ilo, ihi] of bands) {
    if (concentration <= bhi) {
      const span = bhi - blo;
      return span <= 0 ? ilo : Math.round(((ihi - ilo) / span) * (concentration - blo) + ilo);
    }
  }

  const [blo, bhi, ilo, ihi] = bands[bands.length - 1];
  return Math.round(Math.min(999, ((ihi - ilo) / (bhi - blo)) * (concentration - blo) + ilo));
}

function classifyByBands(value, bands, extraUnavailable = {}) {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return { category: "Unavailable", severityTier: "unavailable", ...extraUnavailable };
  }
  return bands.find((b) => value <= b.max) || bands[bands.length - 1];
}

export function classifyIndianAqi(aqiValue) {
  const res = classifyByBands(aqiValue, INDIAN_AQI_BANDS, {
    guidance:
      "Overall AQI cannot be determined because minimum pollutant or averaging-hour criteria are not met. Review individual pollutant sub-indices below."
  });
  return { category: res.category, severityTier: res.severityTier, guidance: res.guidance };
}

export function classifyEuropeanAqi(eaqi) {
  const res = classifyByBands(eaqi, EUROPEAN_AQI_BANDS);
  return { category: res.category, severityTier: res.severityTier };
}

export function classifyUsEpaAqi(usaqi) {
  const res = classifyByBands(usaqi, US_EPA_AQI_BANDS);
  return { category: res.category, severityTier: res.severityTier };
}

function buildUnavailableDetail(spec) {
  return {
    isAvailable: false,
    isSufficient: false,
    subIndex: null,
    detail: {
      label: spec.label,
      unit: spec.unit,
      concentrationUsed: null,
      subIndex: null,
      category: "Unavailable",
      severityTier: "unavailable",
      averagingPeriod: spec.officialAveraging,
      hoursUsed: 0,
      requiredMinHours: spec.minHours,
      sufficientHours: false
    }
  };
}

function extractPollutantEvaluation(spec, entry) {
  const isObj = typeof entry === "object" && entry !== null;
  const rawVal = isObj ? entry.value : entry;
  const hoursUsed = isObj && typeof entry.hoursUsed === "number" ? entry.hoursUsed : null;
  const validNum = typeof rawVal === "number" && Number.isFinite(rawVal) && rawVal >= 0;
  const sub = validNum ? computeSubIndex(spec.key, rawVal) : null;
  if (sub === null) return buildUnavailableDetail(spec);

  const meetsMinHours = hoursUsed === null || hoursUsed >= spec.minHours;
  const cls = classifyIndianAqi(sub);
  const decimals = spec.key === "co" || spec.key === "pb" ? 2 : 1;

  return {
    isAvailable: true,
    isSufficient: meetsMinHours,
    subIndex: sub,
    detail: {
      label: spec.label,
      unit: spec.unit,
      concentrationUsed: Number(rawVal.toFixed(decimals)),
      subIndex: sub,
      category: cls.category,
      severityTier: cls.severityTier,
      averagingPeriod: spec.officialAveraging,
      hoursUsed,
      requiredMinHours: spec.minHours,
      sufficientHours: meetsMinHours
    }
  };
}

function collectPollutantEvaluations(pollutants) {
  const subIndices = {};
  const subIndexDetails = {};
  const availableKeys = [];
  const sufficientKeys = [];
  const missingKeys = [];

  for (const spec of CPCB_POLLUTANT_SPECS) {
    const ev = extractPollutantEvaluation(spec, pollutants[spec.key]);
    subIndices[spec.key] = ev.subIndex;
    subIndexDetails[spec.key] = ev.detail;
    if (ev.isAvailable) availableKeys.push(spec.key);
    else missingKeys.push(spec.key);
    if (ev.isSufficient) sufficientKeys.push(spec.key);
  }
  return { subIndices, subIndexDetails, availableKeys, sufficientKeys, missingKeys };
}

function findDominantPollutant(candidateKeys, subIndices) {
  let maxVal = -1;
  let dominantPollutant = null;
  for (const key of candidateKeys) {
    if (subIndices[key] > maxVal) {
      maxVal = subIndices[key];
      dominantPollutant = key;
    }
  }
  return { maxVal, dominantPollutant };
}

function buildAqiMethodologyNote({
  mode,
  overallEligible,
  sufficientKeys,
  subIndexDetails,
  dominantPollutant,
  maxVal,
  hasParticulateAny
}) {
  if (mode === "manual") {
    if (overallEligible) {
      return `Manual CPCB NAQI calculation across ${sufficientKeys.length}/8 pollutants (${sufficientKeys.join(", ")}), worst sub-index: ${subIndexDetails[dominantPollutant]?.label} (${maxVal}).`;
    }
    const req = hasParticulateAny ? "need >=3 pollutants" : "PM2.5 or PM10 required";
    return `Insufficient for official overall CPCB AQI (requires >=3 pollutants including PM2.5 or PM10). Individual sub-indices are disseminated below per CPCB rules (${req}).`;
  }

  if (!overallEligible) {
    return `Partial indicative estimate only (${sufficientKeys.length}/8 pollutants met minimum hours; CPCB requires >=3 pollutants with >=16h data including PM2.5 or PM10). Individual pollutant sub-indices remain shown below.`;
  }

  const hourSummary = sufficientKeys
    .map((k) => {
      const d = subIndexDetails[k];
      const spec = CPCB_POLLUTANT_SPECS.find((s) => s.key === k);
      return d.hoursUsed !== null ? `${d.label} (${d.hoursUsed}/${spec.windowHours}h)` : d.label;
    })
    .join(", ");

  return `Computed using CPCB 2014 breakpoints on Open-Meteo CAMS trailing 24h averages (PM2.5, PM10, NO₂, SO₂; min 16h required) and 8h averages (CO, O₃; min 6h) across ${sufficientKeys.length}/8 pollutants: ${hourSummary}. NH₃ and Pb are unavailable from Open-Meteo. Labelled indicative because inputs are ~40 km model estimates rather than physical CPCB CAAQMS stations.`;
}

function computeDisplaySummary({ collected, mode, scaleName }) {
  const { subIndices, subIndexDetails, availableKeys, sufficientKeys, missingKeys } = collected;
  const hasPmSufficient = Boolean(subIndexDetails.pm2_5.sufficientHours || subIndexDetails.pm10.sufficientHours);
  const meetsMinPollutantRule = sufficientKeys.length >= 3 && hasPmSufficient;
  const candidateKeys = sufficientKeys.length > 0 ? sufficientKeys : availableKeys;
  const { maxVal, dominantPollutant } = findDominantPollutant(candidateKeys, subIndices);

  let status = "indicative_partial";
  if (meetsMinPollutantRule) status = mode === "manual" ? "manual_cpcb_formula" : "indicative_model_derived";
  const value = mode === "manual" && !meetsMinPollutantRule ? null : maxVal;

  return {
    value,
    indicativeFallbackMax: maxVal,
    scaleName,
    isOfficialCpcb: false,
    status,
    meetsMinPollutantRule,
    dominantPollutant,
    subIndices,
    subIndexDetails,
    availablePollutants: availableKeys,
    sufficientPollutants: sufficientKeys,
    missingPollutants: missingKeys,
    ...classifyIndianAqi(value),
    methodologyNote: buildAqiMethodologyNote({
      mode,
      overallEligible: meetsMinPollutantRule,
      sufficientKeys,
      subIndexDetails,
      dominantPollutant,
      maxVal,
      hasParticulateAny: subIndices.pm2_5 !== null || subIndices.pm10 !== null
    })
  };
}

/**
 * Computes Indicative Indian AQI (or Manual CPCB Calculator AQI).
 */
export function calculateIndicativeIndianAqi(pollutants = {}, options = {}) {
  const mode = options.mode === "manual" ? "manual" : "model";
  const scaleName = mode === "manual" ? "Manual CPCB NAQI Calculator" : "Indicative Indian AQI (model-derived)";
  const collected = collectPollutantEvaluations(pollutants);

  if (collected.availableKeys.length === 0) {
    return {
      value: null,
      scaleName,
      isOfficialCpcb: false,
      status: "unavailable",
      meetsMinPollutantRule: false,
      dominantPollutant: null,
      subIndices: collected.subIndices,
      subIndexDetails: collected.subIndexDetails,
      availablePollutants: collected.availableKeys,
      sufficientPollutants: collected.sufficientKeys,
      missingPollutants: collected.missingKeys,
      ...classifyIndianAqi(null),
      methodologyNote: "No valid pollutant concentrations were available to compute sub-indices or an indicative Indian AQI."
    };
  }

  return computeDisplaySummary({ collected, mode, scaleName });
}
