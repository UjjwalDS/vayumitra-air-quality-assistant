/**
 * Frontend REST client for VayuMitra backend APIs and direct browser Open-Meteo fallback.
 */

export async function fetchHealthStatus() {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error(`Health check failed (${res.status})`);
  return res.json();
}

async function fetchDirectGeocodingFallback(trimmed) {
  try {
    const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
    geoUrl.searchParams.set("name", trimmed);
    geoUrl.searchParams.set("count", "8");
    geoUrl.searchParams.set("language", "en");
    geoUrl.searchParams.set("format", "json");
    const geoRes = await fetch(geoUrl);
    if (!geoRes.ok) return null;
    const geoJson = await geoRes.json();
    const apiResults = (geoJson.results || []).map((item) => ({
      name: item.name,
      admin1: item.admin1 || "",
      country: item.country || "",
      latitude: Number(item.latitude.toFixed(4)),
      longitude: Number(item.longitude.toFixed(4)),
      timezone: item.timezone || "auto"
    }));
    return apiResults.length > 0 ? { results: apiResults, source: "open-meteo-geocoding-browser" } : null;
  } catch {
    return null;
  }
}

export async function searchLocations(query) {
  const url = new URL("/api/locations/search", window.location.origin);
  url.searchParams.set("q", query || "");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Location search failed (${res.status})`);
  const data = await res.json();

  const trimmed = (query || "").trim();
  if (trimmed && data.source === "preset_fallback_offline") {
    const direct = await fetchDirectGeocodingFallback(trimmed);
    if (direct) return direct;
  }
  return data;
}

async function tryBrowserDirectAirQualityFallback({ fallbackUrls, lat, lon, label, persona, hepa, activity }) {
  if (!fallbackUrls?.aqUrl) return null;
  try {
    const [aqRes, wxRes] = await Promise.all([
      fetch(fallbackUrls.aqUrl),
      fallbackUrls.wxUrl ? fetch(fallbackUrls.wxUrl).catch(() => null) : Promise.resolve(null)
    ]);
    if (!aqRes.ok) return null;

    const aqData = await aqRes.json();
    const wxData = wxRes && wxRes.ok ? await wxRes.json() : null;

    const normRes = await fetch("/api/air-quality/normalize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        lat,
        lon,
        label,
        persona: persona || "family",
        hasHepaFilter: Boolean(hepa),
        activity: activity || "general",
        aqData,
        wxData
      })
    });
    return normRes.ok ? await normRes.json() : null;
  } catch {
    return null;
  }
}

export async function fetchAirQuality({ lat, lon, label, persona, hepa, activity, demo }) {
  const url = new URL("/api/air-quality", window.location.origin);
  url.searchParams.set("lat", String(lat));
  url.searchParams.set("lon", String(lon));
  if (label) url.searchParams.set("label", label);
  url.searchParams.set("persona", persona || "family");
  url.searchParams.set("hepa", hepa ? "true" : "false");
  url.searchParams.set("activity", activity || "general");
  url.searchParams.set("demo", demo ? "true" : "false");

  const res = await fetch(url);
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data;

  if (!demo) {
    const directNormalized = await tryBrowserDirectAirQualityFallback({
      fallbackUrls: data.fallbackUrls,
      lat,
      lon,
      label,
      persona,
      hepa,
      activity
    });
    if (directNormalized) return directNormalized;
  }

  const err = new Error(data.error || `Failed to load environmental data (${res.status})`);
  err.canRetry = data.canRetry ?? true;
  err.canUseDemo = data.canUseDemo ?? true;
  throw err;
}

export async function fetchUpdatedRecommendations({ persona, hasHepaFilter, plannedActivity, environmentalData }) {
  const res = await fetch("/api/recommendations", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ persona, hasHepaFilter, plannedActivity, environmentalData })
  });
  if (!res.ok) throw new Error(`Failed to update recommendations (${res.status})`);
  return res.json();
}

export async function askVayuMitraAssistant({
  question,
  persona,
  hasHepaFilter,
  plannedActivity,
  history,
  environmentalContext
}) {
  const res = await fetch("/api/assistant", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      question,
      persona,
      hasHepaFilter,
      plannedActivity,
      history,
      environmentalContext
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Assistant request failed (${res.status})`);
  }
  return data;
}

export async function calculateManualCpcbAqi(pollutants) {
  const res = await fetch("/api/aqi/calculate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(pollutants)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Manual AQI calculation failed (${res.status})`);
  }
  return data;
}
