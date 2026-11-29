/**
 * Intervention Card Copy Templates & Pillar Builders
 */

function getRoutineCopyByPersona({ persona, plannedActivity, highPollution, bestPeriodTitle, lowestHourText }) {
  const familyWhat = plannedActivity === "outdoor_play"
    ? `Move outdoor play out of peak-concentration hours into the ${bestPeriodTitle} interval and keep active exertion brief.`
    : `Schedule essential errands and school transit with reduced outdoor waiting during the ${bestPeriodTitle} window.`;

  const copyMap = {
    family: {
      title: `Shift Children's Outdoor Play to ${bestPeriodTitle} Window (${lowestHourText})`,
      whatToDo: familyWhat,
      whyRecommended: "Outdoor concentration varies substantially across the day; avoiding peak hours lowers cumulative personal exposure and inhaled dose during active breathing.",
      expectedBenefit: "Qualitative reduction in potential inhaled particulate dose compared with peak-pollution hours, proportional to concentration difference and activity duration.",
      formulaOrMethod: "Exposure Dose ∝ Concentration (µg/m³) × Minute Ventilation (L/min) × Duration (min)",
      assumptions: "Assumes children breathe at higher minute ventilation during active play than at rest, and hourly forecast direction holds locally.",
      units: "µg/m³ × L/min × min",
      limitations: "Model forecast is grid-level (~40 km) and cannot capture hyper-local roadside smoke or sudden wind shifts."
    },
    elderly: {
      title: `Move Walks Indoors During Elevated Hours; Limit Outings to ${bestPeriodTitle}`,
      whatToDo: highPollution
        ? "Replace outdoor walks with gentle indoor mobility exercises; keep only essential medical trips brief during lower-concentration hours."
        : "Keep outdoor strolls gentle and short during the comparatively cleaner forecast window, avoiding high-traffic roads.",
      whyRecommended: "Physical exertion increases breathing rate and airway deposition of fine PM2.5 and NO₂, which can irritate sensitive airways.",
      expectedBenefit: "Lowers acute personal exposure and respiratory irritation triggers compared with exercising outdoors during peak particulate hours.",
      formulaOrMethod: "Relative Exposure Reduction via Activity Timing & Ventilation Moderation",
      assumptions: "Indoor air quality is better than outdoor ambient air or actively filtered; individual sensitivity varies.",
      units: "Qualitative exposure tier",
      limitations: "Does not replace prescribed medical management; consult a clinician for asthma/COPD flare plans."
    },
    commuter: {
      title: "Prefer Enclosed Transit or Well-Sealed N95/FFP2 + Low-Traffic Route",
      whatToDo: highPollution
        ? "Use enclosed Metro/bus or carpool with recirculated cabin air when possible; for essential two-wheeler rides, wear a snug headband-style N95/FFP2 respirator."
        : "Choose lower-congestion corridors away from heavy diesel trucks and turn off engines during waits >15 seconds.",
      whyRecommended: "Two-wheeler commuters sit directly inside vehicular tailpipe plumes and resuspended road dust, amplifying both personal exposure and emissions when idling.",
      expectedBenefit: "Substantially reduces personal inhaled particulate dose when properly fitted (no facial seal gaps) and avoids unnecessary roadside tailpipe emissions.",
      formulaOrMethod: "Assigned Filtration Fit + Corridor Avoidance Principle",
      assumptions: "Filtration performance depends heavily on tight facial seal; loose cloth or surgical masks allow substantial edge leakage.",
      units: "Qualitative personal exposure & emissions avoided",
      limitations: "Does not filter gaseous pollutants (NO₂/CO) unless specialized sorbent cartridges are used; comfort/heat may limit prolonged mask wear."
    },
    rwa: {
      title: "Coordinate School & Office Carpool / EV Shuttle Schedules",
      whatToDo: "Organize cluster carpools or shared electric shuttles for residents during morning and evening school/office peaks, and enforce a no-idling zone at society gates.",
      whyRecommended: "Cold-start idling and single-occupancy vehicle queues create localized PM2.5 and NO₂ hotspots right outside residential entrances.",
      expectedBenefit: "Reduces tailpipe emissions avoided per trip and lowers localized concentration spikes at pedestrian and children's breathing height.",
      formulaOrMethod: "Trip Consolidation × Idling Duration Avoided",
      assumptions: "Benefits scale with resident participation and whether electric/cleaner vehicles replace combustion trips.",
      units: "Trips & idling minutes avoided",
      limitations: "Improves hyper-local gate emissions; regional background smog still requires city-wide action."
    }
  };

  return copyMap[persona] || copyMap.family;
}

