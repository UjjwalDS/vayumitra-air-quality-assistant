/**
 * Express API route registration, Zod request schemas, and response bundling.
 */

import { z } from "zod";
import {
  buildOpenMeteoUrls,
  normalizeOpenMeteoPayload,
  PRESET_LOCATIONS,
  storeCachedAirQuality
} from "../services/airQualityService.js";
import { calculateIndicativeIndianAqi } from "../services/aqiCalculator.js";
import {
  buildChecklistForPersona,
  buildChronologicalActionPlan,
  buildCompanionPlaybook,
  buildInterventions,
  PERSONA_META
} from "../services/recommendationEngine.js";

const airQualityQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).default(28.6469),
  lon: z.coerce.number().min(-180).max(180).default(77.3164),
  label: z.string().trim().max(120).optional(),
  persona: z.enum(["family", "elderly", "commuter", "rwa"]).default("family"),
  hepa: z.enum(["true", "false"]).optional().default("false"),
  activity: z.enum(["general", "outdoor_play", "commute", "exercise"]).optional().default("general"),
  demo: z.enum(["true", "false"]).optional().default("false")
});

const normalizeBodySchema = z.object({
  lat: z.coerce.number().min(-90).max(90),
  lon: z.coerce.number().min(-180).max(180),
  label: z.string().trim().max(120).optional(),
  persona: z.enum(["family", "elderly", "commuter", "rwa"]).default("family"),
  hasHepaFilter: z.boolean().optional().default(false),
  activity: z.enum(["general", "outdoor_play", "commute", "exercise"]).optional().default("general"),
  aqData: z.object({
    current: z.record(z.string(), z.unknown()).optional(),
    hourly: z.record(z.string(), z.unknown()).optional()
  }).passthrough(),
  wxData: z.record(z.string(), z.unknown()).nullable().optional()
});

const recommendationsBodySchema = z.object({
  persona: z.enum(["family", "elderly", "commuter", "rwa"]).default("family"),
  hasHepaFilter: z.boolean().optional().default(false),
  plannedActivity: z.enum(["general", "outdoor_play", "commute", "exercise"]).optional().default("general"),
  environmentalData: z.record(z.string(), z.unknown()).optional().default({})
});

const optionalPollutantNum = z.preprocess(
  (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
  z.number().min(0).max(5000).optional()
);

const manualAqiBodySchema = z.object({
  pm2_5: optionalPollutantNum,
  pm10: optionalPollutantNum,
  no2: optionalPollutantNum,
  so2: optionalPollutantNum,
  co: optionalPollutantNum,
  o3: optionalPollutantNum,
  nh3: optionalPollutantNum,
  pb: optionalPollutantNum
});

const assistantBodySchema = z.object({
  question: z.string().trim().min(2).max(600),
  persona: z.enum(["family", "elderly", "commuter", "rwa"]).default("family"),
  hasHepaFilter: z.boolean().optional().default(false),
  plannedActivity: z.enum(["general", "outdoor_play", "commute", "exercise"]).optional().default("general"),
  history: z.array(z.object({ role: z.enum(["user", "model"]), text: z.string().max(1200) })).max(10).optional().default([]),
  environmentalContext: z.record(z.string(), z.unknown()).optional().default({})
});

function buildPersonalizedBundle({ envData, persona, hasHepaFilter, activity }) {
  const actionPlan = buildChronologicalActionPlan({
    hourlyForecast: envData.hourlyForecast || [],
    persona,
    hasHepaFilter,
    plannedActivity: activity
  });
  const interventions = buildInterventions({
    environmentalData: envData,
    actionPlan,
    persona,
    hasHepaFilter,
    plannedActivity: activity
  });
  return {
    persona: PERSONA_META[persona],
    preferences: { hasHepaFilter, plannedActivity: activity },
    actionPlan,
    interventions,
    checklist: buildChecklistForPersona(persona, hasHepaFilter),
    companionPlaybook: buildCompanionPlaybook({
      environmentalData: envData,
      actionPlan,
      persona,
      hasHepaFilter,
      plannedActivity: activity
    })
  };
}

function registerAirQualityRoutes(app, { airQualityFetcher, dataLimiter }) {
  app.get("/api/air-quality", dataLimiter, async (req, res) => {
    const parsed = airQualityQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid air quality query parameters",
        details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)
      });
    }

    const { lat, lon, label, persona, hepa, activity, demo } = parsed.data;
    try {
      const envData = await airQualityFetcher({ latitude: lat, longitude: lon, locationLabel: label, demo: demo === "true" });
      return res.json({ ...envData, ...buildPersonalizedBundle({ envData, persona, hasHepaFilter: hepa === "true", activity }) });
    } catch (err) {
      console.error("[air-quality] Upstream fetch failed:", err?.message || err);
      return res.status(502).json({
        error: "Unable to fetch environmental model data from Open-Meteo.",
        canRetry: true,
        canUseDemo: true,
        fallbackUrls: buildOpenMeteoUrls({ latitude: lat, longitude: lon }),
        detail: process.env.NODE_ENV === "development" ? err.message : undefined
      });
    }
  });

  app.post("/api/air-quality/normalize", dataLimiter, (req, res) => {
    const parsed = normalizeBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid Open-Meteo normalization payload" });
    }
    const { lat, lon, label, persona, hasHepaFilter, activity, aqData, wxData } = parsed.data;
    const envData = normalizeOpenMeteoPayload({
      aqData,
      wxData: wxData || null,
      locationLabel: label,
      requestedLat: lat,
      requestedLon: lon
    });
    storeCachedAirQuality(lat, lon, envData);
    return res.json({ ...envData, ...buildPersonalizedBundle({ envData, persona, hasHepaFilter, activity }) });
  });
}

