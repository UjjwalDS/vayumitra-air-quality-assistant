/**
 * Persona metadata, daily readiness checklists, and Vayu Companion playbooks.
 */

export const PERSONA_META = {
  family: {
    key: "family",
    label: "Family with Young Children",
    shortLabel: "Family & Children",
    vulnerabilityNote:
      "Children breathe faster relative to body weight and spend active time outdoors, increasing potential inhaled particle dose during high-concentration hours."
  },
  elderly: {
    key: "elderly",
    label: "Elderly & Asthmatic Members",
    shortLabel: "Elderly & Asthma",
    vulnerabilityNote:
      "Older adults and individuals with asthma, COPD, or cardiovascular conditions can experience airway irritation at lower pollutant thresholds. Follow your physician's action plan."
  },
  commuter: {
    key: "commuter",
    label: "Two-Wheeler Commuter",
    shortLabel: "Two-Wheeler",
    vulnerabilityNote:
      "Open-air road commuting places riders directly in traffic corridors where tailpipe exhaust and resuspended road dust elevate short-term personal exposure."
  },
  rwa: {
    key: "rwa",
    label: "RWA / Society Secretary",
    shortLabel: "RWA / Community",
    vulnerabilityNote:
      "Residential societies can curb hyper-local emissions from waste/biomass burning, dry sweeping, idling vehicles, and backup generators."
  }
};

const AQI_BAND_THRESHOLDS = [[50, "good"], [100, "satisfactory"], [200, "moderate"], [300, "poor"], [400, "very_poor"]];
const PM25_BAND_THRESHOLDS = [[30, "good"], [60, "satisfactory"], [90, "moderate"], [120, "poor"], [250, "very_poor"]];

function classifyByTable(value, table) {
  for (const [limit, band] of table) {
    if (value <= limit) return band;
  }
  return "severe";
}

export function bandFromPm25OrAqi({ pm25, indicativeAqi }) {
  if (typeof indicativeAqi === "number") return classifyByTable(indicativeAqi, AQI_BAND_THRESHOLDS);
  if (typeof pm25 === "number") return classifyByTable(pm25, PM25_BAND_THRESHOLDS);
  return "unavailable";
}

export function buildChecklistForPersona(persona = "family", hasHepaFilter = false) {
  const commonIndoor = hasHepaFilter
    ? { id: "chk-hepa", label: "Run bedroom HEPA purifier with doors/windows closed before sleep and inspect pre-filter", weight: 20 }
    : { id: "chk-seal", label: "Keep windows/balcony doors closed and block large under-door gaps during peak outdoor hours", weight: 20 };

  const map = {
    family: [
      commonIndoor,
      { id: "chk-window", label: "Schedule essential outdoor errands/play during today's lowest-concentration forecast window", weight: 20 },
      { id: "chk-kitchen", label: "Use kitchen exhaust / cross-kitchen ventilation during frying or tadka cooking", weight: 20 },
      { id: "chk-mask", label: "Keep properly sized N95/FFP2 masks ready for outdoor transit when PM2.5 is elevated", weight: 20 },
      { id: "chk-smoke", label: "Avoid indoor incense, mosquito coils, or tobacco smoke", weight: 20 }
    ],
    elderly: [
      commonIndoor,
      { id: "chk-meds", label: "Keep prescribed inhalers/medications and doctor's flare-up plan easily accessible", weight: 20 },
      { id: "chk-walk", label: "Shift morning/evening walks indoors when outdoor concentration is in Poor or worse band", weight: 20 },
      { id: "chk-kitchen", label: "Minimize exposure to cooking fumes and indoor smoke sources", weight: 20 },
      { id: "chk-symptoms", label: "Check forecast before stepping out and monitor any cough or breathlessness", weight: 20 }
    ],
    commuter: [
      { id: "chk-n95", label: "Wear a snug, gap-free N95/FFP2 respirator (avoid loose cloth masks in traffic)", weight: 20 },
      { id: "chk-transit", label: "Consider enclosed public transit or carpooling on high-PM2.5 days", weight: 20 },
      { id: "chk-route", label: "Pick lower-congestion routes away from heavy diesel truck corridors", weight: 20 },
      { id: "chk-idle", label: "Switch off engine during traffic waits longer than 15 seconds", weight: 20 },
      commonIndoor
    ],
    rwa: [
      { id: "chk-guards", label: "Confirm night guards have electric heaters so no wood/biomass fires are lit", weight: 20 },
      { id: "chk-sweep", label: "Verify maintenance staff use wet mopping/sprinkling instead of dry broom sweeping", weight: 20 },
      { id: "chk-idle-zone", label: "Enforce no-idling reminders for delivery vans, cabs, and school buses at gates", weight: 20 },
      { id: "chk-waste", label: "Ensure zero dry-leaf or garbage burning inside society premises", weight: 20 },
      { id: "chk-notice", label: "Share today's forecast window & mask advisory on society notice boards/groups", weight: 20 }
    ]
  };

  return map[persona] || map.family;
}

