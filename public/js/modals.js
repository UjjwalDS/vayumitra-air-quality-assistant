/**
 * Interactive widget controllers: 4-7-8 breathing modal with focus trap,
 * location autocomplete search, Web Speech voice input, and manual CPCB AQI calculator.
 */

import { calculateManualCpcbAqi, searchLocations } from "./api.js";
import { el } from "./domUtils.js";

const BREATH_PHASES = [
  { text: "Inhale (4s)", delay: 4000 },
  { text: "Hold (7s)", delay: 7000 },
  { text: "Exhale (8s)", delay: 8000 }
];

function createBreathTimerController() {
  let breathTimer = null;

  const stop = () => {
    if (breathTimer !== null) {
      clearTimeout(breathTimer);
      breathTimer = null;
    }
  };

  const start = () => {
    stop();
    const label = document.getElementById("breath-phase-text");
    if (!label) return;
    let idx = 0;

    const tick = () => {
      const modal = document.getElementById("breathe-modal");
      if (!modal || modal.classList.contains("hidden")) {
        stop();
        return;
      }
      label.textContent = BREATH_PHASES[idx].text;
      const delay = BREATH_PHASES[idx].delay;
      idx = (idx + 1) % BREATH_PHASES.length;
      breathTimer = setTimeout(tick, delay);
    };
    tick();
  };

  return { start, stop };
}

function handleModalFocusTrap(e, breatheModal) {
  const focusables = breatheModal.querySelectorAll(
    "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"
  );
  if (focusables.length === 0) return;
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

/**
 * Initializes the accessible 4-7-8 breathing modal, Tab focus trap, and Escape dismissal.
 */
export function setupBreatheModal({ onEscapeExtra } = {}) {
  const timer = createBreathTimerController();
  let lastFocused = null;

  const openModal = () => {
    const modal = document.getElementById("breathe-modal");
    if (!modal) return;
    lastFocused = document.activeElement;
    modal.classList.remove("hidden");
    modal.classList.add("flex");
    timer.start();
    document.getElementById("close-breathe-x")?.focus();
  };

  const closeModal = () => {
    timer.stop();
    const modal = document.getElementById("breathe-modal");
    if (!modal) return;
    modal.classList.add("hidden");
    modal.classList.remove("flex");
    lastFocused?.focus?.();
  };

  document.getElementById("open-breathe-btn")?.addEventListener("click", openModal);
  document.getElementById("close-breathe-x")?.addEventListener("click", closeModal);
  document.getElementById("close-breathe-done")?.addEventListener("click", closeModal);

  const breatheModal = document.getElementById("breathe-modal");
  breatheModal?.addEventListener("click", (e) => {
    if (e.target === breatheModal) closeModal();
  });

  document.addEventListener("keydown", (e) => {
    const isModalOpen = Boolean(breatheModal && !breatheModal.classList.contains("hidden"));
    if (e.key === "Tab" && isModalOpen) {
      handleModalFocusTrap(e, breatheModal);
    } else if (e.key === "Escape") {
      if (isModalOpen) closeModal();
      if (typeof onEscapeExtra === "function") onEscapeExtra();
    }
  });
}

function buildLocationOptionButton(loc, onChoose) {
  const btn = el("button", "w-full text-left px-3 py-2 hover:bg-teal-50 flex items-center justify-between gap-2 focus:bg-teal-50");
  btn.type = "button";
  btn.role = "option";
  const displayName = [loc.name, loc.admin1, loc.country].filter(Boolean).join(", ");
  btn.append(
    el("span", "font-medium text-slate-800 truncate", displayName),
    el("span", "text-[10px] font-mono text-slate-500 shrink-0", `${Number(loc.latitude).toFixed(2)}°, ${Number(loc.longitude).toFixed(2)}°`)
  );
  btn.addEventListener("click", () => onChoose(loc));
  return btn;
}

/**
 * Sets up debounced city/ward search with preset Indian city suggestions.
 */
export function setupLocationSearch({ onSelectLocation }) {
  const input = document.getElementById("location-search-input");
  const dropdown = document.getElementById("location-results");
  if (!input || !dropdown) return;

  let debounceTimer = null;

  const renderDropdown = (results) => {
    dropdown.replaceChildren();
    if (!results || results.length === 0) {
      dropdown.appendChild(el("div", "p-2.5 text-slate-500", "No matching locations found."));
      dropdown.classList.remove("hidden");
      return;
    }

    for (const loc of results) {
      dropdown.appendChild(buildLocationOptionButton(loc, (chosen) => {
        input.value = "";
        dropdown.classList.add("hidden");
        onSelectLocation({
          label: chosen.admin1 ? `${chosen.name}, ${chosen.admin1}` : chosen.name,
          lat: chosen.latitude,
          lon: chosen.longitude
        });
      }));
    }
    dropdown.classList.remove("hidden");
  };

  input.addEventListener("focus", async () => {
    if (input.value.trim()) return;
    try {
      const res = await searchLocations("");
      renderDropdown(res.results);
    } catch {
      // Ignore transient lookup failure on focus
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
    if (!dropdown.contains(e.target) && e.target !== input) dropdown.classList.add("hidden");
  });
}

/**
 * Enables optional Web Speech API dictation for the companion chat input.
 */
export function setupVoiceInput() {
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

function renderManualAqiResult(resultBox, res) {
  resultBox.replaceChildren();
  const domLabel = res.subIndexDetails?.[res.dominantPollutant]?.label || res.dominantPollutant;
  const heading = res.value !== null
    ? `Overall AQI: ${res.value} (${res.category}) — Dominant: ${domLabel}`
    : `Overall AQI: Insufficient Data (${res.availablePollutants?.length || 0}/8 pollutants; need ≥3 including PM2.5 or PM10)`;

  resultBox.append(
    el("div", "font-display font-bold text-slate-900", heading),
    el("p", "text-[11px] text-slate-600", res.methodologyNote || "")
  );

  const subRow = el("div", "flex flex-wrap gap-1.5 pt-1");
  for (const detail of Object.values(res.subIndexDetails || {})) {
    if (detail.subIndex === null) continue;
    subRow.appendChild(
      el("span", "px-2 py-0.5 rounded bg-teal-50 border border-teal-200 font-mono text-[11px] text-teal-900", `${detail.label}: SI ${detail.subIndex} (${detail.category})`)
    );
  }
  if (subRow.childNodes.length > 0) resultBox.appendChild(subRow);
  resultBox.classList.remove("hidden");
}

/**
 * Attaches submission and reset handlers for the interactive 8-pollutant manual AQI calculator.
 */
export function setupManualAqiCalculator() {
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
    const payload = {};
    for (const [k, v] of new FormData(form).entries()) {
      const s = String(v).trim();
      if (s !== "") payload[k] = Number(s);
    }

    try {
      const res = await calculateManualCpcbAqi(payload);
      renderManualAqiResult(resultBox, res);
    } catch (err) {
      resultBox.textContent = err.message || "Unable to compute manual AQI.";
      resultBox.classList.remove("hidden");
    }
  });
}
