/**
 * Transparent rule-based fallback advisor used when Gemini API is unconfigured
 * or temporarily unreachable.
 */

function resolveCautionLevel(aqi) {
  if (aqi === null || aqi === undefined) return "unavailable";
  if (aqi > 200) return "high";
  if (aqi <= 100) return "low";
  return "moderate";
}

const TOPIC_RULES = [
  {
    match: (q) => q.includes("pm2.5") && (q.includes("aqi") || q.includes("difference") || q.includes("mean")),
    build: () => ({
      directAnswer:
        "PM2.5 is the mass concentration of fine inhalable particles (≤2.5 µm) measured in µg/m³, whereas AQI is a standardized category index calculated from pollutant concentrations.",
      recommendation:
        "Watch both PM2.5 (µg/m³) and the AQI band: Indian NAQI, European AQI, and US-EPA AQI use different breakpoints and scales, so never compare their raw numbers directly.",
      reasoning:
        "PM2.5 penetrates deep into the lungs. Indian NAQI maps 8 pollutants (requiring 24h/8h station averages) onto a 0–500 scale; Open-Meteo supplies hourly CAMS model values, which is why our Indian AQI is labeled indicative."
    })
  },
  {
    match: (q) => ["mask", "n95", "cloth", "commut", "two-wheeler"].some((kw) => q.includes(kw)),
    build: ({ aqi }) => ({
      directAnswer:
        "For particulate pollution (PM2.5/PM10), a properly fitted N95 or FFP2 respirator without seal gaps provides substantially better particle filtration than cloth or loose surgical masks.",
      recommendation: typeof aqi === "number" && aqi > 200
        ? "Because Indicative AQI is currently Poor/Very Poor/Severe, consider enclosed transit if available, or wear a snug headband-style N95/FFP2 respirator for essential two-wheeler rides."
        : "Use a snug N95/FFP2 respirator along busy traffic corridors and switch off engines during long waits.",
      reasoning:
        "Cloth masks generally have loose facial seals and large pore sizes that allow fine particulate bypass, whereas certified N95/FFP2 filter media electrostatically traps fine aerosols when sealed to the face."
    })
  },
  {
    match: (q) => ["ventilat", "window", "indoor", "reduce"].some((kw) => q.includes(kw)),
    build: ({ pm25 }) => ({
      directAnswer: typeof pm25 === "number" && pm25 > 90
        ? `At current model PM2.5 (${pm25} µg/m³), keeping exterior windows mostly closed and controlling indoor smoke sources helps limit indoor particulate buildup.`
        : "Ventilate selectively during lower-concentration outdoor hours and always exhaust cooking smoke directly outside.",
      recommendation:
        "Use a kitchen chimney/exhaust during frying, avoid incense or mosquito coils, and run a properly sized HEPA purifier if available.",
      reasoning:
        "Indoor PM2.5 rises from both outdoor infiltration during smog episodes and indoor combustion (frying, incense, tobacco)."
    })
  },
  {
    match: (q) => ["play", "child", "kids", "outdoor"].some((kw) => q.includes(kw)),
    build: ({ aqi, persona, bestHour }) => {
      let directAnswer = "Keep outdoor activity brief when haze is present and shift vigorous play indoors during Poor or worse conditions.";
      if (typeof aqi === "number" && aqi > 200) {
        directAnswer = "Prolonged outdoor play is discouraged right now due to elevated particulate levels; choose indoor active play instead.";
      } else if (bestHour) {
        directAnswer = `Comparatively lower outdoor concentrations are forecast around ${bestHour.hour} (~${bestHour.pm2_5} µg/m³), though brief duration is still advisable if air quality is Moderate or worse.`;
      }
      return {
        directAnswer,
        recommendation: `Tailored for persona (${persona}): schedule any necessary short outdoor breaks during the lowest-concentration forecast window rather than fixed assumptions.`,
        reasoning: "Children breathe faster per kilogram of body weight, increasing potential inhaled dose during vigorous outdoor play."
      };
    }
  },
  {
    match: (q) => ["rwa", "society", "community"].some((kw) => q.includes(kw)),
    build: () => ({
      directAnswer:
        "RWAs can cut hyper-local exposure by stopping open biomass/waste burning, switching from dry broom sweeping to wet dust suppression, and curbing vehicle idling at gates.",
      recommendation:
        "Provide electric heaters for night security staff, enforce wet-mopping of internal lanes, and coordinate resident carpool/EV shuttles.",
      reasoning: "Neighborhood combustion and resuspended road dust add immediate spikes on top of regional pollution."
    })
  }
];

