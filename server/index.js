import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import {
  getAirQualityData,
  normalizeOpenMeteoPayload,
  PRESET_LOCATIONS,
  searchLocations,
  storeCachedAirQuality
} from "./services/airQualityService.js";
import { calculateIndicativeIndianAqi } from "./services/aqiCalculator.js";
import {
  buildChecklistForPersona,
  buildChronologicalActionPlan,
  buildCompanionPlaybook,
  buildInterventions,
  PERSONA_META
} from "./services/recommendationEngine.js";
import { createGeminiService } from "./services/geminiService.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");

const airQualityQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).default(28.6469),
  lon: z.coerce.number().min(-180).max(180).default(77.3164),
  label: z.string().trim().max(120).optional(),
  persona: z.enum(["family", "elderly", "commuter", "rwa"]).default("family"),
  hepa: z.enum(["true", "false"]).optional().default("false"),
  activity: z.enum(["general", "outdoor_play", "commute", "exercise"]).optional().default("general"),
  demo: z.enum(["true", "false"]).optional().default("false")
});

const assistantBodySchema = z.object({
  question: z.string().trim().min(2).max(600),
  persona: z.enum(["family", "elderly", "commuter", "rwa"]).default("family"),
  hasHepaFilter: z.boolean().optional().default(false),
  plannedActivity: z.enum(["general", "outdoor_play", "commute", "exercise"]).optional().default("general"),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "model"]),
        text: z.string().max(1200)
      })
    )
    .max(10)
    .optional()
    .default([]),
  environmentalContext: z.record(z.any()).optional().default({})
});

export function createApp({ airQualityFetcher = getAirQualityData, locationSearcher = searchLocations, geminiSvc } = {}) {
  const app = express();
  const gemini = geminiSvc || createGeminiService();

  app.disable("x-powered-by");

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
          fontSrc: ["'self'", "https://fonts.gstatic.com"],
          imgSrc: ["'self'", "data:"],
          connectSrc: [
            "'self'",
            "https://air-quality-api.open-meteo.com",
            "https://api.open-meteo.com",
            "https://geocoding-api.open-meteo.com"
          ],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"]
        }
      }
    })
  );

  const corsOrigin = process.env.CORS_ORIGIN?.trim();
  if (corsOrigin) {
    app.use(cors({ origin: corsOrigin }));
  }

  app.use(express.json({ limit: "256kb" }));

  const dataLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many air quality requests. Please wait a moment and try again." }
  });

  const aiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many assistant requests. Please wait a moment and try again." }
  });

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
    const result = await locationSearcher(q);
    res.json(result);
  });

  app.get("/api/locations/presets", (_req, res) => {
    res.json({ results: PRESET_LOCATIONS });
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
    const checklist = buildChecklistForPersona(persona, hasHepaFilter);
    const companionPlaybook = buildCompanionPlaybook({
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
      checklist,
      companionPlaybook
    };
  }

  app.get("/api/air-quality", dataLimiter, async (req, res) => {
    const parsed = airQualityQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid air quality query parameters",
        details: parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)
      });
    }

    const { lat, lon, label, persona, hepa, activity, demo } = parsed.data;
    const hasHepaFilter = hepa === "true";

    try {
      const envData = await airQualityFetcher({
        latitude: lat,
        longitude: lon,
        locationLabel: label,
        demo: demo === "true"
      });

      const bundle = buildPersonalizedBundle({ envData, persona, hasHepaFilter, activity });
      return res.json({
        ...envData,
        ...bundle
      });
    } catch (err) {
      console.error("[air-quality] Upstream fetch failed:", err?.message || err);
      return res.status(502).json({
        error: "Unable to fetch environmental model data from Open-Meteo.",
        canRetry: true,
        canUseDemo: true,
        detail: process.env.NODE_ENV === "development" ? err.message : undefined
      });
    }
  });

  app.post("/api/air-quality/normalize", dataLimiter, (req, res) => {
    const normalizeSchema = z.object({
      lat: z.coerce.number().min(-90).max(90),
      lon: z.coerce.number().min(-180).max(180),
      label: z.string().trim().max(120).optional(),
      persona: z.enum(["family", "elderly", "commuter", "rwa"]).default("family"),
      hasHepaFilter: z.boolean().optional().default(false),
      activity: z.enum(["general", "outdoor_play", "commute", "exercise"]).optional().default("general"),
      aqData: z.object({ current: z.record(z.any()).optional(), hourly: z.record(z.any()).optional() }).passthrough(),
      wxData: z.record(z.any()).nullable().optional()
    });

    const parsed = normalizeSchema.safeParse(req.body);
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
    const bundle = buildPersonalizedBundle({ envData, persona, hasHepaFilter, activity });

    return res.json({
      ...envData,
      ...bundle
    });
  });

  app.post("/api/recommendations", dataLimiter, (req, res) => {
    const schema = z.object({
      persona: z.enum(["family", "elderly", "commuter", "rwa"]).default("family"),
      hasHepaFilter: z.boolean().optional().default(false),
      plannedActivity: z.enum(["general", "outdoor_play", "commute", "exercise"]).optional().default("general"),
      environmentalData: z.record(z.any()).optional().default({})
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: "Invalid recommendation request body" });
    }
    const { persona, hasHepaFilter, plannedActivity, environmentalData } = parsed.data;
    return res.json(
      buildPersonalizedBundle({
        envData: environmentalData,
        persona,
        hasHepaFilter,
        activity: plannedActivity
      })
    );
  });

  app.post("/api/aqi/calculate", dataLimiter, (req, res) => {
    const optNum = z.preprocess(
      (v) => (v === "" || v === null || v === undefined ? undefined : Number(v)),
      z.number().min(0).max(5000).optional()
    );
    const schema = z.object({
      pm2_5: optNum,
      pm10: optNum,
      no2: optNum,
      so2: optNum,
      co: optNum,
      o3: optNum,
      nh3: optNum,
      pb: optNum
    });
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      return res.status(400).json({
        error: "Invalid pollutant concentration inputs (must be non-negative numbers)."
      });
    }
    const result = calculateIndicativeIndianAqi(parsed.data, { mode: "manual" });
    return res.json(result);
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
      context: {
        ...environmentalContext,
        persona,
        hasHepaFilter,
        plannedActivity,
        actionPlan
      }
    });

    return res.json(result);
  });

  app.use(express.static(PUBLIC_DIR));

  app.use((err, _req, res, _next) => {
    res.status(500).json({ error: "Internal server error" });
  });

  return app;
}

const isDirectExecution = process.argv[1] && path.resolve(process.argv[1]) === __filename;
if (isDirectExecution) {
  const port = Number(process.env.PORT || 3000);
  const app = createApp();
  app.listen(port, "0.0.0.0", () => {
    console.log(`VayuMitra server listening on http://0.0.0.0:${port}`);
  });
}