export function buildRoutineCard({ persona, plannedActivity, highPollution, actionPlan, dataTriggerText, basis }) {
  const blocks = actionPlan?.blocks || [];
  const bestPeriodTitle = blocks.find((b) => b.periodKey === actionPlan.bestWindowKey)?.title || "lower-concentration hours";
  const lowestHourText = actionPlan?.lowestHour
    ? `${actionPlan.lowestHour.hour} (~${actionPlan.lowestHour.pm2_5} µg/m³ forecast)`
    : "comparatively lower-forecast hours";
  const timingWindow = actionPlan?.lowestHour ? `Best Forecast Window: ~${actionPlan.lowestHour.hour}` : "Daytime Planning";

  return {
    id: `${persona}-routine`,
    pillar: "routine",
    pillarLabel: "Low-Emission Routines",
    priorityLabel: highPollution ? "High Priority" : "Recommended",
    severityTier: highPollution ? "high" : "moderate",
    timingWindow,
    dataInfluenced: dataTriggerText,
    impactDimension: "Personal Exposure & Potential Inhaled Dose",
    source: "WHO Air Quality Guidelines (2021) exposure principles & Open-Meteo hourly forecast",
    basis,
    ...getRoutineCopyByPersona({ persona, plannedActivity, highPollution, bestPeriodTitle, lowestHourText })
  };
}

export function buildIndoorCard({ persona, hasHepaFilter, highPollution, dataTriggerText, basis }) {
  return {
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
    whyRecommended: "Uncontrolled outdoor infiltration and indoor cooking/combustion emissions can rapidly raise indoor PM2.5 concentrations in closed rooms.",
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
    limitations: "Particle filtration alone does not remove gaseous pollutants or CO₂; brief selective ventilation during lower-concentration outdoor hours is needed if CO₂ builds up.",
    basis
  };
}

export function buildCivicCard({ persona, pm10, no2, dataTriggerText, basis }) {
  const isRwa = persona === "rwa";
  const prefix = [pm10 !== null ? `Coarse PM10: ${pm10} µg/m³. ` : "", no2 !== null ? `NO₂: ${no2} µg/m³. ` : ""].join("");

  return {
    id: `${persona}-civic`,
    pillar: "civic",
    pillarLabel: "Sustainable Community Alternatives",
    priorityLabel: "Community Action",
    severityTier: "info",
    timingWindow: "Daily Community Practice",
    title: isRwa
      ? "Enforce Zero Biomass Burning & Wet Dust Suppression in Society Grounds"
      : "Adopt Shared Clean Transit & Support No-Burning / No-Idling Norms",
    whatToDo: isRwa
      ? "Provide electric/safe heating for security guards to eliminate night wood/trash fires, mandate wet-mopping or water misting instead of dry sweeping, and cover construction debris."
      : "Use shared transit or carpooling for routine commutes, switch off engines at signals/gates, and report open leaf or garbage burning to local civic helplines.",
    whyRecommended: "Local solid-fuel burning, dry road-dust sweeping, and vehicle idling directly increase primary PM2.5, PM10, and NO₂ concentrations at neighborhood breathing height.",
    dataInfluenced: `${prefix}${dataTriggerText}`,
    impactDimension: "Emissions Avoided & Outdoor Concentration",
    expectedBenefit: "Eliminates avoidable hyper-local smoke plumes and reduces resuspended coarse dust around residential blocks and school gates.",
    formulaOrMethod: "Source Elimination (Zero Open Burning & Zero Dry Sweeping)",
    assumptions: "Requires consistent community participation and alternative heating/sweeping equipment.",
    units: "Source emissions avoided (qualitative)",
    source: "CPCB Clean Air Action Principles & Urban Dust Control Guidance",
    limitations: "Neighborhood measures meaningfully reduce local hotspots, while regional winter air quality depends on broader airshed reductions.",
    basis
  };
}
