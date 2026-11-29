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

/**
 * Classifies pollution severity tier from indicative Indian AQI or PM2.5.
 *
 * @param {object} params
 * @param {number|null} params.pm25
 * @param {number|null} params.indicativeAqi
 * @returns {string} One of: good, satisfactory, moderate, poor, very_poor, severe, unavailable
 */
export function bandFromPm25OrAqi({ pm25, indicativeAqi }) {
  if (typeof indicativeAqi === "number") {
    if (indicativeAqi <= 50) return "good";
    if (indicativeAqi <= 100) return "satisfactory";
    if (indicativeAqi <= 200) return "moderate";
    if (indicativeAqi <= 300) return "poor";
    if (indicativeAqi <= 400) return "very_poor";
    return "severe";
  }
  if (typeof pm25 === "number") {
    if (pm25 <= 30) return "good";
    if (pm25 <= 60) return "satisfactory";
    if (pm25 <= 90) return "moderate";
    if (pm25 <= 120) return "poor";
    if (pm25 <= 250) return "very_poor";
    return "severe";
  }
  return "unavailable";
}

/**
 * Builds a persona-tailored 5-item readiness checklist totaling 100 points.
 *
 * @param {string} [persona="family"]
 * @param {boolean} [hasHepaFilter=false]
 * @returns {Array<{id: string, label: string, weight: number}>}
 */
