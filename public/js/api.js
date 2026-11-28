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
  return res.json();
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
  if (!res.ok) {
    const err = new Error(data.error || `Failed to load environmental data (${res.status})`);
    err.canRetry = data.canRetry ?? true;
    err.canUseDemo = data.canUseDemo ?? true;
    throw err;
  }
  return data;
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
