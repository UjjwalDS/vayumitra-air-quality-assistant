/**
 * Google Gemini Structured Assistant Service with Automatic Model Failover
 */

import { GoogleGenAI, Type } from "@google/genai";
import { buildDeterministicFallback } from "./fallbackAdvisor.js";

const RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    directAnswer: {
      type: Type.STRING,
      description: "Concise, clear direct answer to the user's question."
    },
    recommendation: {
      type: Type.STRING,
      description: "Practical next step tailored to the household persona and current conditions."
    },
    reasoning: {
      type: Type.STRING,
      description: "Scientific or practical explanation distinguishing general knowledge from local forecast data."
    },
    relevantDataUsed: {
      type: Type.STRING,
      description: "Exact environmental metrics, timestamps, and source used (or explicit note if unavailable)."
    },
    limitations: {
      type: Type.STRING,
      description: "Key caveats such as model grid resolution (~40km), hourly vs 24h averaging, or missing pollutants."
    },
    sources: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Data and guidance references used (never invent CPCB station telemetry)."
    },
    cautionLevel: {
      type: Type.STRING,
      enum: ["low", "moderate", "high", "unavailable"],
      description: "Overall caution level based on supplied data."
    },
    medicalDisclaimer: {
      type: Type.STRING,
      description: "Brief reminder to follow medical advice for asthma or respiratory conditions."
    }
  },
  required: [
    "directAnswer",
    "recommendation",
    "reasoning",
    "relevantDataUsed",
    "limitations",
    "sources",
    "cautionLevel",
    "medicalDisclaimer"
  ]
};

function buildSystemInstruction() {
  return `You are VayuMitra — AI ClearAir Companion, an urban air-quality and household exposure-awareness assistant for Indian cities.

STRICT SCIENTIFIC & SAFETY RULES:
1. Use ONLY the supplied environmental context JSON for current/forecast local measurements. NEVER invent sensor readings, AQI numbers, PBL heights, or exact future pollutant levels not present in the context.
2. NEVER claim to have live CPCB station telemetry or CPCB validation. Explicitly recognize that Open-Meteo supplies CAMS atmospheric model forecasts over a regional grid cell (~40 km) and that Indicative Indian AQI is model-derived from available hourly concentrations (missing NH3 and Pb).
3. Clearly distinguish general environmental science knowledge (e.g., what PM2.5 means, how N95 vs cloth masks work) from current local model data.
4. If current data is marked stale, demo mode, or unavailable, state that explicitly in your answer and limitations.
5. Never promise that any outdoor window is completely safe. Use relative terms ("comparatively lower-concentration window").
6. Never diagnose medical conditions or claim that recommendations prevent, cure, or treat diseases. Always advise users with asthma, cardiac, or respiratory conditions to follow their clinician's guidance.
7. Keep responses clear, practical, and concise.`;
}

function buildCompactContext(context = {}) {
  const ind = context.scales?.indian_indicative;
  return {
    location: context.location,
    metadata: context.metadata,
    pollutants: context.pollutants,
    scales: {
      indian_indicative: ind && {
        value: ind.value,
        category: ind.category,
        status: ind.status,
        dominantPollutant: ind.dominantPollutant,
        subIndices: ind.subIndices
      },
      european_aqi: context.scales?.european_aqi,
      us_aqi: context.scales?.us_aqi
    },
    weather: context.weather,
    persona: context.persona,
    hasHepaFilter: context.hasHepaFilter,
    plannedActivity: context.plannedActivity,
    actionPlanSummary: context.actionPlan?.summaryNote,
    lowestHour: context.actionPlan?.lowestHour,
    nextHoursPreview: (context.hourlyForecast || []).slice(0, 12).map((h) => ({
      hour: h.hourLabel,
      pm2_5: h.pm2_5,
      indianIndicativeAqi: h.indianIndicativeAqi,
      windSpeed: h.windSpeed
    }))
  };
}

