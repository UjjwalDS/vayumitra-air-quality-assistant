export async function fetchHealthStatus() {
  const res = await fetch("/api/health");
  if (!res.ok) throw new Error(`Health check failed (${res.status})`);
  return res.json();
}

export async function searchLocations(query) {
  const url = new URL("/api/locations/search", window.location.origin);
  url.searchParams.set("q", query || "");
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Location search failed (${res.status})`);
  const data = await res.json();

  // If shared server IP hit offline/rate-limit fallback with a typed query, try Open-Meteo Geocoding directly from browser
  const trimmed = (query || "").trim();
  if (trimmed && data.source === "preset_fallback_offline") {
    try {
      const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
      geoUrl.searchParams.set("name", trimmed);
      geoUrl.searchParams.set("count", "8");
      geoUrl.searchParams.set("language", "en");
      geoUrl.searchParams.set("format", "json");
      const geoRes = await fetch(geoUrl);
      if (geoRes.ok) {
        const geoJson = await geoRes.json();
        const apiResults = (geoJson.results || []).map((item) => ({
          name: item.name,
          admin1: item.admin1 || "",
          country: item.country || "",
          latitude: Number(item.latitude.toFixed(4)),
          longitude: Number(item.longitude.toFixed(4)),
          timezone: item.timezone || "auto"
        }));
        if (apiResults.length > 0) {
          return { results: apiResults, source: "open-meteo-geocoding-browser" };
        }
      }
    } catch {
      // Keep server preset fallback results
    }
  }
  return data;
}

async function fetchOpenMeteoDirectFromBrowser({ lat, lon }) {
  const aqUrl = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
  aqUrl.searchParams.set("latitude", String(lat));
  aqUrl.searchParams.set("longitude", String(lon));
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
  wxUrl.searchParams.set("latitude", String(lat));
  wxUrl.searchParams.set("longitude", String(lon));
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

  const [aqRes, wxRes] = await Promise.all([
    fetch(aqUrl),
    fetch(wxUrl).catch(() => null)
  ]);

  if (!aqRes.ok) {
    throw new Error(`Open-Meteo direct HTTP ${aqRes.status}`);
  }
  const aqData = await aqRes.json();
  const wxData = wxRes && wxRes.ok ? await wxRes.json() : null;
  return { aqData, wxData };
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
  if (res.ok) {
    return data;
  }

  // Fallback path when cloud server egress IP is rate-limited (429) by Open-Meteo:
  // fetch live Open-Meteo feeds directly from the user's browser and normalize via backend.
  if (!demo) {
    try {
      const { aqData, wxData } = await fetchOpenMeteoDirectFromBrowser({ lat, lon });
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
      if (normRes.ok) {
        return normRes.json();
      }
    } catch {
      // Fall through to surface original structured error below
    }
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
    body: JSON.stringify({
      persona,
      hasHepaFilter,
      plannedActivity,
      environmentalData
    })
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