const ACTIVITY_TAILOR_MAP = {
  exercise: "Because vigorous workouts multiply breathing volume, move cardio indoors whenever air is Moderate or worse.",
  outdoor_play: "Keep active outdoor play short and shift it strictly into today's lower-concentration window.",
  commute: "Prefer enclosed public transit or wear a snug, gap-free N95/FFP2 respirator along busy roads.",
  general: "Batch outdoor errands together during the cleanest forecast window so total exposure stays brief."
};

function buildWindInsight(wind) {
  if (wind === null) return "Wind speed data is currently unavailable; watch local visibility and smoke buildup before opening windows.";
  if (wind < 3.5) return `Wind is calm (${wind} km/h), so particulates and exhaust linger near street level instead of dispersing.`;
  if (wind < 10) return `Light breeze (${wind} km/h) offers modest dispersion; concentrations still vary near busy corridors.`;
  return `Brisk wind (${wind} km/h) helps disperse stagnant smoke, though coarse road dust can rise near traffic.`;
}

function buildFamilyAndElderlyPlaybooks(ctx) {
  const { loc, aqiDisplay, aqiCat, high, bestWindowLabel, windInsight, activityTailor, hepaGuide, hasHepaFilter, weatherNote } = ctx;
  return {
    family: {
      greeting: high
        ? `Air in ${loc} is ${aqiCat} (Indicative AQI ~${aqiDisplay}). Let's keep children comfortably active indoors right now and target ${bestWindowLabel} if they need a brief fresh-air break.`
        : `Conditions in ${loc} are ${aqiCat} (Indicative AQI ~${aqiDisplay}). ${windInsight} ${activityTailor}`,
      steps: [
        { phase: "Outdoor Play & Timing", title: high ? `Hold outdoor play until ${bestWindowLabel}` : `Prefer ${bestWindowLabel} for park time`, detail: `Children breathe faster per kg body weight. ${activityTailor}` },
        { phase: "Home & Bedroom Sanctuary", title: hasHepaFilter ? "Pre-clean bedrooms 45 min before bedtime" : "Keep balcony gaps sealed & exhaust cooking fumes", detail: hepaGuide },
        { phase: "School & Errand Transit", title: high ? "Keep car AC on recirculate & pack child-fit N95s" : "Avoid idling queues at school pickup gates", detail: "Exhaust emissions concentrate at child breathing height near drop-off lanes; switch off engines while waiting." },
        { phase: "What to Skip Today", title: "Skip evening roadside walks & dry sweeping", detail: "Avoid open window ventilation during smoky evening peaks and never burn incense or coils indoors." }
      ],
      quickPrompts: ["When is the best window for kids to go out today?", "How should we keep our bedroom air clean tonight?", "Should I open balcony windows right now?"]
    },
    elderly: {
      greeting: high
        ? `Caution for sensitive airways in ${loc} (Indicative AQI ~${aqiDisplay}). Stay in a calm, closed room today, keep reliever inhalers close by, and skip morning/evening outdoor walks.`
        : `Air in ${loc} is ${aqiCat} (Indicative AQI ~${aqiDisplay}). ${windInsight} Gentle indoor movement or a brief stroll during ${bestWindowLabel} is preferable to peak traffic hours.`,
      steps: [
        { phase: "Safe Movement Routine", title: high ? "Shift morning & evening walks indoors today" : `Keep gentle walks brief near ${bestWindowLabel}`, detail: "Cold stagnant air and fine PM2.5/NO₂ spikes can trigger throat tightness or wheezing; pace gently indoors on high-AQI days." },
        { phase: "Indoor Comfort & Air", title: hasHepaFilter ? "Keep sleeping area HEPA running on quiet mode" : "Protect one clean quiet room from drafts", detail: `${hepaGuide} ${weatherNote}`.trim() },
        { phase: "Medication & Monitoring", title: "Keep prescribed inhalers & clinician plan ready", detail: "Informational guidance does not replace medical care—seek prompt medical advice if cough, chest tightness, or breathlessness increases." },
        { phase: "What to Skip Today", title: "Avoid kitchen tadka smoke & early-morning chill", detail: "Stay out of unventilated kitchens during heavy frying and avoid brisk outdoor exertion next to main roads." }
      ],
      quickPrompts: ["Is it okay for an asthma patient to walk outdoors today?", "How can we reduce indoor triggers without an expensive purifier?", "What symptoms mean we should contact a doctor?"]
    }
  };
}

