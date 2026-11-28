/**
 * CPCB National Air Quality Index (NAQI 2014) & Multi-Scale Calculator
 *
 * Implements the 5 CPCB AQI rules transparently:
 * 1. Individual pollutant sub-indices use 24-hourly average (PM2.5, PM10, NO2, SO2,
 *    NH3, Pb) or 8-hourly average (CO, O3); the worst sub-index is overall AQI.
 * 2. Overall AQI requires >= 3 pollutants with at least PM2.5 or PM10, AND each
 *    included sub-index requires sufficient hours (min 16 of 24 hours for 24h
 *    pollutants; min 6 of 8 hours for 8h pollutants when hourly series are used).
 * 3. Individual pollutant sub-indices & air-quality statuses are always computed
 *    and disseminated even when overall AQI data are insufficient.
 * 4. Automated mode computes trailing running averages ending at current hour.
 * 5. Manual calculator mode allows direct concentration entry for all 8 pollutants.
 *
 * Note: When driven by Open-Meteo CAMS hourly model outputs (where NH3 and Pb are
 * unavailable), the output is strictly labelled "Indicative Indian AQI (model-derived)"
 * rather than official CPCB station telemetry.
 */

export const CPCB_POLLUTANT_SPECS = [
  { key: "pm2_5", label: "PM2.5", unit: "µg/m³", officialAveraging: "24-hour average", windowHours: 24, minHours: 16, cpcbIncluded: true },
  { key: "pm10", label: "PM10", unit: "µg/m³", officialAveraging: "24-hour average", windowHours: 24, minHours: 16, cpcbIncluded: true },
  { key: "no2", label: "NO₂", unit: "µg/m³", officialAveraging: "24-hour average", windowHours: 24, minHours: 16, cpcbIncluded: true },
  { key: "so2", label: "SO₂", unit: "µg/m³", officialAveraging: "24-hour average", windowHours: 24, minHours: 16, cpcbIncluded: true },
  { key: "co", label: "CO", unit: "mg/m³", officialAveraging: "8-hour average", windowHours: 8, minHours: 6, cpcbIncluded: true },
  { key: "o3", label: "O₃", unit: "µg/m³", officialAveraging: "8-hour average", windowHours: 8, minHours: 6, cpcbIncluded: true },
  { key: "nh3", label: "NH₃", unit: "µg/m³", officialAveraging: "24-hour average", windowHours: 24, minHours: 16, cpcbIncluded: true },
  { key: "pb", label: "Pb (Lead)", unit: "µg/m³", officialAveraging: "24-hour average", windowHours: 24, minHours: 16, cpcbIncluded: true }
];

const CPCB_BREAKPOINTS = {
  pm2_5: [
    [0, 30, 0, 50],
    [30, 60, 51, 100],
    [60, 90, 101, 200],
    [90, 120, 201, 300],
    [120, 250, 301, 400],
    [250, 380, 401, 500]
  ],
  pm10: [
    [0, 50, 0, 50],
    [50, 100, 51, 100],
    [100, 250, 101, 200],
    [250, 350, 201, 300],
    [350, 430, 301, 400],
    [430, 510, 401, 500]
  ],
  no2: [
    [0, 40, 0, 50],
    [40, 80, 51, 100],
    [80, 180, 101, 200],
    [180, 280, 201, 300],
    [280, 400, 301, 400],
    [400, 520, 401, 500]
  ],
  o3: [
    [0, 50, 0, 50],
    [50, 100, 51, 100],
    [100, 168, 101, 200],
    [168, 208, 201, 300],
    [208, 748, 301, 400],
    [748, 1000, 401, 500]
  ],
  co: [
    [0, 1.0, 0, 50],
    [1.0, 2.0, 51, 100],
    [2.0, 10.0, 101, 200],
    [10.0, 17.0, 201, 300],
    [17.0, 34.0, 301, 400],
    [34.0, 50.0, 401, 500]
  ],
  so2: [
    [0, 40, 0, 50],
    [40, 80, 51, 100],
    [80, 380, 101, 200],
    [380, 800, 201, 300],
    [800, 1600, 301, 400],
    [1600, 2100, 401, 500]
  ],
  nh3: [
    [0, 200, 0, 50],
    [200, 400, 51, 100],
    [400, 800, 101, 200],
    [800, 1200, 201, 300],
    [1200, 1800, 301, 400],
    [1800, 2400, 401, 500]
  ],
  pb: [
    [0, 0.5, 0, 50],
    [0.5, 1.0, 51, 100],
    [1.0, 2.0, 101, 200],
    [2.0, 3.0, 201, 300],
    [3.0, 3.5, 301, 400],
    [3.5, 4.5, 401, 500]
  ]
};

