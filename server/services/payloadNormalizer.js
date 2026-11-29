/**
 * Open-Meteo payload normalizer into VayuMitra's unified environmental data structure.
 */

import {
  calculateIndicativeIndianAqi,
  classifyEuropeanAqi,
  classifyUsEpaAqi
} from "./aqiCalculator.js";

const COMPASS_DIRECTIONS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

function roundMetric(value, decimals) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Number(value.toFixed(decimals));
}

function buildMetric(opts) {
  const { value, unit, source, timestamp, averagingNote, unavailableReason } = opts;
  const decimals = unit === "mg/m³" ? 2 : 1;
  const normalizedVal = roundMetric(value, decimals);
  const available = normalizedVal !== null;
  const detail = opts.subIndexDetail || {};
  const subIdx = detail.subIndex !== undefined ? detail.subIndex : null;

  return {
    value: normalizedVal,
    unit,
    source,
    timestamp: timestamp || null,
    status: available ? "model_current_hour" : "unavailable",
    averagingNote: averagingNote || "Hourly model grid value",
    rollingAvg: roundMetric(opts.rollingAvg, decimals),
    rollingHours: opts.rollingHours || null,
    subIndex: subIdx,
    subIndexCategory: detail.category || "Unavailable",
    subIndexTier: detail.severityTier || "unavailable",
    ...(available ? {} : { unavailableReason: unavailableReason || "Not supplied by provider" })
  };
}

function formatWindDirection(degrees) {
  if (typeof degrees !== "number" || !Number.isFinite(degrees)) return null;
  const idx = Math.round((degrees % 360) / 45) % 8;
  return COMPASS_DIRECTIONS[idx];
}

function computeTrailingAverage(series, currentIdx, windowHours, divisor = 1) {
  if (!Array.isArray(series) || series.length === 0 || currentIdx < 0) {
    return { value: null, hoursUsed: 0 };
  }
  const start = Math.max(0, currentIdx - windowHours + 1);
  let sum = 0;
  let count = 0;
  for (let i = start; i <= currentIdx; i++) {
    const val = series[i];
    if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
      sum += val / divisor;
      count++;
    }
  }
  return count > 0 ? { value: sum / count, hoursUsed: count } : { value: null, hoursUsed: 0 };
}

function resolveCurrentHourIndex(aqTimes, modelTimestamp) {
  if (!aqTimes.length) return -1;
  if (!modelTimestamp) return 0;
  const hourPrefix = modelTimestamp.slice(0, 13);
  const exactIdx = aqTimes.findIndex((t) => t.startsWith(hourPrefix));
  if (exactIdx >= 0) return exactIdx;
  const nextIdx = aqTimes.findIndex((t) => t >= modelTimestamp);
  return nextIdx >= 0 ? nextIdx : 0;
}

function computeTrailingPollutants(aqHourly, aqCurrent, currentHourIdx) {
  const coUgm3 = typeof aqCurrent.carbon_monoxide === "number" ? aqCurrent.carbon_monoxide : null;
  const coMgm3 = coUgm3 !== null ? coUgm3 / 1000 : null;

  const trails = {
    pm2_5: computeTrailingAverage(aqHourly.pm2_5, currentHourIdx, 24),
    pm10: computeTrailingAverage(aqHourly.pm10, currentHourIdx, 24),
    no2: computeTrailingAverage(aqHourly.nitrogen_dioxide, currentHourIdx, 24),
    so2: computeTrailingAverage(aqHourly.sulphur_dioxide, currentHourIdx, 24),
    co: computeTrailingAverage(aqHourly.carbon_monoxide, currentHourIdx, 8, 1000),
    o3: computeTrailingAverage(aqHourly.ozone, currentHourIdx, 8)
  };

  const hasTrailingHistory = currentHourIdx >= 15;
  const indianInput = hasTrailingHistory
    ? { ...trails, nh3: null, pb: null }
    : {
        pm2_5: aqCurrent.pm2_5 ?? null,
        pm10: aqCurrent.pm10 ?? null,
        no2: aqCurrent.nitrogen_dioxide ?? null,
        so2: aqCurrent.sulphur_dioxide ?? null,
        co: coMgm3,
        o3: aqCurrent.ozone ?? null,
        nh3: null,
        pb: null
      };

  return { coMgm3, trails, indianInput };
}

const POLLUTANT_DEFS = [
  { key: "pm2_5", currentKey: "pm2_5", unit: "µg/m³", win: "24h" },
  { key: "pm10", currentKey: "pm10", unit: "µg/m³", win: "24h" },
  { key: "no2", currentKey: "nitrogen_dioxide", unit: "µg/m³", win: "24h" },
  { key: "o3", currentKey: "ozone", unit: "µg/m³", win: "8h" },
  { key: "so2", currentKey: "sulphur_dioxide", unit: "µg/m³", win: "24h" }
];

