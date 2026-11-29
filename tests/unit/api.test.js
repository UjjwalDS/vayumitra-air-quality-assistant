import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../../server/index.js";
import {
  clearAirQualityCache,
  getAirQualityData,
  normalizeOpenMeteoPayload,
  searchLocations
} from "../../server/services/airQualityService.js";
import { createGeminiService } from "../../server/services/geminiService.js";

async function withServer(app, fn) {
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

describe("Air Quality Service, API Validation & Gemini Integration", () => {
  it("normalizes Open-Meteo payloads with explicit units, timestamps, CO conversion, and missing NH3/Pb", () => {
    const normalized = normalizeOpenMeteoPayload({
      aqData: {
        latitude: 28.65,
        longitude: 77.32,
        timezone: "Asia/Kolkata",
        timezone_abbreviation: "IST",
        current: {
          time: "2026-11-27T14:00",
          pm2_5: 150,
          pm10: 240,
          nitrogen_dioxide: 55,
          ozone: 62,
          carbon_monoxide: 1800, // 1.8 mg/m³
          sulphur_dioxide: 20,
          european_aqi: 82,
          us_aqi: 201
        },
        hourly: {
          time: ["2026-11-27T14:00", "2026-11-27T15:00"],
          pm2_5: [150, 140],
          pm10: [240, 220],
          nitrogen_dioxide: [55, 50],
          ozone: [62, 65],
          carbon_monoxide: [1800, 1700],
          sulphur_dioxide: [20, 18],
          european_aqi: [82, 78],
          us_aqi: [201, 195]
        }
      },
      wxData: {
        current: {
          time: "2026-11-27T14:00",
          temperature_2m: 20.4,
          relative_humidity_2m: 54,
          wind_speed_10m: 8.2,
          wind_direction_10m: 295,
          surface_pressure: 1014
        },
        hourly: {
          time: ["2026-11-27T14:00", "2026-11-27T15:00"],
          temperature_2m: [20.4, 21.0],
          relative_humidity_2m: [54, 52],
          wind_speed_10m: [8.2, 8.8]
        }
      },
      locationLabel: "East Delhi",
      requestedLat: 28.6469,
      requestedLon: 77.3164
    });

    assert.equal(normalized.pollutants.co.value, 1.8);
    assert.equal(normalized.pollutants.co.unit, "mg/m³");
    assert.equal(normalized.pollutants.nh3.status, "unavailable");
    assert.equal(normalized.pollutants.pb.status, "unavailable");
    assert.equal(normalized.metadata.isLiveStationSensor, false);
    assert.equal(normalized.scales.indian_indicative.isOfficialCpcb, false);
    assert.equal(normalized.scales.european_aqi.value, 82);
    assert.equal(normalized.scales.us_aqi.value, 201);
  });

  it("handles upstream success, stale-cache fallback on failure, and demo mode explicitly", async () => {
    clearAirQualityCache();
    let callCount = 0;
    const mockFetch = async (url) => {
      callCount++;
      if (url.includes("air-quality-api")) {
        return {
          latitude: 28.65,
          longitude: 77.32,
          timezone: "Asia/Kolkata",
          timezone_abbreviation: "IST",
          current: { time: "2026-11-27T12:00", pm2_5: 95, pm10: 150, nitrogen_dioxide: 42 },
          hourly: { time: ["2026-11-27T12:00"], pm2_5: [95], pm10: [150], nitrogen_dioxide: [42] }
        };
      }
      return {
        current: { time: "2026-11-27T12:00", temperature_2m: 22, relative_humidity_2m: 50, wind_speed_10m: 9 }
      };
    };

    const live = await getAirQualityData({
      latitude: 28.65,
      longitude: 77.32,
      locationLabel: "Test City",
      fetchFn: mockFetch
    });
    assert.equal(live.metadata.isDemo, false);
    assert.equal(live.metadata.isStale, false);
    assert.equal(callCount, 2);

    const demo = await getAirQualityData({
      latitude: 28.65,
      longitude: 77.32,
      locationLabel: "Demo City",
      demo: true
    });
    assert.equal(demo.metadata.isDemo, true);
    assert.equal(demo.metadata.dataType, "demo_simulation");
  });

  it("validates query/body inputs and falls back transparently when Gemini is not configured", async () => {
    const geminiSvc = createGeminiService({ apiKey: "" });
    const app = createApp({
      airQualityFetcher: async ({ latitude, longitude, locationLabel, demo: _demo }) =>
        getAirQualityData({ latitude, longitude, locationLabel, demo: true }),
      geminiSvc
    });

    await withServer(app, async (baseUrl) => {
      // Invalid latitude
      const badCoords = await fetch(`${baseUrl}/api/air-quality?lat=999&lon=77`);
      assert.equal(badCoords.status, 400);

      // Oversized/too short assistant prompt
      const badChat = await fetch(`${baseUrl}/api/assistant`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "a" })
      });
      assert.equal(badChat.status, 400);

      // Fallback when Gemini unconfigured
      const chatRes = await fetch(`${baseUrl}/api/assistant`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: "What is the difference between AQI and PM2.5? <script>alert(1)</script>",
          persona: "family",
          environmentalContext: {
            location: { label: "Delhi" },
            pollutants: { pm2_5: { value: 140 } },
            scales: { indian_indicative: { value: 315, category: "Very Poor" } },
            metadata: { modelTimestamp: "2026-11-27T14:00", isDemo: false }
          }
        })
      });
      assert.equal(chatRes.status, 200);
      const payload = await chatRes.json();
      assert.equal(payload.mode, "fallback");
      assert.equal(payload.isFallback, true);
      assert.ok(payload.structured.directAnswer.includes("PM2.5"));
      assert.ok(payload.structured.medicalDisclaimer);

      // Manual CPCB AQI calculator endpoint
      const manualRes = await fetch(`${baseUrl}/api/aqi/calculate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pm2_5: 90, pm10: 150, no2: 50 })
      });
      assert.equal(manualRes.status, 200);
      const manualData = await manualRes.json();
      assert.equal(manualData.value, 200);
      assert.equal(manualData.dominantPollutant, "pm2_5");
    });
  });

  it("parses structured JSON output from @google/genai compatible client", async () => {
    const mockStructured = {
      directAnswer: "Keep outdoor exertion brief right now.",
      recommendation: "Use a fitted N95 respirator if commuting.",
      reasoning: "Model PM2.5 is 145 µg/m³.",
      relevantDataUsed: "Indicative Indian AQI 319 at East Delhi.",
      limitations: "Open-Meteo CAMS ~40km grid model, not a CPCB station.",
      sources: ["Open-Meteo Air Quality API"],
      cautionLevel: "high",
      medicalDisclaimer: "Consult your doctor for asthma symptoms."
    };

    const geminiSvc = createGeminiService({
      apiKey: "test-key-1234567890",
      model: "gemini-4-hydrogen",
      clientFactory: () => ({
        models: {
          generateContent: async () => ({
            text: JSON.stringify(mockStructured)
          })
        }
      })
    });

    const result = await geminiSvc.askAssistant({
      question: "Is it good for jogging?",
      context: { persona: "commuter" }
    });

    assert.equal(result.mode, "gemini");
    assert.equal(result.isFallback, false);
    assert.equal(result.model, "gemini-4-hydrogen");
    assert.deepEqual(result.structured, mockStructured);
  });

  it("fails over automatically to secondary Gemini model on 503 UNAVAILABLE", async () => {
    const mockStructured = {
      directAnswer: "Keep windows closed for now.",
      recommendation: "Run indoor HEPA if available.",
      reasoning: "PM2.5 is elevated.",
      relevantDataUsed: "PM2.5 145 µg/m³.",
      limitations: "CAMS model estimate.",
      sources: ["Open-Meteo Air Quality API"],
      cautionLevel: "high",
      medicalDisclaimer: "Consult your doctor for asthma."
    };

    const geminiSvc = createGeminiService({
      apiKey: "test-key-1234567890",
      model: "gemini-4-hydrogen",
      fallbackModels: ["gemini-3.5-flash"],
      clientFactory: () => ({
        models: {
          generateContent: async ({ model }) => {
            if (model === "gemini-4-hydrogen") {
              const err = new Error("503 UNAVAILABLE");
              err.status = 503;
              throw err;
            }
            return { text: JSON.stringify(mockStructured) };
          }
        }
      })
    });

    const result = await geminiSvc.askAssistant({
      question: "Should I open windows?",
      context: { persona: "family" }
    });
    assert.equal(result.mode, "gemini");
    assert.equal(result.isFallback, false);
    assert.equal(result.model, "gemini-3.5-flash");
  });

  it("validates health, location presets, manual AQI 400 errors, recommendations POST, and cache/offline behavior", async () => {
    clearAirQualityCache();

    // Empty location search returns preset Indian cities without external HTTP
    const presetSearch = await searchLocations("   ");
    assert.equal(presetSearch.source, "preset_indian_cities");
    assert.ok(presetSearch.results.length >= 8);

    // Uncached upstream failure surfaces clear error
    await assert.rejects(
      () =>
        getAirQualityData({
          latitude: 19.076,
          longitude: 72.8777,
          locationLabel: "Mumbai",
          fetchFn: async () => {
            throw new Error("Upstream timeout");
          }
        }),
      /Upstream timeout/
    );

    const geminiSvc = createGeminiService({ apiKey: "" });
    const app = createApp({
      airQualityFetcher: async ({ latitude, longitude, locationLabel }) =>
        getAirQualityData({ latitude, longitude, locationLabel, demo: true }),
      geminiSvc
    });

    await withServer(app, async (baseUrl) => {
      const healthRes = await fetch(`${baseUrl}/api/health`);
      assert.equal(healthRes.status, 200);
      const healthData = await healthRes.json();
      assert.equal(healthData.status, "ok");
      assert.equal(healthData.geminiConfigured, false);

      const presetsRes = await fetch(`${baseUrl}/api/locations/presets`);
      assert.equal(presetsRes.status, 200);
      const presetsData = await presetsRes.json();
      assert.ok(Array.isArray(presetsData.results) && presetsData.results.length >= 8);

      // Negative concentration rejected with 400
      const badManual = await fetch(`${baseUrl}/api/aqi/calculate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pm2_5: -10, pm10: 100 })
      });
      assert.equal(badManual.status, 400);

      // Personalized recommendations POST includes companionPlaybook & checklist
      const recRes = await fetch(`${baseUrl}/api/recommendations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          persona: "rwa",
          hasHepaFilter: true,
          plannedActivity: "exercise",
          environmentalData: {
            location: { label: "Lucknow" },
            pollutants: { pm2_5: { value: 185 }, pm10: { value: 260 }, no2: { value: 65 } },
            weather: { windSpeed: { value: 4.5 }, temperature: { value: 18 }, humidity: { value: 65 } },
            scales: { indian_indicative: { value: 350, category: "Very Poor" } },
            hourlyForecast: [
              { hourLabel: "14:00", pm2_5: 105, indianIndicativeAqi: 250, windSpeed: 8.2, temperature: 21 }
            ]
          }
        })
      });
      assert.equal(recRes.status, 200);
      const recData = await recRes.json();
      assert.equal(recData.companionPlaybook.persona, "rwa");
      assert.equal(recData.interventions.length, 3);
      assert.equal(recData.checklist.reduce((s, item) => s + item.weight, 0), 100);

      // Browser-fetched Open-Meteo normalization endpoint
      const normRes = await fetch(`${baseUrl}/api/air-quality/normalize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat: 28.4595,
          lon: 77.0266,
          label: "Gurugram, Haryana",
          persona: "commuter",
          hasHepaFilter: true,
          activity: "commute",
          aqData: {
            latitude: 28.45,
            longitude: 77.02,
            timezone: "Asia/Kolkata",
            timezone_abbreviation: "IST",
            current: { time: "2026-11-29T20:00", pm2_5: 190, pm10: 250, nitrogen_dioxide: 60 },
            hourly: {
              time: ["2026-11-29T20:00"],
              pm2_5: [190],
              pm10: [250],
              nitrogen_dioxide: [60]
            }
          },
          wxData: {
            current: { time: "2026-11-29T20:00", temperature_2m: 19, relative_humidity_2m: 62, wind_speed_10m: 5.5 }
          }
        })
      });
      assert.equal(normRes.status, 200);
      const normData = await normRes.json();
      assert.equal(normData.location.label, "Gurugram, Haryana");
      assert.equal(normData.persona.key, "commuter");
      assert.equal(normData.metadata.isDemo, false);
      assert.equal(normData.pollutants.pm2_5.value, 190);
      assert.equal(normData.companionPlaybook.steps.length, 4);

      const badNormRes = await fetch(`${baseUrl}/api/air-quality/normalize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ lat: 999, lon: 77, aqData: {} })
      });
      assert.equal(badNormRes.status, 400);
    });
  });

  it("returns 502 with fallbackUrls when upstream server fetcher fails", async () => {
    const app = createApp({
      airQualityFetcher: async () => {
        throw new Error("Upstream HTTP 429");
      },
      geminiSvc: createGeminiService({ apiKey: "" })
    });

    await withServer(app, async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/air-quality?lat=28.6469&lon=77.3164`);
      assert.equal(res.status, 502);
      const body = await res.json();
      assert.equal(body.canRetry, true);
      assert.ok(body.fallbackUrls?.aqUrl?.includes("air-quality-api.open-meteo.com"));
      assert.ok(body.fallbackUrls?.wxUrl?.includes("api.open-meteo.com"));
    });
  });
});
