import {
  askVayuMitraAssistant,
  calculateManualCpcbAqi,
  fetchAirQuality,
  fetchHealthStatus,
  fetchUpdatedRecommendations,
  searchLocations
} from "./api.js";
import {
  appendAssistantChatBubble,
  appendUserChatBubble,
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
  const today = new Date().toISOString().slice(0, 10);
  return `vayumitra_checklist_${today}_${persona}`;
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
    const isMatch = section.id === `page-${nextPage}`;
    section.classList.toggle("page-active", isMatch);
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
      // ignore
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

  document.querySelectorAll(".hepa-input").forEach((el) => {
    el.checked = state.hasHepaFilter;
  });
  document.querySelectorAll(".activity-select").forEach((el) => {
    el.value = state.plannedActivity;
  });
}

function updateOverviewHighlights() {
  const titleEl = document.getElementById("overview-best-window-title");
  const noteEl = document.getElementById("overview-best-window-note");
  if (!state.envData) return;

  const lowest = state.envData.actionPlan?.lowestHour;
  const bestPeriod = state.envData.actionPlan?.blocks?.find(
    (b) => b.periodKey === state.envData.actionPlan?.bestWindowKey
  );

  if (titleEl) {
    titleEl.textContent = lowest
      ? `Lower Window: ${bestPeriod?.title || "Daytime"} (~${lowest.hour}, PM2.5 ~${lowest.pm2_5} µg/m³)`
      : bestPeriod?.title || "Review 24-Hour Action Plan";
  }
  if (noteEl) {
    noteEl.textContent =
      state.envData.actionPlan?.summaryNote ||
      "Compare Morning, Afternoon, Evening, and Night blocks before stepping out.";
  }
}

function startLiveClock() {
  const clockEl = document.getElementById("live-clock-text");
  const lastUpdatedEl = document.getElementById("last-updated-text");

  const tick = () => {
    const now = new Date();
    if (clockEl) {
      clockEl.textContent = now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
      });
    }
    if (lastUpdatedEl && state.envData?.metadata?.fetchedAt && !state.envData.metadata.isDemo) {
      const fetchedTime = new Date(state.envData.metadata.fetchedAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit"
      });
      const rel = formatRelativeAge(state.envData.metadata.fetchedAt);
      lastUpdatedEl.textContent = state.envData.metadata.isStale
        ? `Cached ${fetchedTime} (${rel})`
        : `Updated ${fetchedTime}${rel ? ` (${rel})` : ""}`;
    }
  };

  tick();
  setInterval(tick, 1000);
}

function renderAllFromState() {
  if (!state.envData) return;
  renderTopBannerAndHeader(state.envData);
  renderHeroAndMetrics(state.envData, state.activeScale);
  renderActionPlan(state.envData.actionPlan, state.envData.metadata);
  renderInterventions(state.envData.interventions, state.activeFilter);
  if (state.envData.companionPlaybook) {
    renderCompanionPlaybook(state.envData.companionPlaybook, submitChatQuestion);
  }
  updateOverviewHighlights();

  state.checklistChecked = loadChecklistProgress(state.persona);
  renderChecklist(state.envData.checklist, state.checklistChecked, (itemId, checked) => {
    if (checked) state.checklistChecked.add(itemId);
    else state.checklistChecked.delete(itemId);
    saveChecklistProgress(state.persona, state.checklistChecked);
    updateChecklistScoreDisplay(state.envData.checklist, state.checklistChecked);
  });

  const vulnNote = document.getElementById("persona-vulnerability-note");
  if (vulnNote) vulnNote.textContent = state.envData.persona?.vulnerabilityNote || "";

  const chatCtx = document.getElementById("chat-context-subtitle");
  if (chatCtx) {
    const modeTag = state.envData.metadata?.isDemo ? "Sample Profile" : "Live Context";
    const personaName = state.envData.persona?.shortLabel || state.persona;
    chatCtx.textContent = `${state.envData.location?.label || "Location"} • ${personaName} • ${modeTag}`;
  }
}