function readNested(obj, key, fallback = null) {
  return obj && obj[key] !== undefined ? obj[key] : fallback;
}

function extractFallbackContext(context = {}) {
  const location = readNested(context, "location", {});
  const pollutants = readNested(context, "pollutants", {});
  const scales = readNested(context, "scales", {});
  const indScale = readNested(scales, "indian_indicative", {});
  const metadata = readNested(context, "metadata", {});
  const actionPlan = readNested(context, "actionPlan", {});

  return {
    loc: readNested(location, "label", "the selected location"),
    pm25: readNested(pollutants.pm2_5, "value", null),
    pm10: readNested(pollutants.pm10, "value", null),
    aqi: readNested(indScale, "value", null),
    aqiCat: readNested(indScale, "category", "Unavailable"),
    ts: readNested(metadata, "modelTimestamp", "Timestamp unavailable"),
    isDemo: Boolean(metadata.isDemo),
    isStale: Boolean(metadata.isStale),
    sources: readNested(metadata, "sources", ["Open-Meteo Air Quality & Weather API"]),
    bestHour: readNested(actionPlan, "lowestHour", null),
    persona: readNested(context, "persona", "family")
  };
}

function buildDataSummary({ loc, pm25, pm10, aqi, aqiCat, ts, isDemo, isStale }) {
  if (pm25 === null || pm25 === undefined) {
    return `Live/model measurements for ${loc} are currently unavailable.`;
  }
  const pm10Part = pm10 !== null && pm10 !== undefined ? `, PM10: ${pm10} µg/m³` : "";
  const statusFlags = [isDemo ? ", DEMONSTRATION DATA" : "", isStale ? ", STALE CACHE" : ""].join("");
  return `Indicative Indian AQI (model-derived): ${aqi ?? "N/A"} (${aqiCat}), PM2.5: ${pm25} µg/m³${pm10Part} at ${loc} (Timestamp: ${ts}${statusFlags}).`;
}

/**
 * Produces a structured deterministic answer grounded in supplied environmental context.
 */
export function buildDeterministicFallback({ question, context, reason }) {
  const q = (question || "").toLowerCase();
  const info = extractFallbackContext(context);
  const matchedRule = TOPIC_RULES.find((rule) => rule.match(q));

  const aqiText = info.aqi !== null ? `Indicative Indian AQI ${info.aqi} (${info.aqiCat})` : "data unavailable";
  const defaultGuidance = {
    directAnswer: `Current model-derived air quality for ${info.loc} shows ${aqiText}.`,
    recommendation: info.bestHour
      ? `Prefer essential outdoor tasks near ${info.bestHour.hour} (~${info.bestHour.pm2_5} µg/m³ forecast) and minimize prolonged exertion during peak hours.`
      : "Follow general precautions: limit strenuous outdoor exertion during visible haze and control indoor cooking smoke.",
    reasoning:
      "This guidance is generated by VayuMitra's deterministic rule engine using the supplied Open-Meteo model snapshot because the Gemini AI service is currently unavailable."
  };

  return {
    mode: "fallback",
    isFallback: true,
    fallbackReason: reason,
    model: null,
    structured: {
      ...(matchedRule ? matchedRule.build(info) : defaultGuidance),
      relevantDataUsed: buildDataSummary(info),
      limitations:
        "Generated via deterministic rule-based fallback (not Gemini LLM). Open-Meteo CAMS values are ~40 km model grid estimates, not direct CPCB station measurements.",
      sources: ["VayuMitra Deterministic Exposure Rules", ...info.sources],
      cautionLevel: resolveCautionLevel(info.aqi),
      medicalDisclaimer:
        "Informational guidance only — not medical advice. Follow your physician's instructions for asthma, heart, or lung conditions."
    }
  };
}
