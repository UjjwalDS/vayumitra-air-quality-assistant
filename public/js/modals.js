/**
 * Interactive widget controllers: 4-7-8 breathing modal with focus trap,
 * location autocomplete search, Web Speech voice input, and manual CPCB AQI calculator.
 */

import { calculateManualCpcbAqi, searchLocations } from "./api.js";

/**
 * Initializes the accessible 4-7-8 breathing modal, Tab focus trap, and Escape dismissal.
 */
export function setupBreatheModal({ onEscapeExtra } = {}) {
  let breathTimer = null;
  let lastFocusedBeforeModal = null;

  const stopBreathTimer = () => {
    if (breathTimer !== null) {
      clearTimeout(breathTimer);
      breathTimer = null;
    }
  };

  const startBreathPacing = () => {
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
  };

  const openBreatheModal = () => {
    const modal = document.getElementById("breathe-modal");
    const closeBtn = document.getElementById("close-breathe-x");
    if (!modal) return;
    lastFocusedBeforeModal = document.activeElement;
    modal.classList.remove("hidden");
    modal.classList.add("flex");
    startBreathPacing();
    if (closeBtn) closeBtn.focus();
  };

  const closeBreatheModal = () => {
    stopBreathTimer();
    const modal = document.getElementById("breathe-modal");
    if (!modal) return;
    modal.classList.add("hidden");
    modal.classList.remove("flex");
    if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === "function") {
      lastFocusedBeforeModal.focus();
    }
  };

  document.getElementById("open-breathe-btn")?.addEventListener("click", openBreatheModal);
  document.getElementById("close-breathe-x")?.addEventListener("click", closeBreatheModal);
  document.getElementById("close-breathe-done")?.addEventListener("click", closeBreatheModal);

  const breatheModal = document.getElementById("breathe-modal");
  breatheModal?.addEventListener("click", (e) => {
    if (e.target === breatheModal) closeBreatheModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Tab" && breatheModal && !breatheModal.classList.contains("hidden")) {
      const focusables = breatheModal.querySelectorAll(
        "button, [href], input, select, textarea, [tabindex]:not([tabindex='-1'])"
      );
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
      if (typeof onEscapeExtra === "function") {
        onEscapeExtra();
      }
    }
  });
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
        input.value = "";
        dropdown.classList.add("hidden");
        onSelectLocation({
          label: loc.admin1 ? `${loc.name}, ${loc.admin1}` : loc.name,
          lat: loc.latitude,
          lon: loc.longitude
        });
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
        // ignore transient lookup failure on focus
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
