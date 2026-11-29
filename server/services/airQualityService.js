/**
 * Open-Meteo Environmental Data Client, Cache, and Location Search Service
 */

import { PRESET_LOCATIONS, createDemoDataset } from "../data/presetLocations.js";
import { normalizeOpenMeteoPayload } from "./payloadNormalizer.js";

export { PRESET_LOCATIONS, normalizeOpenMeteoPayload };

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
      if (res.ok) {
        return await res.json();
      }
      const err = new Error(`Upstream HTTP ${res.status}`);
      err.status = res.status;
      if (attempt >= retries || !RETRYABLE_STATUS.has(res.status)) {
        throw err;
      }
      lastError = err;
    } catch (err) {
      lastError = err;
      if (attempt >= retries || (err.status && !RETRYABLE_STATUS.has(err.status))) {
        throw err;
      }
    } finally {
      clearTimeout(timer);
    }
    await new Promise((resolve) => setTimeout(resolve, 600));
  }
  throw lastError;
}

/**
 * Builds canonical Open-Meteo Air Quality and Weather URLs for given coordinates.
 */
export function buildOpenMeteoUrls({ latitude, longitude }) {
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

  return { aqUrl: aqUrl.toString(), wxUrl: wxUrl.toString() };
}

/**
 * Searches Open-Meteo geocoding with graceful offline fallback to Indian presets.
 */
export async function searchLocations(query) {
  const trimmed = (query || "").trim();
  if (!trimmed) {
    return { results: PRESET_LOCATIONS, source: "preset_indian_cities" };
  }

  const lower = trimmed.toLowerCase();
  const localMatches = PRESET_LOCATIONS.filter(
    (loc) => loc.name.toLowerCase().includes(lower) || loc.admin1.toLowerCase().includes(lower)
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
    return { results: localMatches, source: "preset_fallback_offline" };
  }
}

/**
 * Builds the offline demonstration winter smog dataset using the shared normalizer.
 */
export function buildDemoDataset(locationLabel = "Demo Location (Anand Vihar Area, Delhi)") {
  return createDemoDataset(normalizeOpenMeteoPayload, locationLabel);
}

function withCachedMetadata(cachedPayload, locationLabel, metaOverrides) {
  return {
    ...cachedPayload,
    location: {
      ...cachedPayload.location,
      label: locationLabel || cachedPayload.location.label
    },
    metadata: {
      ...cachedPayload.metadata,
      ...metaOverrides
    }
  };
}

/**
 * Fetches live Open-Meteo air-quality & weather feeds with TTL cache and stale fallback.
 */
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
    return withCachedMetadata(cached.payload, locationLabel, { fromCache: true });
  }

  const { aqUrl, wxUrl } = buildOpenMeteoUrls({ latitude, longitude });

  try {
    const [aqData, wxData] = await Promise.all([
      fetchFn(aqUrl),
      fetchFn(wxUrl).catch(() => null)
    ]);

    const normalized = normalizeOpenMeteoPayload({
      aqData,
      wxData,
      locationLabel,
      requestedLat: latitude,
      requestedLon: longitude
    });

    cacheStore.set(cacheKey, { cachedAt: Date.now(), payload: normalized });
    return normalized;
  } catch (err) {
    if (cached) {
      return withCachedMetadata(cached.payload, locationLabel, {
        isStale: true,
        staleReason: `Upstream Open-Meteo request failed (${err.message}). Showing last successful model snapshot from ${cached.payload.metadata.fetchedAt}.`
      });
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
  cacheStore.set(cacheKey, { cachedAt: Date.now(), payload });
}

export function clearAirQualityCache() {
  cacheStore.clear();
}