function registerAdvisoryRoutes(app, { gemini, dataLimiter, aiLimiter }) {
  app.post("/api/recommendations", dataLimiter, (req, res) => {
    const parsed = recommendationsBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid recommendation request body" });
    }
    const { persona, hasHepaFilter, plannedActivity, environmentalData } = parsed.data;
    return res.json(buildPersonalizedBundle({ envData: environmentalData, persona, hasHepaFilter, activity: plannedActivity }));
  });

  app.post("/api/aqi/calculate", dataLimiter, (req, res) => {
    const parsed = manualAqiBodySchema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid pollutant concentration inputs (must be non-negative numbers)." });
    }
    return res.json(calculateIndicativeIndianAqi(parsed.data, { mode: "manual" }));
  });

  app.post("/api/assistant", aiLimiter, async (req, res) => {
    const parsed = assistantBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid assistant request.",
        details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)
      });
    }
    const { question, persona, hasHepaFilter, plannedActivity, history, environmentalContext } = parsed.data;
    const actionPlan = buildChronologicalActionPlan({
      hourlyForecast: environmentalContext?.hourlyForecast || [],
      persona,
      hasHepaFilter,
      plannedActivity
    });
    const result = await gemini.askAssistant({
      question,
      history,
      context: { ...environmentalContext, persona, hasHepaFilter, plannedActivity, actionPlan }
    });
    return res.json(result);
  });
}

/**
 * Registers all REST API routes on the Express app instance.
 */
export function registerApiRoutes(app, { airQualityFetcher, locationSearcher, gemini, dataLimiter, aiLimiter }) {
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      service: "VayuMitra API",
      geminiConfigured: gemini.isConfigured(),
      geminiModel: gemini.getModelName(),
      timestamp: new Date().toISOString()
    });
  });

  app.get("/api/locations/search", dataLimiter, async (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.slice(0, 80) : "";
    res.json(await locationSearcher(q));
  });

  app.get("/api/locations/presets", (_req, res) => {
    res.json({ results: PRESET_LOCATIONS });
  });

  registerAirQualityRoutes(app, { airQualityFetcher, dataLimiter });
  registerAdvisoryRoutes(app, { gemini, dataLimiter, aiLimiter });
}