export function computeSubIndex(pollutantKey, concentration) {
  if (concentration === null || concentration === undefined || Number.isNaN(concentration) || concentration < 0) {
    return null;
  }
  const bands = CPCB_BREAKPOINTS[pollutantKey];
  if (!bands) return null;

  for (const [blo, bhi, ilo, ihi] of bands) {
    if (concentration <= bhi) {
      const span = bhi - blo;
      if (span <= 0) return ilo;
      const raw = ((ihi - ilo) / span) * (concentration - blo) + ilo;
      return Math.round(raw);
    }
  }

  const [blo, bhi, ilo, ihi] = bands[bands.length - 1];
  const raw = ((ihi - ilo) / (bhi - blo)) * (concentration - blo) + ilo;
  return Math.round(Math.min(999, raw));
}

export function classifyIndianAqi(aqiValue) {
  if (aqiValue === null || aqiValue === undefined || Number.isNaN(aqiValue)) {
    return {
      category: "Unavailable",
      severityTier: "unavailable",
      guidance: "Overall AQI cannot be determined because minimum pollutant or averaging-hour criteria are not met. Review individual pollutant sub-indices below."
    };
  }
  if (aqiValue <= 50) {
    return {
      category: "Good",
      severityTier: "good",
      guidance: "Minimal expected respiratory impact for the general public based on standard AQI category guidance."
    };
  }
  if (aqiValue <= 100) {
    return {
      category: "Satisfactory",
      severityTier: "satisfactory",
      guidance: "Minor breathing discomfort may affect exceptionally sensitive individuals."
    };
  }
  if (aqiValue <= 200) {
    return {
      category: "Moderate",
      severityTier: "moderate",
      guidance: "Breathing discomfort possible for people with asthma, lung or heart conditions, children, and older adults."
    };
  }
  if (aqiValue <= 300) {
    return {
      category: "Poor",
      severityTier: "poor",
      guidance: "Breathing discomfort likely for most people on prolonged exposure; higher caution advised for sensitive households."
    };
  }
  if (aqiValue <= 400) {
    return {
      category: "Very Poor",
      severityTier: "very_poor",
      guidance: "Respiratory illness risk increases on prolonged exposure; outdoor exertion should be reduced, especially for sensitive households."
    };
  }
  return {
    category: "Severe",
    severityTier: "severe",
    guidance: "May affect healthy individuals and seriously impact people with existing respiratory or cardiac conditions. Minimize outdoor exposure."
  };
}

export function classifyEuropeanAqi(eaqi) {
  if (eaqi === null || eaqi === undefined || Number.isNaN(eaqi)) {
    return { category: "Unavailable", severityTier: "unavailable" };
  }
  if (eaqi <= 20) return { category: "Good", severityTier: "good" };
  if (eaqi <= 40) return { category: "Fair", severityTier: "satisfactory" };
  if (eaqi <= 60) return { category: "Moderate", severityTier: "moderate" };
  if (eaqi <= 80) return { category: "Poor", severityTier: "poor" };
  if (eaqi <= 100) return { category: "Very Poor", severityTier: "very_poor" };
  return { category: "Extremely Poor", severityTier: "severe" };
}

export function classifyUsEpaAqi(usaqi) {
  if (usaqi === null || usaqi === undefined || Number.isNaN(usaqi)) {
    return { category: "Unavailable", severityTier: "unavailable" };
  }
  if (usaqi <= 50) return { category: "Good", severityTier: "good" };
  if (usaqi <= 100) return { category: "Moderate", severityTier: "satisfactory" };
  if (usaqi <= 150) return { category: "Unhealthy for Sensitive Groups", severityTier: "moderate" };
  if (usaqi <= 200) return { category: "Unhealthy", severityTier: "poor" };
  if (usaqi <= 300) return { category: "Very Unhealthy", severityTier: "very_poor" };
  return { category: "Hazardous", severityTier: "severe" };
}

/**
 * Computes Indicative Indian AQI (or Manual CPCB Calculator AQI).
 * Each entry in `pollutants` can be either:
 *   - a number (pre-averaged concentration, e.g. manual entry or unit test)
 *   - an object { value: number|null, hoursUsed?: number } (from trailing 24h/8h series)
 */
