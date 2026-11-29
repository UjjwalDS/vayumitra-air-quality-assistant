/**
 * VayuMitra Frontend Application Entrypoint & State Orchestrator
 */

import { fetchAirQuality, fetchHealthStatus, fetchUpdatedRecommendations } from "./api.js";
import { resetChatSession, submitChatQuestion } from "./chatController.js";
import { setText } from "./domUtils.js";
import { registerAppEventHandlers } from "./events.js";
import {
  setupBreatheModal,
  setupLocationSearch,
  setupManualAqiCalculator,
  setupVoiceInput
} from "./modals.js";
import {
  formatRelativeAge,
  renderActionPlan,
  renderChecklist,
  renderCompanionPlaybook,
  renderHeroAndMetrics,
  renderInterventions,
  renderTopBannerAndHeader,
  updateChecklistScoreDisplay
} from "./render.js";

const DEFAULT_LOCATION = {
  label: "East Delhi (Anand Vihar Area)",
  lat: 28.6469,
  lon: 77.3164
};

const VALID_PAGES = new Set(["overview", "forecast", "interventions", "methodology"]);

const state = {
  location: { ...DEFAULT_LOCATION },
  persona: "family",
  hasHepaFilter: false,
  plannedActivity: "general",
  activeScale: "indian_indicative",
  activeFilter: "all",
  activePage: "overview",
  demoMode: new URLSearchParams(window.location.search).get("demo") === "true",
  envData: null,
  chatHistory: [],
  lastFailedQuestion: null,
  checklistChecked: new Set(),
  geminiConfigured: false,
  geminiModel: ""
};

function getChecklistStorageKey(persona) {
  return `vayumitra_checklist_${new Date().toISOString().slice(0, 10)}_${persona}`;
}

function loadChecklistProgress(persona) {
  try {
    const raw = localStorage.getItem(getChecklistStorageKey(persona));
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr) : new Set();
  } catch {
    return new Set();
  }
}

function saveChecklistProgress(persona, checkedSet) {
  try {
    localStorage.setItem(getChecklistStorageKey(persona), JSON.stringify([...checkedSet]));
  } catch {
    // Ignore storage quota errors
  }
}

