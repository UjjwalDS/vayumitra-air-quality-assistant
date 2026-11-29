import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { buildDeterministicFallback } from "../../server/services/fallbackAdvisor.js";
import { buildOpenMeteoUrls, clearAirQualityCache, getAirQualityData, storeCachedAirQuality } from "../../server/services/airQualityService.js";
import { formatRelativeAge, formatShortTimestamp, getTierStyle, TIER_STYLES } from "../../public/js/domUtils.js";

describe("Frontend Utilities, URL Builder, Cache Reuse & Fallback Advisor", () => {
  it("formats short timestamps, relative ages, and falls back safely for unknown AQI tiers", () => {
    assert.equal(formatShortTimestamp("2026-11-29T21:15"), "2026-11-29 21:15");
    assert.equal(formatShortTimestamp(null), "Time unavailable");
    assert.equal(formatRelativeAge(new Date().toISOString()), "just now");
    assert.equal(getTierStyle("unknown_tier"), TIER_STYLES.unavailable);
    assert.equal(getTierStyle("very_poor").text, "text-error");
  });

  it("builds canonical Open-Meteo URLs and reuses externally populated normalized cache", async () => {
    clearAirQualityCache();
    const { aqUrl, wxUrl } = buildOpenMeteoUrls({ latitude: 28.6469, longitude: 77.3164 });
    assert.ok(aqUrl.startsWith("https://air-quality-api.open-meteo.com/v1/air-quality"));
    assert.ok(wxUrl.startsWith("https://api.open-meteo.com/v1/forecast"));

    const seededPayload = {
      location: { label: "Cached Delhi", gridLatitude: 28.65, gridLongitude: 77.32 },
      metadata: { fetchedAt: new Date().toISOString(), isDemo: false, isStale: false },
      pollutants: { pm2_5: { value: 180 } },
      scales: { indian_indicative: { value: 346, category: "Very Poor", severityTier: "very_poor" } },
      weather: { windSpeed: { value: 4.0 } },
      hourlyForecast: []
    };
    storeCachedAirQuality(28.6469, 77.3164, seededPayload);

    let fetchCalled = false;
    const hit = await getAirQualityData({
      latitude: 28.6469,
      longitude: 77.3164,
      locationLabel: "Anand Vihar",
      fetchFn: async () => {
        fetchCalled = true;
        throw new Error("Should not hit upstream while cache is warm");
      }
    });
    assert.equal(fetchCalled, false);
    assert.equal(hit.metadata.fromCache, true);
    assert.equal(hit.location.label, "Anand Vihar");
  });

  it("routes rule-based fallback advisor cleanly across domain topics and unavailable states", () => {
    const richCtx = {
      location: { label: "Noida" },
      pollutants: { pm2_5: { value: 165 }, pm10: { value: 230 } },
      scales: { indian_indicative: { value: 335, category: "Very Poor" } },
      metadata: { modelTimestamp: "2026-11-29T20:00" },
      actionPlan: { lowestHour: { hour: "14:00", pm2_5: 105 } },
      persona: "commuter"
    };

    const maskReply = buildDeterministicFallback({ question: "Should I wear N95 or cloth mask commuting?", context: richCtx, reason: "test" });
    assert.equal(maskReply.isFallback, true);
    assert.equal(maskReply.structured.cautionLevel, "high");
    assert.ok(maskReply.structured.directAnswer.includes("N95"));

    const ventReply = buildDeterministicFallback({ question: "Should I open windows to ventilate indoors?", context: richCtx, reason: "test" });
    assert.ok(ventReply.structured.directAnswer.includes("165"));

    const kidsReply = buildDeterministicFallback({ question: "Can kids play outdoors today?", context: richCtx, reason: "test" });
    assert.ok(kidsReply.structured.recommendation.includes("commuter"));

    const rwaReply = buildDeterministicFallback({ question: "What RWA community actions help?", context: richCtx, reason: "test" });
    assert.ok(rwaReply.structured.directAnswer.includes("RWAs"));

    const unavailableReply = buildDeterministicFallback({ question: "General check", context: {}, reason: "offline" });
    assert.equal(unavailableReply.structured.cautionLevel, "unavailable");
    assert.ok(unavailableReply.structured.relevantDataUsed.includes("unavailable"));
  });
});