export function buildChecklistForPersona(persona = "family", hasHepaFilter = false) {
  const commonIndoor = hasHepaFilter
    ? {
        id: "chk-hepa",
        label: "Run bedroom HEPA purifier with doors/windows closed before sleep and inspect pre-filter",
        weight: 20
      }
    : {
        id: "chk-seal",
        label: "Keep windows/balcony doors closed and block large under-door gaps during peak outdoor hours",
        weight: 20
      };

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

/**
 * Generates the interactive Vayu Companion 4-step daily playbook and quick chat prompts
 * tailored to the user's persona, HEPA access, planned activity, and weather dispersion.
 *
 * @param {object} params
 * @returns {object} Structured playbook with greeting, windInsight, steps, and quickPrompts
 */
export function buildCompanionPlaybook({
  environmentalData,
  actionPlan,
  persona = "family",
  hasHepaFilter = false,
  plannedActivity = "general"
}) {
  const loc = environmentalData?.location?.label || "your area";
  const pm25 = environmentalData?.pollutants?.pm2_5?.value ?? null;
  const aqi = environmentalData?.scales?.indian_indicative?.value ?? null;
  const aqiCat = environmentalData?.scales?.indian_indicative?.category || "Unavailable";
  const wind = environmentalData?.weather?.windSpeed?.value ?? null;
  const temp = environmentalData?.weather?.temperature?.value ?? null;
  const hum = environmentalData?.weather?.humidity?.value ?? null;

  const band = bandFromPm25OrAqi({ pm25, indicativeAqi: aqi });
  const highPollution = band === "poor" || band === "very_poor" || band === "severe";
  const bestBlock = actionPlan?.blocks?.find((b) => b.periodKey === actionPlan?.bestWindowKey);
  const lowestHour = actionPlan?.lowestHour;
  const bestWindowLabel = lowestHour
    ? `${bestBlock?.title || "Daytime"} around ${lowestHour.hour} (~${lowestHour.pm2_5} µg/m³ forecast)`
    : bestBlock?.title || "comparatively lower-concentration hours";

  const windInsight =
    wind === null
      ? "Wind speed data is currently unavailable; watch local visibility and smoke buildup before opening windows."
      : wind < 3.5
        ? `Wind is calm (${wind} km/h), so particulates and exhaust linger near street level instead of dispersing.`
        : wind < 10
          ? `Light breeze (${wind} km/h) offers modest dispersion; concentrations still vary near busy corridors.`
          : `Brisk wind (${wind} km/h) helps disperse stagnant smoke, though coarse road dust can rise near traffic.`;

  const weatherNote =
    temp !== null && hum !== null
      ? `Current conditions: ${temp}°C, ${hum}% relative humidity.`
      : "";

  const hepaGuide = hasHepaFilter
    ? "Run your indoor HEPA purifier continuously on medium-auto with doors/windows closed during elevated hours, and wipe the outer pre-filter weekly."
    : "Without a HEPA purifier, keep exterior balcony/main doors sealed during peak haze, run the kitchen exhaust while cooking, and avoid incense or mosquito coils.";

  const activityTailor =
    plannedActivity === "exercise"
      ? "Because vigorous workouts multiply breathing volume, move cardio indoors whenever air is Moderate or worse."
      : plannedActivity === "outdoor_play"
        ? "Keep active outdoor play short and shift it strictly into today's lower-concentration window."
        : plannedActivity === "commute"
          ? "Prefer enclosed public transit or wear a snug, gap-free N95/FFP2 respirator along busy roads."
          : "Batch outdoor errands together during the cleanest forecast window so total exposure stays brief.";

  const personaPlaybooks = {
    family: {
      greeting: highPollution
        ? `Air in ${loc} is ${aqiCat} (Indicative AQI ~${aqi ?? "N/A"}). Let's keep children comfortably active indoors right now and target ${bestWindowLabel} if they need a brief fresh-air break.`
        : `Conditions in ${loc} are ${aqiCat} (Indicative AQI ~${aqi ?? "N/A"}). ${windInsight} ${activityTailor}`,
      steps: [
        {
          phase: "Outdoor Play & Timing",
          title: highPollution ? `Hold outdoor play until ${bestWindowLabel}` : `Prefer ${bestWindowLabel} for park time`,
          detail: `Children breathe faster per kg body weight. ${activityTailor}`
        },
        {
          phase: "Home & Bedroom Sanctuary",
          title: hasHepaFilter ? "Pre-clean bedrooms 45 min before bedtime" : "Keep balcony gaps sealed & exhaust cooking fumes",
          detail: hepaGuide
        },
        {
          phase: "School & Errand Transit",
          title: highPollution ? "Keep car AC on recirculate & pack child-fit N95s" : "Avoid idling queues at school pickup gates",
          detail: "Exhaust emissions concentrate at child breathing height near drop-off lanes; switch off engines while waiting."
        },
        {
          phase: "What to Skip Today",
          title: "Skip evening roadside walks & dry sweeping",
          detail: "Avoid open window ventilation during smoky evening peaks and never burn incense or coils indoors."
        }
      ],
      quickPrompts: [
        "When is the best window for kids to go out today?",
        "How should we keep our bedroom air clean tonight?",
        "Should I open balcony windows right now?"
      ]
    },
    elderly: {
      greeting: highPollution
        ? `Caution for sensitive airways in ${loc} (Indicative AQI ~${aqi ?? "N/A"}). Stay in a calm, closed room today, keep reliever inhalers close by, and skip morning/evening outdoor walks.`
        : `Air in ${loc} is ${aqiCat} (Indicative AQI ~${aqi ?? "N/A"}). ${windInsight} Gentle indoor movement or a brief stroll during ${bestWindowLabel} is preferable to peak traffic hours.`,
      steps: [
        {
          phase: "Safe Movement Routine",
          title: highPollution ? "Shift morning & evening walks indoors today" : `Keep gentle walks brief near ${bestWindowLabel}`,
          detail: "Cold stagnant air and fine PM2.5/NO₂ spikes can trigger throat tightness or wheezing; pace gently indoors on high-AQI days."
        },
        {
          phase: "Indoor Comfort & Air",
          title: hasHepaFilter ? "Keep sleeping area HEPA running on quiet mode" : "Protect one clean quiet room from drafts",
          detail: `${hepaGuide} ${weatherNote}`.trim()
        },
        {
          phase: "Medication & Monitoring",
          title: "Keep prescribed inhalers & clinician plan ready",
          detail: "Informational guidance does not replace medical care—seek prompt medical advice if cough, chest tightness, or breathlessness increases."
        },
        {
          phase: "What to Skip Today",
          title: "Avoid kitchen tadka smoke & early-morning chill",
          detail: "Stay out of unventilated kitchens during heavy frying and avoid brisk outdoor exertion next to main roads."
        }
      ],
      quickPrompts: [
        "Is it okay for an asthma patient to walk outdoors today?",
        "How can we reduce indoor triggers without an expensive purifier?",
        "What symptoms mean we should contact a doctor?"
      ]
    },
    commuter: {
      greeting: highPollution
        ? `Two-wheeler exposure in ${loc} is high right now (Indicative AQI ~${aqi ?? "N/A"}). Switch to enclosed transit if feasible, or wear a tight headband N95/FFP2 respirator with zero cheek gaps.`
        : `Roadway air in ${loc} is ${aqiCat} (Indicative AQI ~${aqi ?? "N/A"}). ${windInsight} Choose quieter side corridors away from heavy diesel trucks.`,
      steps: [
        {
          phase: "Respirator & Seal Check",
          title: highPollution ? "Use a headband N95/FFP2 — skip cloth & loose surgical masks" : "Keep a fitted N95 handy for congested junctions",
          detail: "Pinch the nose clip firmly and check for edge air leaks under your helmet strap; cloth masks let fine PM2.5 bypass around cheeks."
        },
        {
          phase: "Route & Mode Choice",
          title: highPollution ? "Swap open two-wheeler trips for Metro/AC bus where possible" : "Pick green or lower-traffic parallel streets",
          detail: "Riding directly behind diesel buses and trucks multiplies short-term PM2.5 and NO₂ inhalation."
        },
        {
          phase: "Post-Commute Reset",
          title: "Wash face, rinse eyes & change outer jacket indoors",
          detail: `Coarse dust settles on clothing and helmet visors; wiping down gear keeps outdoor soot out of your living room. ${hepaGuide}`
        },
        {
          phase: "What to Skip Today",
          title: "Don't idle behind heavy trucks at long signals",
          detail: "Switch off your engine during red lights >15 seconds and keep helmet visor closed along dusty stretches."
        }
      ],
      quickPrompts: [
        "N95 vs cloth mask for two-wheeler commuting?",
        "Which hours today have the lowest exposure for my ride?",
        "How do I check if my N95 mask fits properly under a helmet?"
      ]
    },
    rwa: {
      greeting: highPollution
        ? `High-pollution alert for ${loc} (Indicative AQI ~${aqi ?? "N/A"}). Your society can cut immediate neighborhood smoke by stopping night guard wood fires, dry sweeping, and gate idling.`
        : `Air in ${loc} is ${aqiCat} (Indicative AQI ~${aqi ?? "N/A"}). ${windInsight} Great opportunity to organize wet lane cleaning and resident shared-shuttle schedules.`,
      steps: [
        {
          phase: "Zero Open Burning",
          title: "Provide electric heaters for night guards & ban leaf/waste fires",
          detail: "Even one small wood/trash fire at a gate sends dense PM2.5 plumes straight into ground- and first-floor balconies."
        },
        {
          phase: "Dust Suppression",
          title: "Mandate wet misting / mopping instead of dry broom sweeping",
          detail: "Dry sweeping resuspends settled PM10 road silt right at children's breathing height before school buses arrive."
        },
        {
          phase: "Gate & Shuttle Coordination",
          title: "Enforce no-idling reminders & promote shared EV/carpools",
          detail: "Post polite no-idling signs for cabs, delivery vans, and school buses, and coordinate multi-family carpool groups."
        },
        {
          phase: "What to Skip Today",
          title: "Pause routine diesel genset testing & uncovered repairs",
          detail: "Reschedule non-essential dusty civil work or mandate wet-cutting and tarpaulin dust barriers."
        }
      ],
      quickPrompts: [
        "What immediate GRAP-style steps can our RWA take today?",
        "How do we stop night guards from burning wood safely?",
        "What notice should we share with residents tonight?"
      ]
    }
  };

  const selected = personaPlaybooks[persona] || personaPlaybooks.family;
  return {
    persona,
    greeting: selected.greeting,
    windInsight,
    weatherNote,
    steps: selected.steps,
    quickPrompts: selected.quickPrompts
  };
}