function buildConversationContents(history, question, context) {
  const contents = [];
  for (const turn of history.slice(-6)) {
    if (turn?.role === "user" || turn?.role === "model") {
      contents.push({
        role: turn.role,
        parts: [{ text: String(turn.text || "").slice(0, 800) }]
      });
    }
  }
  const compactContext = buildCompactContext(context);
  const promptText = `ENVIRONMENTAL CONTEXT (JSON):\n${JSON.stringify(compactContext)}\n\nUSER QUESTION:\n${question}`;
  contents.push({ role: "user", parts: [{ text: promptText }] });
  return contents;
}

function isTransientError(err) {
  const msg = String(err?.message || "");
  return (
    err?.status === 503 ||
    err?.status === 504 ||
    err?.status === 429 ||
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("timed out")
  );
}

function callWithTimeout(promise, callTimeoutMs) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error("Gemini request timed out");
      err.status = 504;
      reject(err);
    }, callTimeoutMs);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

async function generateWithFailover({ ai, candidateModels, contents, callTimeoutMs }) {
  let lastErr;
  for (let i = 0; i < candidateModels.length; i++) {
    const modelName = candidateModels[i];
    const maxAttempts = i === 0 ? 2 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        const response = await callWithTimeout(
          ai.models.generateContent({
            model: modelName,
            contents,
            config: {
              systemInstruction: buildSystemInstruction(),
              responseMimeType: "application/json",
              responseSchema: RESPONSE_SCHEMA,
              temperature: 0.2
            }
          }),
          callTimeoutMs
        );
        return { response, usedModel: modelName };
      } catch (err) {
        lastErr = err;
        const canRetrySame = attempt === 0 && maxAttempts > 1 && isTransientError(err);
        if (canRetrySame) {
          await new Promise((r) => setTimeout(r, 450));
          continue;
        }
        if (isTransientError(err) || err?.status === 404) {
          break;
        }
        throw err;
      }
    }
  }
  throw lastErr || new Error("No Gemini candidate models succeeded");
}

/**
 * Creates a configured Gemini assistant service with failover and deterministic fallback.
 */
export function createGeminiService({ apiKey, model, fallbackModels, clientFactory, callTimeoutMs = 8000 } = {}) {
  const configuredKey = (apiKey ?? process.env.GEMINI_API_KEY ?? "").trim();
  const configuredModel = (model ?? process.env.GEMINI_MODEL ?? "gemini-4-hydrogen").trim() || "gemini-4-hydrogen";
  const envFallbacks = (process.env.GEMINI_FALLBACK_MODELS ?? "gemini-3.5-flash,gemini-3.5-flash-lite")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);
  const candidateModels = Array.from(new Set([configuredModel, ...(fallbackModels ?? envFallbacks)]));

  const isConfigured = () =>
    Boolean(configuredKey && configuredKey !== "your_gemini_api_key_here" && configuredKey.length >= 10);

  async function askAssistant({ question, history = [], context = {} }) {
    if (!isConfigured()) {
      return buildDeterministicFallback({
        question,
        context,
        reason: "GEMINI_API_KEY is not configured on the backend."
      });
    }

    try {
      const ai = clientFactory ? clientFactory(configuredKey) : new GoogleGenAI({ apiKey: configuredKey });
      const contents = buildConversationContents(history, question, context);
      const { response, usedModel } = await generateWithFailover({
        ai,
        candidateModels,
        contents,
        callTimeoutMs
      });

      const rawText = response?.text;
      if (!rawText) {
        throw new Error("Empty response returned by Gemini API");
      }

      return {
        mode: "gemini",
        isFallback: false,
        fallbackReason: null,
        model: usedModel,
        structured: JSON.parse(rawText)
      };
    } catch (err) {
      return buildDeterministicFallback({
        question,
        context,
        reason: `Gemini API call failed (${err?.message || "unknown error"}). Showing transparent rule-based fallback.`
      });
    }
  }

  return {
    isConfigured,
    getModelName: () => configuredModel,
    askAssistant
  };
}