export function calculateIndicativeIndianAqi(pollutants = {}, options = {}) {
  const mode = options.mode === "manual" ? "manual" : "model";
  const subIndices = {};
  const subIndexDetails = {};
  const availableKeys = [];
  const sufficientKeys = [];
  const missingKeys = [];

  for (const spec of CPCB_POLLUTANT_SPECS) {
    const entry = pollutants[spec.key];
    const rawVal = typeof entry === "object" && entry !== null ? entry.value : entry;
    const hoursUsed = typeof entry === "object" && entry !== null && typeof entry.hoursUsed === "number"
      ? entry.hoursUsed
      : null;

    if (typeof rawVal === "number" && Number.isFinite(rawVal) && rawVal >= 0) {
      const sub = computeSubIndex(spec.key, rawVal);
      if (sub !== null) {
        const meetsMinHours = hoursUsed === null || hoursUsed >= spec.minHours;
        const cls = classifyIndianAqi(sub);
        subIndices[spec.key] = sub;
        subIndexDetails[spec.key] = {
          label: spec.label,
          unit: spec.unit,
          concentrationUsed: Number(rawVal.toFixed(spec.key === "co" || spec.key === "pb" ? 2 : 1)),
          subIndex: sub,
          category: cls.category,
          severityTier: cls.severityTier,
          averagingPeriod: spec.officialAveraging,
          hoursUsed,
          requiredMinHours: spec.minHours,
          sufficientHours: meetsMinHours
        };
        availableKeys.push(spec.key);
        if (meetsMinHours) sufficientKeys.push(spec.key);
        continue;
      }
    }

    subIndices[spec.key] = null;
    subIndexDetails[spec.key] = {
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
    };
    missingKeys.push(spec.key);
  }

  const candidateKeys = sufficientKeys.length > 0 ? sufficientKeys : availableKeys;
  const hasParticulateSufficient =
    (subIndices.pm2_5 !== null && subIndexDetails.pm2_5.sufficientHours) ||
    (subIndices.pm10 !== null && subIndexDetails.pm10.sufficientHours);
  const hasParticulateAny = subIndices.pm2_5 !== null || subIndices.pm10 !== null;

  const meetsMinPollutantRule = sufficientKeys.length >= 3 && hasParticulateSufficient;
  const hasAnySubIndex = availableKeys.length > 0;

  if (!hasAnySubIndex) {
    return {
      value: null,
      scaleName: mode === "manual" ? "Manual CPCB NAQI Calculator" : "Indicative Indian AQI (model-derived)",
      isOfficialCpcb: false,
      status: "unavailable",
      meetsMinPollutantRule: false,
      dominantPollutant: null,
      subIndices,
      subIndexDetails,
      availablePollutants: availableKeys,
      sufficientPollutants: sufficientKeys,
      missingPollutants: missingKeys,
      ...classifyIndianAqi(null),
      methodologyNote:
        "No valid pollutant concentrations were available to compute sub-indices or an indicative Indian AQI."
    };
  }

  // Pick worst sub-index among eligible pollutants (or among available ones for partial indicative)
  let maxVal = -1;
  let dominantPollutant = null;
  for (const key of candidateKeys) {
    if (subIndices[key] > maxVal) {
      maxVal = subIndices[key];
      dominantPollutant = key;
    }
  }

  // Per CPCB Rule #2 & #3: if <3 pollutants or missing PM2.5/PM10 or <16h data,
  // individual sub-indices are still disseminated, while overall AQI is marked insufficient/indicative_partial.
  const overallEligible = meetsMinPollutantRule;
  const status = overallEligible
    ? mode === "manual"
      ? "manual_cpcb_formula"
      : "indicative_model_derived"
    : "indicative_partial";

  const displayOverallValue =
    mode === "manual" && !overallEligible
      ? null
      : maxVal;

  const classification = classifyIndianAqi(displayOverallValue);

  const hourSummary = sufficientKeys
    .map((k) => {
      const d = subIndexDetails[k];
      return d.hoursUsed !== null ? `${d.label} (${d.hoursUsed}/${CPCB_POLLUTANT_SPECS.find((s) => s.key === k).windowHours}h)` : d.label;
    })
    .join(", ");

  let methodologyNote;
  if (mode === "manual") {
    methodologyNote = overallEligible
      ? `Manual CPCB NAQI calculation across ${sufficientKeys.length}/8 pollutants (${sufficientKeys.join(", ")}), worst sub-index: ${subIndexDetails[dominantPollutant]?.label} (${maxVal}).`
      : `Insufficient for official overall CPCB AQI (requires >=3 pollutants including PM2.5 or PM10). Individual sub-indices are disseminated below per CPCB rules (${hasParticulateAny ? "need >=3 pollutants" : "PM2.5 or PM10 required"}).`;
  } else if (overallEligible) {
    methodologyNote = `Computed using CPCB 2014 breakpoints on Open-Meteo CAMS trailing 24h averages (PM2.5, PM10, NO₂, SO₂; min 16h required) and 8h averages (CO, O₃; min 6h) across ${sufficientKeys.length}/8 pollutants: ${hourSummary}. NH₃ and Pb are unavailable from Open-Meteo. Labelled indicative because inputs are ~40 km model estimates rather than physical CPCB CAAQMS stations.`;
  } else {
    methodologyNote = `Partial indicative estimate only (${sufficientKeys.length}/8 pollutants met minimum hours; CPCB requires >=3 pollutants with >=16h data including PM2.5 or PM10). Individual pollutant sub-indices remain shown below.`;
  }

  return {
    value: displayOverallValue,
    indicativeFallbackMax: maxVal,
    scaleName: mode === "manual" ? "Manual CPCB NAQI Calculator" : "Indicative Indian AQI (model-derived)",
    isOfficialCpcb: false,
    status,
    meetsMinPollutantRule,
    dominantPollutant,
    subIndices,
    subIndexDetails,
    availablePollutants: availableKeys,
    sufficientPollutants: sufficientKeys,
    missingPollutants: missingKeys,
    ...classification,
    methodologyNote
  };
}
