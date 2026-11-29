/**
 * VayuMitra Express Application Entrypoint & Security Middleware
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import express from "express";
import helmet from "helmet";
import cors from "cors";
import rateLimit from "express-rate-limit";
import { getAirQualityData, searchLocations } from "./services/airQualityService.js";
import { createGeminiService } from "./services/geminiService.js";
import { registerApiRoutes } from "./routes/apiRoutes.js";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");
const PUBLIC_DIR = path.join(ROOT_DIR, "public");

function buildCspMiddleware() {
  return helmet({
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
  });
}

function createRateLimiters() {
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
  return { dataLimiter, aiLimiter };
}

/**
 * Configures and returns the VayuMitra Express application instance.
 */
export function createApp({ airQualityFetcher = getAirQualityData, locationSearcher = searchLocations, geminiSvc } = {}) {
  const app = express();
  const gemini = geminiSvc || createGeminiService();

  app.disable("x-powered-by");
  app.use(buildCspMiddleware());

  const corsOrigin = process.env.CORS_ORIGIN?.trim();
  if (corsOrigin) {
    app.use(cors({ origin: corsOrigin }));
  }

  app.use(express.json({ limit: "256kb" }));

  const { dataLimiter, aiLimiter } = createRateLimiters();
  registerApiRoutes(app, { airQualityFetcher, locationSearcher, gemini, dataLimiter, aiLimiter });

  app.use(express.static(PUBLIC_DIR));
  app.use((_err, _req, res, _next) => {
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
