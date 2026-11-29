import {
  calculateIndicativeIndianAqi,
  classifyEuropeanAqi,
  classifyUsEpaAqi
} from "./aqiCalculator.js";
import { PRESET_LOCATIONS, createDemoDataset } from "../data/presetLocations.js";

export { PRESET_LOCATIONS };

const CACHE_TTL_MS = 15 * 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 8000;
const RETRYABLE_STATUS = new Set([429, 502, 503, 504]);

const cacheStore = new Map();

/**
 * Fetches JSON from an upstream endpoint with an AbortController timeout and single transient retry.
 */
async function fetchWithTimeout(url, timeoutMs = UPSTREAM_TIMEOUT_MS, retries = 1) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        headers: {
          "User-Agent": "VayuMitra/1.0 (+https://github.com/UjjwalDS/vayumitra-air-quality-assistant)"
        }
      });
      if (!res.ok) {
        const err = new Error(`Upstream HTTP ${res.status}`);
        err.status = res.status;
        if (attempt < retries && RETRYABLE_STATUS.has(res.status)) {
          lastError = err;
          await new Promise((resolve) => setTimeout(resolve, 600));
          continue;
        }
        throw err;
      }
      return await res.json();
    } catch (err) {
      lastError = err;
      if (attempt < retries && !err.status) {
        await new Promise((resolve) => setTimeout(resolve, 600));
        continue;
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

export async function searchLocations(query) {
  const trimmed = (query || "").trim();
  if (!trimmed) {
    return { results: PRESET_LOCATIONS, source: "preset_indian_cities" };
  }

  const lower = trimmed.toLowerCase();
  const localMatches = PRESET_LOCATIONS.filter(
    (loc) =>
      loc.name.toLowerCase().includes(lower) ||
      loc.admin1.toLowerCase().includes(lower)
  );

  try {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.searchParams.set("name", trimmed);
    url.searchParams.set("count", "8");
    url.searchParams.set("language", "en");
    url.searchParams.set("format", "json");

    const data = await fetchWithTimeout(url.toString(), 6000);
    const apiResults = (data.results || []).map((item) => ({
      name: item.name,
      admin1: item.admin1 || "",
      country: item.country || "",
      latitude: Number(item.latitude.toFixed(4)),
      longitude: Number(item.longitude.toFixed(4)),
      timezone: item.timezone || "auto"
    }));

    return {
      results: apiResults.length > 0 ? apiResults : localMatches,
      source: apiResults.length > 0 ? "open-meteo-geocoding" : "preset_fallback"
    };
  } catch {
    return {
      results: localMatches,
      source: "preset_fallback_offline"
    };
  }
}

function buildMetric({
  value,
  unit,
  source,
  timestamp,
  averagingNote,
  unavailableReason,
  rollingAvg = null,
  rollingHours = null,
  subIndexDetail = null
}) {
  const available = typeof value === "number" && Number.isFinite(value);
  return {
    value: available ? Number(value.toFixed(unit === "mg/m³" ? 2 : 1)) : null,
    unit,
    source,
    timestamp: timestamp || null,
    status: available ? "model_current_hour" : "unavailable",
    averagingNote: averagingNote || "Hourly model grid value",
    rollingAvg: typeof rollingAvg === "number" && Number.isFinite(rollingAvg)
      ? Number(rollingAvg.toFixed(unit === "mg/m³" ? 2 : 1))
      : null,
    rollingHours,
    subIndex: subIndexDetail?.subIndex ?? null,
    subIndexCategory: subIndexDetail?.category ?? "Unavailable",
    subIndexTier: subIndexDetail?.severityTier ?? "unavailable",
    ...(available ? {} : { unavailableReason: unavailableReason || "Not supplied by provider" })
  };
}

function formatWindDirection(degrees) {
  if (typeof degrees !== "number" || !Number.isFinite(degrees)) return null;
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  const idx = Math.round(((degrees % 360) / 45)) % 8;
  return dirs[idx];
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
  if (count === 0) return { value: null, hoursUsed: 0 };
  return { value: sum / count, hoursUsed: count };
}

export function normalizeOpenMeteoPayload({ aqData, wxData, locationLabel, requestedLat, requestedLon }) {
  const aqCurrent = aqData?.current || {};
  const wxCurrent = wxData?.current || {};
  const aqHourly = aqData?.hourly || {};
  const wxHourly = wxData?.hourly || {};

  const timezone = aqData?.timezone || wxData?.timezone || "UTC";
  const timezoneAbbreviation = aqData?.timezone_abbreviation || wxData?.timezone_abbreviation || "";
  const modelTimestamp = aqCurrent.time || wxCurrent.time || null;
  const gridLat = typeof aqData?.latitude === "number" ? Number(aqData.latitude.toFixed(3)) : Number(requestedLat.toFixed(3));
  const gridLon = typeof aqData?.longitude === "number" ? Number(aqData.longitude.toFixed(3)) : Number(requestedLon.toFixed(3));

  const aqTimes = Array.isArray(aqHourly.time) ? aqHourly.time : [];

  // Find index in hourly series closest to or matching modelTimestamp for trailing 24h/8h running averages
  let currentHourIdx = -1;
  if (modelTimestamp && aqTimes.length > 0) {
    const hourPrefix = modelTimestamp.slice(0, 13);
    currentHourIdx = aqTimes.findIndex((t) => t.startsWith(hourPrefix));
    if (currentHourIdx < 0) {
      currentHourIdx = aqTimes.findIndex((t) => t >= modelTimestamp);
    }
  }
  if (currentHourIdx < 0 && aqTimes.length > 0) {
    currentHourIdx = 0;
  }

  // Compute CPCB trailing running averages (24h for PM2.5, PM10, NO2, SO2; 8h for CO, O3)
  // If hourly history isn't supplied (e.g. compact unit tests with 1 hour), gracefully fall back to current value
  const pm25Trail = computeTrailingAverage(aqHourly.pm2_5, currentHourIdx, 24);
  const pm10Trail = computeTrailingAverage(aqHourly.pm10, currentHourIdx, 24);
  const no2Trail = computeTrailingAverage(aqHourly.nitrogen_dioxide, currentHourIdx, 24);
  const so2Trail = computeTrailingAverage(aqHourly.sulphur_dioxide, currentHourIdx, 24);
  const coTrail = computeTrailingAverage(aqHourly.carbon_monoxide, currentHourIdx, 8, 1000);
  const o3Trail = computeTrailingAverage(aqHourly.ozone, currentHourIdx, 8);

  const coUgm3 = typeof aqCurrent.carbon_monoxide === "number" ? aqCurrent.carbon_monoxide : null;
  const coMgm3 = coUgm3 !== null ? coUgm3 / 1000 : null;

  const hasTrailingHistory = currentHourIdx >= 15;
  const indianInput = hasTrailingHistory
    ? {
        pm2_5: pm25Trail,
        pm10: pm10Trail,
        no2: no2Trail,
        so2: so2Trail,
        co: coTrail,
        o3: o3Trail
      }
    : {
        pm2_5: aqCurrent.pm2_5,
        pm10: aqCurrent.pm10,
        no2: aqCurrent.nitrogen_dioxide,
        so2: aqCurrent.sulphur_dioxide,
        co: coMgm3,
        o3: aqCurrent.ozone
      };

  const indianIndicative = calculateIndicativeIndianAqi(indianInput, { mode: "model" });
  const subDetails = indianIndicative.subIndexDetails || {};

  const aqSource = "Open-Meteo Air Quality API (CAMS Model)";
  const wxSource = "Open-Meteo Weather Forecast API";

  const pollutants = {
    pm2_5: buildMetric({
      value: aqCurrent.pm2_5,
      unit: "µg/m³",
      source: aqSource,
      timestamp: modelTimestamp,
      averagingNote: "Current hour CAMS model; sub-index uses trailing 24h CAMS mean",
      rollingAvg: pm25Trail.value ?? aqCurrent.pm2_5,
      rollingHours: pm25Trail.hoursUsed || (typeof aqCurrent.pm2_5 === "number" ? 1 : 0),
      subIndexDetail: subDetails.pm2_5
    }),
    pm10: buildMetric({
      value: aqCurrent.pm10,
      unit: "µg/m³",
      source: aqSource,
      timestamp: modelTimestamp,
      averagingNote: "Current hour CAMS model; sub-index uses trailing 24h CAMS mean",
      rollingAvg: pm10Trail.value ?? aqCurrent.pm10,
      rollingHours: pm10Trail.hoursUsed || (typeof aqCurrent.pm10 === "number" ? 1 : 0),
      subIndexDetail: subDetails.pm10
    }),
    no2: buildMetric({
      value: aqCurrent.nitrogen_dioxide,
      unit: "µg/m³",
      source: aqSource,
      timestamp: modelTimestamp,
      averagingNote: "Current hour CAMS model; sub-index uses trailing 24h CAMS mean",
      rollingAvg: no2Trail.value ?? aqCurrent.nitrogen_dioxide,
      rollingHours: no2Trail.hoursUsed || (typeof aqCurrent.nitrogen_dioxide === "number" ? 1 : 0),
      subIndexDetail: subDetails.no2
    }),
    o3: buildMetric({
      value: aqCurrent.ozone,
      unit: "µg/m³",
      source: aqSource,
      timestamp: modelTimestamp,
      averagingNote: "Current hour CAMS model; sub-index uses trailing 8h CAMS mean",
      rollingAvg: o3Trail.value ?? aqCurrent.ozone,
      rollingHours: o3Trail.hoursUsed || (typeof aqCurrent.ozone === "number" ? 1 : 0),
      subIndexDetail: subDetails.o3
    }),
    co: buildMetric({
      value: coMgm3,
      unit: "mg/m³",
      source: aqSource,
      timestamp: modelTimestamp,
      averagingNote: "Converted from µg/m³; sub-index uses trailing 8h CAMS mean",
      rollingAvg: coTrail.value ?? coMgm3,
      rollingHours: coTrail.hoursUsed || (typeof coMgm3 === "number" ? 1 : 0),
      subIndexDetail: subDetails.co
    }),
    so2: buildMetric({
      value: aqCurrent.sulphur_dioxide,
      unit: "µg/m³",
      source: aqSource,
      timestamp: modelTimestamp,
      averagingNote: "Current hour CAMS model; sub-index uses trailing 24h CAMS mean",
      rollingAvg: so2Trail.value ?? aqCurrent.sulphur_dioxide,
      rollingHours: so2Trail.hoursUsed || (typeof aqCurrent.sulphur_dioxide === "number" ? 1 : 0),
      subIndexDetail: subDetails.so2
    }),
    nh3: buildMetric({
      value: null,
      unit: "µg/m³",
      source: "CPCB 8-pollutant reference",
      timestamp: modelTimestamp,
      averagingNote: "24-hr average required by CPCB NAQI",
      unavailableReason: "Not provided by Open-Meteo CAMS Air Quality API",
      subIndexDetail: subDetails.nh3
    }),
    pb: buildMetric({
      value: null,
      unit: "µg/m³",
      source: "CPCB 8-pollutant reference",
      timestamp: modelTimestamp,
      averagingNote: "24-hr average required by CPCB NAQI",
      unavailableReason: "Not provided by Open-Meteo CAMS Air Quality API",
      subIndexDetail: subDetails.pb
    })
  };

  const europeanVal = typeof aqCurrent.european_aqi === "number" ? Math.round(aqCurrent.european_aqi) : null;
  const usVal = typeof aqCurrent.us_aqi === "number" ? Math.round(aqCurrent.us_aqi) : null;

  const scales = {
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

  const weather = {
    temperature: buildMetric({
      value: wxCurrent.temperature_2m,
      unit: "°C",
      source: wxSource,
      timestamp: wxCurrent.time || modelTimestamp,
      averagingNote: "2m air temperature (model analysis/forecast)"
    }),
    humidity: buildMetric({
      value: wxCurrent.relative_humidity_2m,
      unit: "%",
      source: wxSource,
      timestamp: wxCurrent.time || modelTimestamp,
      averagingNote: "2m relative humidity (model analysis/forecast)"
    }),
    windSpeed: buildMetric({
      value: wxCurrent.wind_speed_10m,
      unit: "km/h",
      source: wxSource,
      timestamp: wxCurrent.time || modelTimestamp,
      averagingNote: "10m wind speed (model analysis/forecast)"
    }),
    windDirectionDegrees: typeof wxCurrent.wind_direction_10m === "number" ? Math.round(wxCurrent.wind_direction_10m) : null,
    windDirectionCompass: formatWindDirection(wxCurrent.wind_direction_10m),
    surfacePressure: buildMetric({
      value: wxCurrent.surface_pressure,
      unit: "hPa",
      source: wxSource,
      timestamp: wxCurrent.time || modelTimestamp,
      averagingNote: "Surface pressure (model analysis/forecast)"
    })
  };

  const wxTimeMap = new Map();
  if (Array.isArray(wxHourly.time)) {
    wxHourly.time.forEach((t, idx) => {
      wxTimeMap.set(t, idx);
    });
  }

  let startIndex = aqTimes.findIndex((t) => modelTimestamp && t >= modelTimestamp.slice(0, 13));
  if (startIndex < 0) startIndex = 0;

  const hourlyForecast = [];
  for (let i = startIndex; i < Math.min(aqTimes.length, startIndex + 24); i++) {
    const t = aqTimes[i];
    const wxIdx = wxTimeMap.get(t);
    const pm25 = typeof aqHourly.pm2_5?.[i] === "number" ? Number(aqHourly.pm2_5[i].toFixed(1)) : null;
    const pm10 = typeof aqHourly.pm10?.[i] === "number" ? Number(aqHourly.pm10[i].toFixed(1)) : null;
    const no2 = typeof aqHourly.nitrogen_dioxide?.[i] === "number" ? Number(aqHourly.nitrogen_dioxide[i].toFixed(1)) : null;
    const o3 = typeof aqHourly.ozone?.[i] === "number" ? Number(aqHourly.ozone[i].toFixed(1)) : null;
    const so2 = typeof aqHourly.sulphur_dioxide?.[i] === "number" ? Number(aqHourly.sulphur_dioxide[i].toFixed(1)) : null;
    const coHourlyMg = typeof aqHourly.carbon_monoxide?.[i] === "number" ? aqHourly.carbon_monoxide[i] / 1000 : null;

    const hourIndicative = calculateIndicativeIndianAqi({
      pm2_5: pm25,
      pm10,
      no2,
      o3,
      co: coHourlyMg,
      so2
    });

    hourlyForecast.push({
      time: t,
      hourLabel: t.slice(11, 16),
      status: "forecast",
      pm2_5: pm25,
      pm10,
      no2,
      o3,
      indianIndicativeAqi: hourIndicative.value,
      europeanAqi: typeof aqHourly.european_aqi?.[i] === "number" ? Math.round(aqHourly.european_aqi[i]) : null,
      usAqi: typeof aqHourly.us_aqi?.[i] === "number" ? Math.round(aqHourly.us_aqi[i]) : null,
      temperature: wxIdx !== undefined && typeof wxHourly.temperature_2m?.[wxIdx] === "number" ? Number(wxHourly.temperature_2m[wxIdx].toFixed(1)) : null,
      humidity: wxIdx !== undefined && typeof wxHourly.relative_humidity_2m?.[wxIdx] === "number" ? Math.round(wxHourly.relative_humidity_2m[wxIdx]) : null,
      windSpeed: wxIdx !== undefined && typeof wxHourly.wind_speed_10m?.[wxIdx] === "number" ? Number(wxHourly.wind_speed_10m[wxIdx].toFixed(1)) : null
    });
  }

  return {
    location: {
      label: locationLabel || `${gridLat.toFixed(2)}°, ${gridLon.toFixed(2)}°`,
      requestedLatitude: Number(requestedLat.toFixed(4)),
      requestedLongitude: Number(requestedLon.toFixed(4)),
      gridLatitude: gridLat,
      gridLongitude: gridLon,
      timezone,
      timezoneAbbreviation,
      gridCaveat:
        "Values represent the nearest Open-Meteo CAMS atmospheric model grid cell (~40 km global resolution), not a physical CPCB monitoring station or exact building-level reading."
    },
    metadata: {
      dataType: "model_forecast",
      isLiveStationSensor: false,
      isDemo: false,
      isStale: false,
      modelTimestamp,
      fetchedAt: new Date().toISOString(),
      sources: [
        "Open-Meteo Air Quality API (CAMS global atmospheric composition forecast)",
        "Open-Meteo Weather Forecast API"
      ]
    },
    pollutants,
    scales,
    weather,
    hourlyForecast
  };
}

/**
 * Builds the offline demonstration winter smog dataset using the shared normalizer.
 *
 * @param {string} [locationLabel]
 * @returns {object}
 */
export function buildDemoDataset(locationLabel = "Demo Location (Anand Vihar Area, Delhi)") {
  return createDemoDataset(normalizeOpenMeteoPayload, locationLabel);
}

export async function getAirQualityData({
  latitude,
  longitude,
  locationLabel,
  demo = false,
  fetchFn = fetchWithTimeout
}) {
  if (demo) {
    return buildDemoDataset(locationLabel || "Demo Location (Delhi Winter Sample)");
  }

  const cacheKey = `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
  const cached = cacheStore.get(cacheKey);
  if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
    return {
      ...cached.payload,
      location: {
        ...cached.payload.location,
        label: locationLabel || cached.payload.location.label
      },
      metadata: {
        ...cached.payload.metadata,
        fromCache: true
      }
    };
  }

  const aqUrl = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  aqUrl.searchParams.set("latitude", String(latitude));
  aqUrl.searchParams.set("longitude", String(longitude));
  aqUrl.searchParams.set(
    "current",
    "pm2_5,pm10,nitrogen_dioxide,ozone,carbon_monoxide,sulphur_dioxide,european_aqi,us_aqi"
  );
  aqUrl.searchParams.set(
    "hourly",
    "pm2_5,pm10,nitrogen_dioxide,ozone,carbon_monoxide,sulphur_dioxide,european_aqi,us_aqi"
  );
  aqUrl.searchParams.set("timezone", "auto");
  aqUrl.searchParams.set("past_days", "1");
  aqUrl.searchParams.set("forecast_days", "2");

  const wxUrl = new URL("https://api.open-meteo.com/v1/forecast");
  wxUrl.searchParams.set("latitude", String(latitude));
  wxUrl.searchParams.set("longitude", String(longitude));
  wxUrl.searchParams.set(
    "current",
    "temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,surface_pressure,weather_code"
  );
  wxUrl.searchParams.set(
    "hourly",
    "temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m"
  );
  wxUrl.searchParams.set("timezone", "auto");
  wxUrl.searchParams.set("past_days", "1");
  wxUrl.searchParams.set("forecast_days", "2");

  try {
    const [aqData, wxData] = await Promise.all([
      fetchFn(aqUrl.toString()),
      fetchFn(wxUrl.toString()).catch(() => null)
    ]);

    const normalized = normalizeOpenMeteoPayload({
      aqData,
      wxData,
      locationLabel,
      requestedLat: latitude,
      requestedLon: longitude
    });

    cacheStore.set(cacheKey, {
      cachedAt: Date.now(),
      payload: normalized
    });

    return normalized;
  } catch (err) {
    if (cached) {
      return {
        ...cached.payload,
        location: {
          ...cached.payload.location,
          label: locationLabel || cached.payload.location.label
        },
        metadata: {
          ...cached.payload.metadata,
          isStale: true,
          staleReason: `Upstream Open-Meteo request failed (${err.message}). Showing last successful model snapshot from ${cached.payload.metadata.fetchedAt}.`
        }
      };
    }
    throw err;
  }
}

/**
 * Stores a normalized air-quality snapshot in the server cache by rounded coordinates.
 */
export function storeCachedAirQuality(latitude, longitude, payload) {
  if (typeof latitude !== "number" || typeof longitude !== "number" || !payload) return;
  const cacheKey = `${latitude.toFixed(2)},${longitude.toFixed(2)}`;
  cacheStore.set(cacheKey, {
    cachedAt: Date.now(),
    payload
  });
}

export function clearAirQualityCache() {
  cacheStore.clear();
}