function switchPage(pageKey, updateHash = true) {
  const nextPage = VALID_PAGES.has(pageKey) ? pageKey : "overview";
  state.activePage = nextPage;

  document.querySelectorAll(".page-view").forEach((section) => {
    section.classList.toggle("page-active", section.id === `page-${nextPage}`);
  });
  document.querySelectorAll(".nav-tab").forEach((tab) => {
    const active = tab.dataset.page === nextPage;
    tab.setAttribute("aria-selected", String(active));
    tab.classList.toggle("bg-primary", active);
    tab.classList.toggle("text-white", active);
    tab.classList.toggle("shadow-2xs", active);
    tab.classList.toggle("text-on-surface-variant", !active);
  });
  document.querySelectorAll(".mobile-nav-link").forEach((link) => {
    const active = link.dataset.page === nextPage;
    link.classList.toggle("bg-teal-50", active);
    link.classList.toggle("text-primary", active);
    link.classList.toggle("text-slate-700", !active);
  });

  if (updateHash) {
    try {
      history.replaceState(null, "", `#${nextPage}`);
    } catch {
      // Ignore restricted history state in embedded contexts
    }
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function syncPersonaUI() {
  document.querySelectorAll(".persona-tab").forEach((b) => {
    const active = b.dataset.persona === state.persona;
    b.setAttribute("aria-checked", String(active));
    b.classList.toggle("bg-primary", active);
    b.classList.toggle("border-primary", active);
    b.classList.toggle("text-white", active);
    b.classList.toggle("bg-surface-container-low", !active);
    b.classList.toggle("border-outline-variant", !active);
    b.classList.toggle("text-slate-800", !active);
  });

  document.querySelectorAll(".persona-visual-card").forEach((c) => {
    const active = c.dataset.persona === state.persona;
    c.setAttribute("aria-checked", String(active));
    c.classList.toggle("border-2", active);
    c.classList.toggle("border-primary", active);
    c.classList.toggle("bg-teal-50/40", active);
    c.classList.toggle("border", !active);
    c.classList.toggle("border-outline-variant", !active);
    c.classList.toggle("bg-surface-container-lowest", !active);
  });

  document.querySelectorAll(".hepa-input").forEach((elNode) => {
    elNode.checked = state.hasHepaFilter;
  });
  document.querySelectorAll(".activity-select").forEach((elNode) => {
    elNode.value = state.plannedActivity;
  });
}

function updateOverviewHighlights() {
  if (!state.envData) return;
  const actionPlan = state.envData.actionPlan || {};
  const lowest = actionPlan.lowestHour;
  const bestPeriod = (actionPlan.blocks || []).find((b) => b.periodKey === actionPlan.bestWindowKey);
  const titleText = lowest
    ? `Lower Window: ${bestPeriod ? bestPeriod.title : "Daytime"} (~${lowest.hour}, PM2.5 ~${lowest.pm2_5} µg/m³)`
    : bestPeriod ? bestPeriod.title : "Review 24-Hour Action Plan";
  setText("overview-best-window-title", titleText);
  setText(
    "overview-best-window-note",
    actionPlan.summaryNote || "Compare Morning, Afternoon, Evening, and Night blocks before stepping out."
  );
}

function startLiveClock() {
  const tick = () => {
    const now = new Date();
    setText("live-clock-text", now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" }));
    const meta = (state.envData || {}).metadata;
    if (meta && meta.fetchedAt && !meta.isDemo) {
      const fetchedTime = new Date(meta.fetchedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      const rel = formatRelativeAge(meta.fetchedAt);
      setText("last-updated-text", meta.isStale ? `Cached ${fetchedTime} (${rel})` : `Updated ${fetchedTime}${rel ? ` (${rel})` : ""}`);
    }
  };
  tick();
  setInterval(tick, 1000);
}

function renderChecklistWithPersistence() {
  if (!state.envData?.checklist) return;
  state.checklistChecked = loadChecklistProgress(state.persona);
  renderChecklist(state.envData.checklist, state.checklistChecked, (itemId, checked) => {
    if (checked) state.checklistChecked.add(itemId);
    else state.checklistChecked.delete(itemId);
    saveChecklistProgress(state.persona, state.checklistChecked);
    updateChecklistScoreDisplay(state.envData.checklist, state.checklistChecked);
  });
}

function renderAllFromState() {
  if (!state.envData) return;
  const askQuestion = (q) => submitChatQuestion(state, q);
  renderTopBannerAndHeader(state.envData);
  renderHeroAndMetrics(state.envData, state.activeScale);
  renderActionPlan(state.envData.actionPlan, state.envData.metadata);
  renderInterventions(state.envData.interventions, state.activeFilter);
  if (state.envData.companionPlaybook) {
    renderCompanionPlaybook(state.envData.companionPlaybook, askQuestion);
  }
  updateOverviewHighlights();
  renderChecklistWithPersistence();

  const personaObj = state.envData.persona || {};
  const meta = state.envData.metadata || {};
  const loc = state.envData.location || {};
  setText("persona-vulnerability-note", personaObj.vulnerabilityNote || "");
  setText("chat-context-subtitle", `${loc.label || "Location"} • ${personaObj.shortLabel || state.persona} • ${meta.isDemo ? "Sample Profile" : "Live Context"}`);
}

async function loadEnvironmentalData() {
  const errPanel = document.getElementById("data-error-panel");
  errPanel?.classList.add("hidden");

  try {
    state.envData = await fetchAirQuality({
      lat: state.location.lat,
      lon: state.location.lon,
      label: state.location.label,
      persona: state.persona,
      hepa: state.hasHepaFilter,
      activity: state.plannedActivity,
      demo: state.demoMode
    });
    renderAllFromState();
  } catch (err) {
    const errMsg = document.getElementById("data-error-message");
    if (errPanel && errMsg) {
      errMsg.textContent = state.envData
        ? `${err.message} Your previous snapshot remains visible below.`
        : `${err.message} You can retry or preview a sample winter profile.`;
      errPanel.classList.remove("hidden");
    }
  }
}

async function refreshPersonaAndContextOnly() {
  if (!state.envData) return loadEnvironmentalData();
  try {
    const updated = await fetchUpdatedRecommendations({
      persona: state.persona,
      hasHepaFilter: state.hasHepaFilter,
      plannedActivity: state.plannedActivity,
      environmentalData: state.envData
    });
    state.envData = { ...state.envData, ...updated };
    renderAllFromState();
  } catch {
    await loadEnvironmentalData();
  }
}

function bindChatAndChecklistControls() {
  document.getElementById("reset-checklist-btn")?.addEventListener("click", () => {
    state.checklistChecked = new Set();
    saveChecklistProgress(state.persona, state.checklistChecked);
    renderChecklistWithPersistence();
  });

  const chatForm = document.getElementById("chat-form");
  const chatInput = document.getElementById("chat-input-field");
  chatForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!chatInput) return;
    const text = chatInput.value;
    chatInput.value = "";
    submitChatQuestion(state, text);
  });

  document.querySelectorAll(".quick-prompt-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prompt = btn.dataset.prompt || btn.textContent;
      if (prompt) submitChatQuestion(state, prompt);
    });
  });

  document.getElementById("reset-chat-btn")?.addEventListener("click", () => resetChatSession(state));
  document.getElementById("chat-retry-btn")?.addEventListener("click", () => {
    if (state.lastFailedQuestion) submitChatQuestion(state, state.lastFailedQuestion);
  });
}

async function init() {
  const { closePopover } = registerAppEventHandlers({
    state,
    switchPage,
    syncPersonaUI,
    refreshPersona: refreshPersonaAndContextOnly,
    loadEnvironmentalData,
    renderHero: () => renderHeroAndMetrics(state.envData, state.activeScale),
    renderInterventions: () => renderInterventions((state.envData || {}).interventions || [], state.activeFilter)
  });

  bindChatAndChecklistControls();
  setupBreatheModal({ onEscapeExtra: closePopover });
  setupLocationSearch({
    onSelectLocation: (selectedLocation) => {
      state.location = selectedLocation;
      state.demoMode = false;
      loadEnvironmentalData();
    }
  });
  setupVoiceInput();
  setupManualAqiCalculator();
  startLiveClock();

  const initialHash = window.location.hash.replace("#", "");
  if (VALID_PAGES.has(initialHash)) switchPage(initialHash, false);

  try {
    const health = await fetchHealthStatus();
    state.geminiConfigured = Boolean(health.geminiConfigured);
    state.geminiModel = health.geminiModel || "";
    const msg = state.geminiConfigured
      ? `Backend AI: Gemini (${state.geminiModel}) • Structured Grounded Mode`
      : "Backend AI: Rule-Based Fallback (Set GEMINI_API_KEY in .env)";
    setText("chat-engine-footer", msg);
  } catch {
    setText("chat-engine-footer", "Backend AI status unavailable");
  }

  resetChatSession(state);
  await loadEnvironmentalData();
}

init();