function buildPollutantsSnapshot({ aqCurrent, aqSource, modelTimestamp, coMgm3, trails, subDetails }) {
  const result = {};

  for (const spec of POLLUTANT_DEFS) {
    const curVal = aqCurrent[spec.currentKey];
    const trail = trails[spec.key];
    result[spec.key] = buildMetric({
      value: curVal,
      unit: spec.unit,
      source: aqSource,
      timestamp: modelTimestamp,
      averagingNote: `Current hour CAMS model; sub-index uses trailing ${spec.win} CAMS mean`,
      rollingAvg: trail.value ?? curVal,
      rollingHours: trail.hoursUsed || (typeof curVal === "number" ? 1 : 0),
      subIndexDetail: subDetails[spec.key]
    });
  }

  result.co = buildMetric({
    value: coMgm3,
    unit: "mg/m³",
    source: aqSource,
    timestamp: modelTimestamp,
    averagingNote: "Converted from µg/m³; sub-index uses trailing 8h CAMS mean",
    rollingAvg: trails.co.value ?? coMgm3,
    rollingHours: trails.co.hoursUsed || (typeof coMgm3 === "number" ? 1 : 0),
    subIndexDetail: subDetails.co
  });

  for (const missingKey of ["nh3", "pb"]) {
    result[missingKey] = buildMetric({
      value: null,
      unit: "µg/m³",
      source: "CPCB 8-pollutant reference",
      timestamp: modelTimestamp,
      averagingNote: "24-hr average required by CPCB NAQI",
      unavailableReason: "Not provided by Open-Meteo CAMS Air Quality API",
      subIndexDetail: subDetails[missingKey]
    });
  }

  return result;
}

function buildScalesSnapshot({ aqCurrent, aqSource, modelTimestamp, indianIndicative }) {
  const europeanVal = roundMetric(aqCurrent.european_aqi, 0);
  const usVal = roundMetric(aqCurrent.us_aqi, 0);

  return {
    indian_indicative: {
      ...indianIndicative,
      source: "Calculated from Open-Meteo CAMS model trailing averages",
      timestamp: modelTimestamp
    },
    european_aqi: {
      value: europeanVal,
      scaleName: "European AQI (CAMS)",
      isOfficialCpcb: false,
      status: europeanVal !== null ? "model_current_hour" : "unavailable",
      ...classifyEuropeanAqi(europeanVal),
      source: aqSource,
      timestamp: modelTimestamp,
      methodologyNote: "Native European Air Quality Index supplied by Open-Meteo CAMS model (0–100+ scale)."
    },
    us_aqi: {
      value: usVal,
      scaleName: "US-EPA AQI (Open-Meteo)",
      isOfficialCpcb: false,
      status: usVal !== null ? "model_current_hour" : "unavailable",
      ...classifyUsEpaAqi(usVal),
      source: aqSource,
      timestamp: modelTimestamp,
      methodologyNote: "Native US-EPA Air Quality Index supplied by Open-Meteo CAMS model (0–500 scale)."
    }
  };
}

const WEATHER_SPECS = [
  ["temperature", "temperature_2m", "°C", "2m air temperature (model analysis/forecast)"],
  ["humidity", "relative_humidity_2m", "%", "2m relative humidity (model analysis/forecast)"],
  ["windSpeed", "wind_speed_10m", "km/h", "10m wind speed (model analysis/forecast)"],
  ["surfacePressure", "surface_pressure", "hPa", "Surface pressure (model analysis/forecast)"]
];

function buildWeatherSnapshot({ wxCurrent, wxSource, modelTimestamp }) {
  const ts = wxCurrent.time || modelTimestamp;
  const out = {
    windDirectionDegrees: roundMetric(wxCurrent.wind_direction_10m, 0),
    windDirectionCompass: formatWindDirection(wxCurrent.wind_direction_10m)
  };
  for (const [key, field, unit, averagingNote] of WEATHER_SPECS) {
    out[key] = buildMetric({ value: wxCurrent[field], unit, source: wxSource, timestamp: ts, averagingNote });
  }
  return out;
}

function buildSingleForecastHour(t, i, aqHourly, wxHourly, wxTimeMap) {
  const wxIdx = wxTimeMap.get(t);
  const getAq = (field, dec = 1) => roundMetric((aqHourly[field] || [])[i], dec);
  const pm25 = getAq("pm2_5");
  const pm10 = getAq("pm10");
  const no2 = getAq("nitrogen_dioxide");
  const o3 = getAq("ozone");
  const so2 = getAq("sulphur_dioxide");
  const coList = aqHourly.carbon_monoxide || [];
  const coHourlyMg = typeof coList[i] === "number" ? coList[i] / 1000 : null;
  const hourIndicative = calculateIndicativeIndianAqi({ pm2_5: pm25, pm10, no2, o3, co: coHourlyMg, so2 });

  const hasWx = wxIdx !== undefined;
  const getWx = (field, dec = 1) => (hasWx ? roundMetric((wxHourly[field] || [])[wxIdx], dec) : null);

  return {
    time: t,
    hourLabel: t.slice(11, 16),
    status: "forecast",
    pm2_5: pm25,
    pm10,
    no2,
    o3,
    indianIndicativeAqi: hourIndicative.value,
    europeanAqi: getAq("european_aqi", 0),
    usAqi: getAq("us_aqi", 0),
    temperature: getWx("temperature_2m", 1),
    humidity: getWx("relative_humidity_2m", 0),
    windSpeed: getWx("wind_speed_10m", 1)
  };
}