async function loadEnvironmentalData() {
  const errPanel = document.getElementById("data-error-panel");
  const errMsg = document.getElementById("data-error-message");
  if (errPanel) errPanel.classList.add("hidden");

  try {
    const data = await fetchAirQuality({
      lat: state.location.lat,
      lon: state.location.lon,
      label: state.location.label,
      persona: state.persona,
      hepa: state.hasHepaFilter,
      activity: state.plannedActivity,
      demo: state.demoMode
    });
    state.envData = data;
    renderAllFromState();
  } catch (err) {
    if (errPanel && errMsg) {
      errMsg.textContent = state.envData
        ? `${err.message} Your previous snapshot remains visible below.`
        : `${err.message} You can retry or preview a sample winter profile.`;
      errPanel.classList.remove("hidden");
    }
  }
}

async function refreshPersonaAndContextOnly() {
  if (!state.envData) {
    return loadEnvironmentalData();
  }
  try {
    const updated = await fetchUpdatedRecommendations({
      persona: state.persona,
      hasHepaFilter: state.hasHepaFilter,
      plannedActivity: state.plannedActivity,
      environmentalData: state.envData
    });
    state.envData = {
      ...state.envData,
      ...updated
    };
    renderAllFromState();
  } catch {
    await loadEnvironmentalData();
  }
}

function resetChatSession() {
  state.chatHistory = [];
  state.lastFailedQuestion = null;
  const container = document.getElementById("chat-messages-container");
  if (!container) return;
  container.replaceChildren();

  const welcomeWrap = document.createElement("div");
  welcomeWrap.className = "flex flex-col items-start gap-1";
  const box = document.createElement("div");
  box.className =
    "max-w-[98%] p-3.5 rounded-xl rounded-tl-xs bg-surface-container-low text-slate-800 leading-relaxed border-l-4 border-teal-600 space-y-1.5";
  const badge = document.createElement("div");
  badge.className = "text-[10px] font-mono text-teal-800 font-bold uppercase";
  badge.textContent = state.geminiConfigured
    ? `Ready • Gemini AI (${state.geminiModel})`
    : "Ready • Rule-Based Fallback Mode (Set GEMINI_API_KEY in .env)";
  const p = document.createElement("p");
  p.className = "text-xs text-slate-700";
  p.textContent =
    "Ask about outdoor timing, ventilation, N95 masks, indoor HEPA practices, or RWA steps. Answers strictly reference active environmental context and disclose caveats.";
  box.append(badge, p);
  welcomeWrap.appendChild(box);
  container.appendChild(welcomeWrap);
}

async function submitChatQuestion(questionText) {
  const trimmed = (questionText || "").trim();
  if (!trimmed) return;

  const container = document.getElementById("chat-messages-container");
  const statusBar = document.getElementById("chat-status-bar");
  const statusText = document.getElementById("chat-status-text");
  const retryBtn = document.getElementById("chat-retry-btn");
  const submitBtn = document.getElementById("chat-submit-btn");

  if (!container) return;

  appendUserChatBubble(container, trimmed);
  state.lastFailedQuestion = null;
  if (retryBtn) retryBtn.classList.add("hidden");
  if (statusBar && statusText) {
    statusBar.classList.remove("hidden");
    statusText.textContent = state.geminiConfigured
      ? "Generating grounded guidance via Gemini..."
      : "Generating rule-based guidance...";
  }
  if (submitBtn) submitBtn.disabled = true;

  try {
    const response = await askVayuMitraAssistant({
      question: trimmed,
      persona: state.persona,
      hasHepaFilter: state.hasHepaFilter,
      plannedActivity: state.plannedActivity,
      history: state.chatHistory,
      environmentalContext: state.envData || {}
    });

    appendAssistantChatBubble(container, response);
    state.chatHistory.push({ role: "user", text: trimmed });
    state.chatHistory.push({
      role: "model",
      text: response.structured?.directAnswer || ""
    });
    if (statusBar) statusBar.classList.add("hidden");
  } catch (err) {
    state.lastFailedQuestion = trimmed;
    if (statusBar && statusText && retryBtn) {
      statusBar.classList.remove("hidden");
      statusText.textContent = err.message || "Unable to reach assistant endpoint.";
      retryBtn.classList.remove("hidden");
    }
  } finally {
    if (submitBtn) submitBtn.disabled = false;
  }
}

// Accessible 4-7-8 Breathing Modal Controller
let breathTimer = null;
let lastFocusedBeforeModal = null;

