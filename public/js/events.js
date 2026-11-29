/**
 * Navigation, preference controls, geolocation, filter tabs, and status popover event bindings.
 */

function bindNavigationControls({ switchPage, closeMobileDrawer }) {
  const mobileMenuBtn = document.getElementById("mobile-menu-btn");
  const mobileDrawer = document.getElementById("mobile-nav-drawer");

  mobileMenuBtn?.addEventListener("click", () => {
    const isHidden = mobileDrawer?.classList.contains("hidden");
    mobileDrawer?.classList.toggle("hidden", !isHidden);
    mobileMenuBtn.setAttribute("aria-expanded", String(isHidden));
  });

  document.querySelectorAll(".nav-tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      if (tab.dataset.page) switchPage(tab.dataset.page);
    });
  });

  document.querySelectorAll(".mobile-nav-link").forEach((link) => {
    link.addEventListener("click", () => {
      if (link.dataset.page) switchPage(link.dataset.page);
      closeMobileDrawer();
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
}

function bindScaleAndFilterControls({ state, renderHero, renderInterventions }) {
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
      if (state.envData) renderHero();
    });
  });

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
      renderInterventions();
    });
  });
}

function bindPreferenceControls({ state, syncPersonaUI, refreshPersona }) {
  document.querySelectorAll(".persona-tab, .persona-visual-card").forEach((btn) => {
    btn.addEventListener("click", () => {
      const chosen = btn.dataset.persona;
      if (!chosen || chosen === state.persona) return;
      state.persona = chosen;
      syncPersonaUI();
      refreshPersona();
    });
  });

  document.querySelectorAll(".hepa-input").forEach((checkbox) => {
    checkbox.addEventListener("change", (e) => {
      state.hasHepaFilter = Boolean(e.target.checked);
      syncPersonaUI();
      refreshPersona();
    });
  });

  document.querySelectorAll(".activity-select").forEach((sel) => {
    sel.addEventListener("change", (e) => {
      state.plannedActivity = e.target.value || "general";
      syncPersonaUI();
      refreshPersona();
    });
  });
}

function showGeoError(message) {
  const errPanel = document.getElementById("data-error-panel");
  const errMsg = document.getElementById("data-error-message");
  if (!errPanel || !errMsg) return;
  errMsg.textContent = message;
  errPanel.classList.remove("hidden");
}

function bindGeolocationAndRefresh({ state, loadEnvironmentalData }) {
  document.getElementById("geolocate-btn")?.addEventListener("click", () => {
    if (!navigator.geolocation) {
      showGeoError("Browser geolocation is not supported on this device. Please search for your city manually.");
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
      () => showGeoError("Location permission was denied or unavailable. Use the city search box to select your location."),
      { timeout: 8000 }
    );
  });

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
}

/**
 * Registers all global page, preference, status popover, checklist, and chat event bindings.
 */
export function registerAppEventHandlers(deps) {
  const statusBtn = document.getElementById("status-popover-btn");
  const statusPopover = document.getElementById("status-popover");
  const closePopover = () => {
    statusPopover?.classList.add("hidden");
    statusBtn?.setAttribute("aria-expanded", "false");
  };

  document.getElementById("dismiss-banner-btn")?.addEventListener("click", () => {
    document.getElementById("smog-advisory-banner")?.classList.add("hidden");
  });

  const contrastBtn = document.getElementById("contrast-toggle-btn");
  contrastBtn?.addEventListener("click", () => {
    const enabled = document.documentElement.classList.toggle("high-contrast");
    contrastBtn.setAttribute("aria-pressed", String(enabled));
    contrastBtn.classList.toggle("bg-slate-200", enabled);
  });

  statusBtn?.addEventListener("click", (e) => {
    e.stopPropagation();
    const isHidden = statusPopover?.classList.contains("hidden");
    statusPopover?.classList.toggle("hidden", !isHidden);
    statusBtn.setAttribute("aria-expanded", String(isHidden));
  });
  document.getElementById("close-status-popover")?.addEventListener("click", closePopover);
  document.addEventListener("click", (e) => {
    if (statusPopover && !statusPopover.contains(e.target) && e.target !== statusBtn) {
      closePopover();
    }
  });

  bindNavigationControls({
    switchPage: deps.switchPage,
    closeMobileDrawer: () => {
      document.getElementById("mobile-nav-drawer")?.classList.add("hidden");
      document.getElementById("mobile-menu-btn")?.setAttribute("aria-expanded", "false");
    }
  });
  bindScaleAndFilterControls(deps);
  bindPreferenceControls(deps);
  bindGeolocationAndRefresh(deps);

  return { closePopover };
}