function buildCommuterAndRwaPlaybooks(ctx) {
  const { loc, aqiDisplay, aqiCat, high, windInsight, hepaGuide } = ctx;
  return {
    commuter: {
      greeting: high
        ? `Two-wheeler exposure in ${loc} is high right now (Indicative AQI ~${aqiDisplay}). Switch to enclosed transit if feasible, or wear a tight headband N95/FFP2 respirator with zero cheek gaps.`
        : `Roadway air in ${loc} is ${aqiCat} (Indicative AQI ~${aqiDisplay}). ${windInsight} Choose quieter side corridors away from heavy diesel trucks.`,
      steps: [
        { phase: "Respirator & Seal Check", title: high ? "Use a headband N95/FFP2 — skip cloth & loose surgical masks" : "Keep a fitted N95 handy for congested junctions", detail: "Pinch the nose clip firmly and check for edge air leaks under your helmet strap; cloth masks let fine PM2.5 bypass around cheeks." },
        { phase: "Route & Mode Choice", title: high ? "Swap open two-wheeler trips for Metro/AC bus where possible" : "Pick green or lower-traffic parallel streets", detail: "Riding directly behind diesel buses and trucks multiplies short-term PM2.5 and NO₂ inhalation." },
        { phase: "Post-Commute Reset", title: "Wash face, rinse eyes & change outer jacket indoors", detail: `Coarse dust settles on clothing and helmet visors; wiping down gear keeps outdoor soot out of your living room. ${hepaGuide}` },
        { phase: "What to Skip Today", title: "Don't idle behind heavy trucks at long signals", detail: "Switch off your engine during red lights >15 seconds and keep helmet visor closed along dusty stretches." }
      ],
      quickPrompts: ["N95 vs cloth mask for two-wheeler commuting?", "Which hours today have the lowest exposure for my ride?", "How do I check if my N95 mask fits properly under a helmet?"]
    },
    rwa: {
      greeting: high
        ? `High-pollution alert for ${loc} (Indicative AQI ~${aqiDisplay}). Your society can cut immediate neighborhood smoke by stopping night guard wood fires, dry sweeping, and gate idling.`
        : `Air in ${loc} is ${aqiCat} (Indicative AQI ~${aqiDisplay}). ${windInsight} Great opportunity to organize wet lane cleaning and resident shared-shuttle schedules.`,
      steps: [
        { phase: "Zero Open Burning", title: "Provide electric heaters for night guards & ban leaf/waste fires", detail: "Even one small wood/trash fire at a gate sends dense PM2.5 plumes straight into ground- and first-floor balconies." },
        { phase: "Dust Suppression", title: "Mandate wet misting / mopping instead of dry broom sweeping", detail: "Dry sweeping resuspends settled PM10 road silt right at children's breathing height before school buses arrive." },
        { phase: "Gate & Shuttle Coordination", title: "Enforce no-idling reminders & promote shared EV/carpools", detail: "Post polite no-idling signs for cabs, delivery vans, and school buses, and coordinate multi-family carpool groups." },
        { phase: "What to Skip Today", title: "Pause routine diesel genset testing & uncovered repairs", detail: "Reschedule non-essential dusty civil work or mandate wet-cutting and tarpaulin dust barriers." }
      ],
      quickPrompts: ["What immediate GRAP-style steps can our RWA take today?", "How do we stop night guards from burning wood safely?", "What notice should we share with residents tonight?"]
    }
  };
}