function stopBreathTimer() {
  if (breathTimer !== null) {
    clearTimeout(breathTimer);
    breathTimer = null;
  }
}

function startBreathPacing() {
  stopBreathTimer();
  const label = document.getElementById("breath-phase-text");
  if (!label) return;

  const phases = [
    { text: "Inhale (4s)", delay: 4000 },
    { text: "Hold (7s)", delay: 7000 },
    { text: "Exhale (8s)", delay: 8000 }
  ];
  let idx = 0;

  const tick = () => {
    const modal = document.getElementById("breathe-modal");
    if (!modal || modal.classList.contains("hidden")) {
      stopBreathTimer();
      return;
    }
    label.textContent = phases[idx].text;
    const delay = phases[idx].delay;
    idx = (idx + 1) % phases.length;
    breathTimer = setTimeout(tick, delay);
  };
  tick();
}

function openBreatheModal() {
  const modal = document.getElementById("breathe-modal");
  const closeBtn = document.getElementById("close-breathe-x");
  if (!modal) return;
  lastFocusedBeforeModal = document.activeElement;
  modal.classList.remove("hidden");
  modal.classList.add("flex");
  startBreathPacing();
  if (closeBtn) closeBtn.focus();
}

function closeBreatheModal() {
  stopBreathTimer();
  const modal = document.getElementById("breathe-modal");
  if (!modal) return;
  modal.classList.add("hidden");
  modal.classList.remove("flex");
  if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === "function") {
    lastFocusedBeforeModal.focus();
  }
}

function setupLocationSearch() {
  const input = document.getElementById("location-search-input");
  const dropdown = document.getElementById("location-results");
  if (!input || !dropdown) return;

  let debounceTimer = null;

  const renderDropdown = (results) => {
    dropdown.replaceChildren();
    if (!results || results.length === 0) {
      const empty = document.createElement("div");
      empty.className = "p-2.5 text-slate-500";
      empty.textContent = "No matching locations found.";
      dropdown.appendChild(empty);
      dropdown.classList.remove("hidden");
      return;
    }

    for (const loc of results) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.role = "option";
      btn.className = "w-full text-left px-3 py-2 hover:bg-teal-50 flex items-center justify-between gap-2 focus:bg-teal-50";
      const displayName = [loc.name, loc.admin1, loc.country].filter(Boolean).join(", ");
      const nameSpan = document.createElement("span");
      nameSpan.className = "font-medium text-slate-800 truncate";
      nameSpan.textContent = displayName;

      const coordsSpan = document.createElement("span");
      coordsSpan.className = "text-[10px] font-mono text-slate-500 shrink-0";
      coordsSpan.textContent = `${Number(loc.latitude).toFixed(2)}°, ${Number(loc.longitude).toFixed(2)}°`;

      btn.append(nameSpan, coordsSpan);
      btn.addEventListener("click", () => {
        state.location = {
          label: loc.admin1 ? `${loc.name}, ${loc.admin1}` : loc.name,
          lat: loc.latitude,
          lon: loc.longitude
        };
        state.demoMode = false;
        input.value = "";
        dropdown.classList.add("hidden");
        loadEnvironmentalData();
      });
      dropdown.appendChild(btn);
    }
    dropdown.classList.remove("hidden");
  };

  input.addEventListener("focus", async () => {
    if (!input.value.trim()) {
      try {
        const res = await searchLocations("");
        renderDropdown(res.results);
      } catch {
        // ignore
      }
    }
  });

  input.addEventListener("input", () => {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(async () => {
      try {
        const res = await searchLocations(input.value);
        renderDropdown(res.results);
      } catch {
        dropdown.classList.add("hidden");
      }
    }, 250);
  });

  document.addEventListener("click", (e) => {
    if (!dropdown.contains(e.target) && e.target !== input) {
      dropdown.classList.add("hidden");
    }
  });
}