function buildHourlyForecastSlice({ aqTimes, aqHourly, wxHourly, modelTimestamp }) {
  const wxTimeMap = new Map();
  if (Array.isArray(wxHourly.time)) {
    wxHourly.time.forEach((t, idx) => wxTimeMap.set(t, idx));
  }

  let startIndex = aqTimes.findIndex((t) => modelTimestamp && t >= modelTimestamp.slice(0, 13));
  if (startIndex < 0) startIndex = 0;

  const forecast = [];
  const limit = Math.min(aqTimes.length, startIndex + 24);
  for (let i = startIndex; i < limit; i++) {
    forecast.push(buildSingleForecastHour(aqTimes[i], i, aqHourly, wxHourly, wxTimeMap));
  }
  return forecast;
}

function pickCoord(aqVal, reqVal) {
  const roundedAq = roundMetric(aqVal, 3);
  if (roundedAq !== null) return roundedAq;
  const roundedReq = roundMetric(reqVal, 3);
  return roundedReq !== null ? roundedReq : 0;
}

function resolveGridMetadata(aq, wx, requestedLat, requestedLon, locationLabel) {
  const aqCurrent = aq.current || {};
  const wxCurrent = wx.current || {};
  const gridLat = pickCoord(aq.latitude, requestedLat);
  const gridLon = pickCoord(aq.longitude, requestedLon);
  return {
    aqCurrent,
    wxCurrent,
    timezone: aq.timezone || wx.timezone || "UTC",
    timezoneAbbreviation: aq.timezone_abbreviation || wx.timezone_abbreviation || "",
    modelTimestamp: aqCurrent.time || wxCurrent.time || null,
    gridLat,
    gridLon,
    resolvedLabel: locationLabel || `${gridLat.toFixed(2)}°, ${gridLon.toFixed(2)}°`
  };
}

/**
 * Normalizes raw Open-Meteo Air Quality and Weather API responses into a unified payload.
 */
export function normalizeOpenMeteoPayload({ aqData, wxData, locationLabel, requestedLat, requestedLon }) {
  const aq = aqData || {};
  const wx = wxData || {};
  const aqHourly = aq.hourly || {};
  const wxHourly = wx.hourly || {};
  const meta = resolveGridMetadata(aq, wx, requestedLat, requestedLon, locationLabel);

  const aqTimes = Array.isArray(aqHourly.time) ? aqHourly.time : [];
  const currentHourIdx = resolveCurrentHourIndex(aqTimes, meta.modelTimestamp);
  const { coMgm3, trails, indianInput } = computeTrailingPollutants(aqHourly, meta.aqCurrent, currentHourIdx);
  const indianIndicative = calculateIndicativeIndianAqi(indianInput, { mode: "model" });
  const aqSource = "Open-Meteo Air Quality API (CAMS model)";

  return {
    location: {
      label: meta.resolvedLabel,
      requestedLatitude: roundMetric(requestedLat, 4),
      requestedLongitude: roundMetric(requestedLon, 4),
      gridLatitude: meta.gridLat,
      gridLongitude: meta.gridLon,
      timezone: meta.timezone,
      timezoneAbbreviation: meta.timezoneAbbreviation,
      gridCaveat: "Values represent the nearest Open-Meteo CAMS atmospheric model grid cell (~40 km global resolution), not a physical CPCB monitoring station or exact building-level reading."
    },
    metadata: {
      dataType: "model_forecast",
      isLiveStationSensor: false,
      isDemo: false,
      isStale: false,
      modelTimestamp: meta.modelTimestamp,
      fetchedAt: new Date().toISOString(),
      sources: ["Open-Meteo Air Quality API (CAMS global atmospheric composition forecast)", "Open-Meteo Weather Forecast API"]
    },
    pollutants: buildPollutantsSnapshot({ aqCurrent: meta.aqCurrent, aqSource, modelTimestamp: meta.modelTimestamp, coMgm3, trails, subDetails: indianIndicative.subIndexDetails || {} }),
    scales: buildScalesSnapshot({ aqCurrent: meta.aqCurrent, aqSource, modelTimestamp: meta.modelTimestamp, indianIndicative }),
    weather: buildWeatherSnapshot({ wxCurrent: meta.wxCurrent, wxSource: "Open-Meteo Weather API", modelTimestamp: meta.modelTimestamp }),
    hourlyForecast: buildHourlyForecastSlice({ aqTimes, aqHourly, wxHourly, modelTimestamp: meta.modelTimestamp })
  };
}