function formatBestWindowLabel(actionPlan) {
  const blocks = actionPlan.blocks || [];
  const bestBlock = blocks.find((b) => b.periodKey === actionPlan.bestWindowKey);
  const blockTitle = bestBlock ? bestBlock.title : "Daytime";
  const lowestHour = actionPlan.lowestHour;
  if (lowestHour) return `${blockTitle} around ${lowestHour.hour} (~${lowestHour.pm2_5} µg/m³ forecast)`;
  return bestBlock ? bestBlock.title : "comparatively lower-concentration hours";
}

function readPlaybookInputs(environmentalData = {}, actionPlan = {}) {
  const pollutants = environmentalData.pollutants || {};
  const weather = environmentalData.weather || {};
  const indScale = (environmentalData.scales || {}).indian_indicative || {};
  const metricVal = (obj) => (obj ? obj.value : null);

  return {
    loc: (environmentalData.location || {}).label || "your area",
    pm25: metricVal(pollutants.pm2_5),
    aqi: indScale.value ?? null,
    aqiCat: indScale.category || "Unavailable",
    wind: metricVal(weather.windSpeed),
    temp: metricVal(weather.temperature),
    hum: metricVal(weather.humidity),
    bestWindowLabel: formatBestWindowLabel(actionPlan)
  };
}

export function buildCompanionPlaybook({
  environmentalData,
  actionPlan,
  persona = "family",
  hasHepaFilter = false,
  plannedActivity = "general"
}) {
  const inputs = readPlaybookInputs(environmentalData, actionPlan);
  const band = bandFromPm25OrAqi({ pm25: inputs.pm25, indicativeAqi: inputs.aqi });
  const windInsight = buildWindInsight(inputs.wind);
  const weatherNote = inputs.temp !== null && inputs.hum !== null ? `Current conditions: ${inputs.temp}°C, ${inputs.hum}% relative humidity.` : "";
  const hepaGuide = hasHepaFilter
    ? "Run your indoor HEPA purifier continuously on medium-auto with doors/windows closed during elevated hours, and wipe the outer pre-filter weekly."
    : "Without a HEPA purifier, keep exterior balcony/main doors sealed during peak haze, run the kitchen exhaust while cooking, and avoid incense or mosquito coils.";

  const ctx = {
    ...inputs,
    aqiDisplay: inputs.aqi ?? "N/A",
    high: band === "poor" || band === "very_poor" || band === "severe",
    windInsight,
    activityTailor: ACTIVITY_TAILOR_MAP[plannedActivity] || ACTIVITY_TAILOR_MAP.general,
    hepaGuide,
    hasHepaFilter,
    weatherNote
  };

  const playbooks = { ...buildFamilyAndElderlyPlaybooks(ctx), ...buildCommuterAndRwaPlaybooks(ctx) };
  return { persona, windInsight, weatherNote, ...(playbooks[persona] || playbooks.family) };
}