function setupVoiceInput() {
  const voiceBtn = document.getElementById("voice-input-btn");
  const input = document.getElementById("chat-input-field");
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!voiceBtn || !input || !SpeechRec) return;

  voiceBtn.classList.remove("hidden");
  let activeRecognition = null;

  voiceBtn.addEventListener("click", () => {
    if (activeRecognition) {
      activeRecognition.stop();
      return;
    }
    const recognition = new SpeechRec();
    recognition.lang = "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    activeRecognition = recognition;
    voiceBtn.classList.add("text-error");
    input.placeholder = "Listening via browser speech recognition...";

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript) input.value = transcript;
    };
    recognition.onerror = () => {
      input.placeholder = "Speech recognition unavailable; type your question...";
    };
    recognition.onend = () => {
      activeRecognition = null;
      voiceBtn.classList.remove("text-error");
      input.placeholder = "Ask about forecast, masks, ventilation, PM2.5, or RWA steps...";
    };
    recognition.start();
  });
}

function setupManualAqiCalculator() {
  const form = document.getElementById("manual-aqi-form");
  const resultBox = document.getElementById("manual-aqi-result");
  const resetBtn = document.getElementById("manual-aqi-reset");
  if (!form || !resultBox) return;

  resetBtn?.addEventListener("click", () => {
    resultBox.classList.add("hidden");
    resultBox.replaceChildren();
  });

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const fd = new FormData(form);
    const payload = {};
    for (const [k, v] of fd.entries()) {
      const s = String(v).trim();
      if (s !== "") payload[k] = Number(s);
    }

    try {
      const res = await calculateManualCpcbAqi(payload);
      resultBox.replaceChildren();

      const head = document.createElement("div");
      head.className = "font-display font-bold text-slate-900";
      head.textContent =
        res.value !== null
          ? `Overall AQI: ${res.value} (${res.category}) — Dominant: ${res.subIndexDetails?.[res.dominantPollutant]?.label || res.dominantPollutant}`
          : `Overall AQI: Insufficient Data (${res.availablePollutants?.length || 0}/8 pollutants; need ≥3 including PM2.5 or PM10)`;
      resultBox.appendChild(head);

      const note = document.createElement("p");
      note.className = "text-[11px] text-slate-600";
      note.textContent = res.methodologyNote || "";
      resultBox.appendChild(note);

      const subRow = document.createElement("div");
      subRow.className = "flex flex-wrap gap-1.5 pt-1";
      for (const detail of Object.values(res.subIndexDetails || {})) {
        if (detail.subIndex === null) continue;
        const chip = document.createElement("span");
        chip.className = "px-2 py-0.5 rounded bg-teal-50 border border-teal-200 font-mono text-[11px] text-teal-900";
        chip.textContent = `${detail.label}: SI ${detail.subIndex} (${detail.category})`;
        subRow.appendChild(chip);
      }
      if (subRow.childNodes.length > 0) resultBox.appendChild(subRow);
      resultBox.classList.remove("hidden");
    } catch (err) {
      resultBox.textContent = err.message || "Unable to compute manual AQI.";
      resultBox.classList.remove("hidden");
    }
  });
}

function bindEvents() {
  document.getElementById("dismiss-banner-btn")?.addEventListener("click", () => {
    document.getElementById("smog-advisory-banner")?.classList.add("hidden");
  });

  // Mobile Drawer
  const mobileMenuBtn = document.getElementById("mobile-menu-btn");
  const mobileDrawer = document.getElementById("mobile-nav-drawer");
  mobileMenuBtn?.addEventListener("click", () => {
    const isHidden = mobileDrawer?.classList.contains("hidden");
    mobileDrawer?.classList.toggle("hidden", !isHidden);
    mobileMenuBtn.setAttribute("aria-expanded", String(isHidden));
  });

  // Page switching (Desktop nav, Mobile nav, Brand link, Jump buttons)
  document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      if (tab.dataset.page) switchPage(tab.dataset.page);
    });
  });
  document.querySelectorAll(".mobile-nav-link").forEach((link) => {
    link.addEventListener("click", () => {
      if (link.dataset.page) switchPage(link.dataset.page);
      mobileDrawer?.classList.add("hidden");
      mobileMenuBtn?.setAttribute("aria-expanded", "false");
    });
  });
  document.querySelectorAll("[data-page-link]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      switchPage(el.dataset.pageLink);
    });
  });
  document.querySelectorAll(".jump-page-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.jumpPage) switchPage(btn.dataset.jumpPage);
    });
  });

  // Scale switcher
  document.querySelectorAll(".scale-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chosen = btn.dataset.scale;
      if (!chosen) return;
      state.activeScale = chosen;
      document.querySelectorAll(".scale-btn").forEach((b) => {
        const active = b.dataset.scale === chosen;
        b.setAttribute("aria-pressed", String(active));
        b.classList.toggle("bg-surface-container-lowest", active);
        b.classList.toggle("font-bold", active);
        b.classList.toggle("text-primary", active);
        b.classList.toggle("shadow-2xs", active);
        b.classList.toggle("text-on-surface-variant", !active);
      });
      if (state.envData) {
        renderHeroAndMetrics(state.envData, state.activeScale);
      }
    });
  });

  // Contrast Toggle
  const contrastBtn = document.getElementById("contrast-toggle-btn");
  contrastBtn?.addEventListener("click", () => {
    const enabled = document.documentElement.classList.toggle("high-contrast");
    contrastBtn.setAttribute("aria-pressed", String(enabled));
    contrastBtn.classList.toggle("bg-slate-200", enabled);
  });

  // Status Popover
  const statusBtn = document.getElementById("status-popover-btn");
  const statusPopover = document.getElementById("status-popover");
  statusBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const isHidden = statusPopover?.classList.contains("hidden");
    statusPopover?.classList.toggle("hidden", !isHidden);
    statusBtn.setAttribute("aria-expanded", String(isHidden));
  });
  document.getElementById("close-status-popover")?.addEventListener("click", () => {
    statusPopover?.classList.add("hidden");
    statusBtn?.setAttribute("aria-expanded", "false");
  });
  document.addEventListener("click", (e) => {
    if (statusPopover && !statusPopover.contains(e.target) && e.target !== statusBtn) {
      statusPopover.classList.add("hidden");
      statusBtn?.setAttribute("aria-expanded", "false");
    }
  });

  // Geolocation
  document.getElementById("geolocate-btn")?.addEventListener("click", () => {
    if (!navigator.geolocation) {
      const errPanel = document.getElementById("data-error-panel");
      const errMsg = document.getElementById("data-error-message");
      if (errPanel && errMsg) {
        errMsg.textContent = "Browser geolocation is not supported on this device. Please search for your city manually.";
        errPanel.classList.remove("hidden");
      }
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        state.location = {
          label: `Your Area (${pos.coords.latitude.toFixed(2)}°, ${pos.coords.longitude.toFixed(2)}°)`,
          lat: Number(pos.coords.latitude.toFixed(4)),
          lon: Number(pos.coords.longitude.toFixed(4))
        };
        state.demoMode = false;
        loadEnvironmentalData();
      },
      () => {
        const errPanel = document.getElementById("data-error-panel");
        const errMsg = document.getElementById("data-error-message");
        if (errPanel && errMsg) {
          errMsg.textContent = "Location permission was denied or unavailable. Use the city search box to select your location.";
          errPanel.classList.remove("hidden");
        }
      },
      { timeout: 8000 }
    );
  });

  // Refresh, Error Retry, Offline Sample Preview
  document.getElementById("refresh-data-btn")?.addEventListener("click", () => {
    state.demoMode = false;
    loadEnvironmentalData();
  });
  document.getElementById("retry-fetch-btn")?.addEventListener("click", () => {
    state.demoMode = false;
    loadEnvironmentalData();
  });
  document.getElementById("enable-demo-btn")?.addEventListener("click", () => {
    state.demoMode = true;
    loadEnvironmentalData();
  });

  // Synced Persona Selector (both Overview strip & Interventions visual cards)
  document.querySelectorAll(".persona-tab, .persona-visual-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chosen = btn.dataset.persona;
      if (!chosen || chosen === state.persona) return;
      state.persona = chosen;
      syncPersonaUI();
      refreshPersonaAndContextOnly();
    });
  });

  // Synced HEPA & Planned Activity Context Toggles
  document.querySelectorAll(".hepa-input").forEach((checkbox) => {
    checkbox.addEventListener("change", (e) => {
      state.hasHepaFilter = Boolean(e.target.checked);
      syncPersonaUI();
      refreshPersonaAndContextOnly();
    });
  });
  document.querySelectorAll(".activity-select").forEach((sel) => {
    sel.addEventListener("change", (e) => {
      state.plannedActivity = e.target.value || "general";
      syncPersonaUI();
      refreshPersonaAndContextOnly();
    });
  });

  // Intervention Filter Tabs
  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const category = btn.dataset.filter || "all";
      state.activeFilter = category;
      document.querySelectorAll(".filter-btn").forEach((b) => {
        const active = b.dataset.filter === category;
        b.setAttribute("aria-selected", String(active));
        b.classList.toggle("bg-surface-container-lowest", active);
        b.classList.toggle("text-primary", active);
        b.classList.toggle("font-semibold", active);
        b.classList.toggle("shadow-2xs", active);
        b.classList.toggle("text-slate-600", !active);
      });
      renderInterventions(state.envData?.interventions || [], state.activeFilter);
    });
  });

  // Reset Checklist
  document.getElementById("reset-checklist-btn")?.addEventListener("click", () => {
    state.checklistChecked = new Set();
    saveChecklistProgress(state.persona, state.checklistChecked);
    if (state.envData?.checklist) {
      renderChecklist(state.envData.checklist, state.checklistChecked, (itemId, checked) => {
        if (checked) state.checklistChecked.add(itemId);
        else state.checklistChecked.delete(itemId);
        saveChecklistProgress(state.persona, state.checklistChecked);
        updateChecklistScoreDisplay(state.envData.checklist, state.checklistChecked);
      });
    }
  });

  // Chat Form, Quick Chips, Reset, Retry
  const chatForm = document.getElementById("chat-form");
  const chatInput = document.getElementById("chat-input-field");
  chatForm?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!chatInput) return;
    const text = chatInput.value;
    chatInput.value = "";
    submitChatQuestion(text);
  });

  document.querySelectorAll(".quick-prompt-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const prompt = btn.dataset.prompt || btn.textContent;
      if (prompt) submitChatQuestion(prompt);
    });
  });

  document.getElementById("reset-chat-btn")?.addEventListener("click", resetChatSession);
  document.getElementById("chat-retry-btn")?.addEventListener("click", () => {
    if (state.lastFailedQuestion) submitChatQuestion(state.lastFailedQuestion);
  });

  // Breathing Modal Controls + Escape Key + Backdrop Close
  document.getElementById("open-breathe-btn")?.addEventListener("click", openBreatheModal);
  document.getElementById("close-breathe-x")?.addEventListener("click", closeBreatheModal);
  document.getElementById("close-breathe-done")?.addEventListener("click", closeBreatheModal);

  const breatheModal = document.getElementById("breathe-modal");
  breatheModal?.addEventListener("click", (e) => {
    if (e.target === breatheModal) closeBreatheModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && breatheModal && !breatheModal.classList.contains("hidden")) {
      const focusables = breatheModal.querySelectorAll("button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])");
      if (focusables.length > 0) {
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    if (e.key === "Escape") {
      if (breatheModal && !breatheModal.classList.contains("hidden")) {
        closeBreatheModal();
      }
      if (statusPopover && !statusPopover.classList.contains("hidden")) {
        statusPopover.classList.add("hidden");
        statusBtn?.setAttribute("aria-expanded", "false");
      }
    }
  });

  setupLocationSearch();
  setupVoiceInput();
  setupManualAqiCalculator();
}

async function init() {
  bindEvents();
  startLiveClock();

  const initialHash = window.location.hash.replace("#", "");
  if (VALID_PAGES.has(initialHash)) {
    switchPage(initialHash, false);
  }

  try {
    const health = await fetchHealthStatus();
    state.geminiConfigured = Boolean(health.geminiConfigured);
    state.geminiModel = health.geminiModel || "";
    const footer = document.getElementById("chat-engine-footer");
    if (footer) {
      footer.textContent = state.geminiConfigured
        ? `Backend AI: Gemini (${state.geminiModel}) • Structured Grounded Mode`
        : "Backend AI: Rule-Based Fallback (Set GEMINI_API_KEY in .env)";
    }
  } catch {
    const footer = document.getElementById("chat-engine-footer");
    if (footer) footer.textContent = "Backend AI status unavailable";
  }

  resetChatSession();
  await loadEnvironmentalData();
}

init();
