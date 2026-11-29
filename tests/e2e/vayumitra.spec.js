import { test, expect } from "@playwright/test";

const MOCK_AQ_RESPONSE = {
  location: {
    label: "East Delhi (Anand Vihar Area)",
    requestedLatitude: 28.6469,
    requestedLongitude: 77.3164,
    gridLatitude: 28.65,
    gridLongitude: 77.32,
    timezone: "Asia/Kolkata",
    timezoneAbbreviation: "IST",
    gridCaveat: "Nearest Open-Meteo CAMS atmospheric model grid cell (~40 km)."
  },
  metadata: {
    dataType: "model_forecast",
    isLiveStationSensor: false,
    isDemo: false,
    isStale: false,
    modelTimestamp: "2026-11-28T21:00",
    fetchedAt: new Date().toISOString(),
    sources: ["Open-Meteo Air Quality API (CAMS global atmospheric composition forecast)"]
  },
  pollutants: {
    pm2_5: { value: 145.2, unit: "µg/m³", source: "Open-Meteo CAMS", timestamp: "2026-11-28T21:00", status: "model_current_hour", rollingAvg: 145.2, rollingHours: 24, subIndex: 319, subIndexCategory: "Very Poor", subIndexTier: "very_poor" },
    pm10: { value: 210.5, unit: "µg/m³", source: "Open-Meteo CAMS", timestamp: "2026-11-28T21:00", status: "model_current_hour", rollingAvg: 210.5, rollingHours: 24, subIndex: 174, subIndexCategory: "Moderate", subIndexTier: "moderate" },
    no2: { value: 52.0, unit: "µg/m³", source: "Open-Meteo CAMS", timestamp: "2026-11-28T21:00", status: "model_current_hour", rollingAvg: 52.0, rollingHours: 24, subIndex: 65, subIndexCategory: "Satisfactory", subIndexTier: "satisfactory" },
    o3: { value: 64.0, unit: "µg/m³", source: "Open-Meteo CAMS", timestamp: "2026-11-28T21:00", status: "model_current_hour", rollingAvg: 64.0, rollingHours: 8, subIndex: 64, subIndexCategory: "Satisfactory", subIndexTier: "satisfactory" },
    co: { value: 1.8, unit: "mg/m³", source: "Open-Meteo CAMS", timestamp: "2026-11-28T21:00", status: "model_current_hour", rollingAvg: 1.8, rollingHours: 8, subIndex: 90, subIndexCategory: "Satisfactory", subIndexTier: "satisfactory" },
    so2: { value: 19.0, unit: "µg/m³", source: "Open-Meteo CAMS", timestamp: "2026-11-28T21:00", status: "model_current_hour", rollingAvg: 19.0, rollingHours: 24, subIndex: 24, subIndexCategory: "Good", subIndexTier: "good" },
    nh3: { value: null, unit: "µg/m³", source: "CPCB ref", status: "unavailable" },
    pb: { value: null, unit: "µg/m³", source: "CPCB ref", status: "unavailable" }
  },
  scales: {
    indian_indicative: {
      value: 319,
      category: "Very Poor",
      severityTier: "very_poor",
      scaleName: "Indicative Indian AQI (model-derived)",
      status: "indicative_model_derived",
      availablePollutants: ["pm2_5", "pm10", "no2", "so2", "co", "o3"],
      missingPollutants: ["nh3", "pb"],
      guidance: "Outdoor exertion should be reduced for sensitive groups.",
      methodologyNote: "Computed from trailing Open-Meteo CAMS model concentrations."
    },
    european_aqi: {
      value: 84,
      category: "Very Poor",
      severityTier: "very_poor",
      scaleName: "European AQI (CAMS)",
      guidance: "Elevated European AQI."
    },
    us_aqi: {
      value: 198,
      category: "Unhealthy",
      severityTier: "poor",
      scaleName: "US-EPA AQI (Open-Meteo)",
      guidance: "Elevated US-EPA AQI."
    }
  },
  weather: {
    temperature: { value: 21.2, unit: "°C", status: "model_current_hour" },
    humidity: { value: 48, unit: "%", status: "model_current_hour" },
    windSpeed: { value: 7.4, unit: "km/h", status: "model_current_hour" },
    windDirectionCompass: "NW"
  },
  hourlyForecast: [
    { hourLabel: "08:00", pm2_5: 190, indianIndicativeAqi: 354, europeanAqi: 92, usAqi: 240, windSpeed: 3.5, temperature: 13 },
    { hourLabel: "11:00", pm2_5: 150, indianIndicativeAqi: 323, europeanAqi: 84, usAqi: 201, windSpeed: 6.2, temperature: 18 },
    { hourLabel: "14:00", pm2_5: 95, indianIndicativeAqi: 217, europeanAqi: 64, usAqi: 171, windSpeed: 10.1, temperature: 22 },
    { hourLabel: "17:00", pm2_5: 140, indianIndicativeAqi: 316, europeanAqi: 80, usAqi: 195, windSpeed: 5.0, temperature: 19 },
    { hourLabel: "20:00", pm2_5: 210, indianIndicativeAqi: 369, europeanAqi: 98, usAqi: 260, windSpeed: 2.8, temperature: 15 },
    { hourLabel: "23:00", pm2_5: 225, indianIndicativeAqi: 380, europeanAqi: 102, usAqi: 275, windSpeed: 2.4, temperature: 13 },
    { hourLabel: "02:00", pm2_5: 205, indianIndicativeAqi: 365, europeanAqi: 95, usAqi: 255, windSpeed: 2.6, temperature: 11 },
    { hourLabel: "05:00", pm2_5: 198, indianIndicativeAqi: 360, europeanAqi: 94, usAqi: 248, windSpeed: 3.0, temperature: 10 }
  ],
  persona: {
    key: "family",
    label: "Family with Young Children",
    vulnerabilityNote: "Children inhale more air per kg body weight."
  },
  actionPlan: {
    hasForecastData: true,
    bestWindowKey: "afternoon",
    worstWindowKey: "night",
    lowestHour: { hour: "14:00", pm2_5: 95 },
    summaryNote: "Lower relative concentration forecast around 14:00 (~95 µg/m³).",
    blocks: [
      {
        periodKey: "morning",
        title: "Morning",
        timeRange: "06:00 – 11:59",
        statusLabel: "Peak Caution",
        severityTier: "very_poor",
        basis: "Data-Driven Forecast",
        metricsSummary: "PM2.5: 150–190 µg/m³",
        recommendedActivities: ["Keep children indoors."],
        activitiesToReconsider: ["Outdoor sports."],
        precautions: ["Use kitchen exhaust."],
        reasoning: "Morning values are elevated."
      },
      {
        periodKey: "afternoon",
        title: "Afternoon",
        timeRange: "12:00 – 16:59",
        statusLabel: "Lowest-Concentration Window",
        severityTier: "poor",
        basis: "Data-Driven Forecast",
        metricsSummary: "PM2.5: 95–140 µg/m³",
        recommendedActivities: ["Short essential errands only."],
        activitiesToReconsider: ["Prolonged strenuous sports."],
        precautions: ["Carry N95 mask."],
        reasoning: "Comparatively lower concentrations."
      }
    ]
  },
  interventions: [
    {
      id: "family-routine",
      pillar: "routine",
      pillarLabel: "Low-Emission Routines",
      priorityLabel: "High Priority",
      severityTier: "high",
      timingWindow: "Best Forecast Window: ~14:00",
      title: "Shift Children's Outdoor Play to Afternoon Window",
      whatToDo: "Limit outdoor play to brief intervals during lower-concentration hours.",
      whyRecommended: "Reduces cumulative personal exposure.",
      dataInfluenced: "PM2.5 145.2 µg/m³",
      impactDimension: "Personal Exposure & Potential Inhaled Dose",
      expectedBenefit: "Qualitative reduction in inhaled particle dose.",
      formulaOrMethod: "Exposure ∝ Concentration × Ventilation × Time",
      assumptions: "Regional grid estimate holds locally.",
      units: "µg/m³ × L/min × min",
      source: "WHO 2021",
      limitations: "Model grid ~40 km.",
      basis: "Data-Driven"
    },
    {
      id: "family-sanctuary",
      pillar: "sanctuary",
      pillarLabel: "Indoor Air-Quality Practices",
      priorityLabel: "Essential Indoor Step",
      severityTier: "high",
      timingWindow: "Keep Sealed",
      title: "Seal Drafts & Exhaust Cooking Smoke",
      whatToDo: "Keep windows closed during peak hours.",
      whyRecommended: "Limits indoor particulate buildup.",
      dataInfluenced: "PM2.5 145.2 µg/m³",
      impactDimension: "Indoor Air-Quality Improvement",
      expectedBenefit: "Limits outdoor infiltration.",
      formulaOrMethod: "Single-zone mass balance",
      assumptions: "Intact frames.",
      units: "Indoor µg/m³ direction",
      source: "LBNL / US EPA",
      limitations: "Selectively ventilate for CO2.",
      basis: "Data-Driven"
    },
    {
      id: "family-civic",
      pillar: "civic",
      pillarLabel: "Sustainable Community Alternatives",
      priorityLabel: "Community Action",
      severityTier: "info",
      timingWindow: "Daily",
      title: "Adopt Shared Clean Transit",
      whatToDo: "Avoid idling at school gates.",
      whyRecommended: "Cuts roadside emissions.",
      dataInfluenced: "NO2 52 µg/m³",
      impactDimension: "Emissions Avoided & Outdoor Concentration",
      expectedBenefit: "Reduces local hotspot spikes.",
      formulaOrMethod: "Source elimination",
      assumptions: "Community participation",
      units: "Qualitative",
      source: "CPCB guidance",
      limitations: "Regional background persists.",
      basis: "Data-Driven"
    }
  ],
  checklist: [
    { id: "chk-1", label: "Keep windows closed during peak hours", weight: 50 },
    { id: "chk-2", label: "Run kitchen exhaust while cooking", weight: 50 }
  ],
  companionPlaybook: {
    persona: "family",
    greeting: "Air is Very Poor — keep kids indoors until the afternoon window.",
    windInsight: "Light Breeze (7.4 km/h) offers modest dispersion.",
    weatherNote: "Current conditions: 21.2°C, 48% relative humidity.",
    steps: [
      { phase: "Outdoor Play & Timing", title: "Hold outdoor play until 14:00", detail: "Keep outdoor time brief." },
      { phase: "Home & Bedroom Sanctuary", title: "Keep balcony gaps sealed", detail: "Run exhaust during cooking." },
      { phase: "School & Errand Transit", title: "Keep car AC on recirculate", detail: "Avoid gate idling." },
      { phase: "What to Skip Today", title: "Skip evening roadside walks", detail: "Avoid incense smoke." }
    ],
    quickPrompts: [
      "When is the best window for kids to go out today?",
      "How should we keep our bedroom air clean tonight?"
    ]
  }
};

test.describe("VayuMitra Browser E2E Verification", () => {
  test.beforeEach(async ({ page }) => {
    await page.route("**/api/air-quality*", async (route) => {
      await route.fulfill({ json: MOCK_AQ_RESPONSE });
    });
  });

  test("renders multi-page UI with 8-bit masked VayuBot, live clock, scales, checklist, and AI assistant", async ({ page }) => {
    test.setTimeout(45000);
    const consoleErrors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    // Verify no fabricated CPCB/WRF claims and no Handy Scan / Demo Mode toolbar clutter
    const bodyText = await page.locator("body").innerText();
    expect(bodyText).not.toContain("BAM-1020");
    expect(bodyText).not.toContain("WRF-Chem");
    expect(bodyText).not.toContain("Sector Top 8%");
    expect(bodyText).not.toContain("Handy Scan");
    expect(bodyText).toContain("Indicative Indian AQI (model-derived)");
    expect(await page.locator("#hero-aqi-value").textContent()).toBe("319");

    // Live clock & updated timestamp populated
    await expect(page.locator("#live-clock-text")).not.toHaveText("--:--:--");
    await expect(page.locator("#last-updated-text")).toContainText("Updated");

    // Verify semantic H1 accessibility heading & persona quick prompts
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("#chat-quick-prompts")).toContainText("When is the best window for kids to go out today?");

    // Smooth Vector VayuBot sprite, wind pill, dynamic sky scene & rich companion playbook
    await expect(page.locator("#vayubot-sprite-box svg.vayubot-sprite")).toBeVisible();
    await expect(page.locator("#vayubot-status-badge")).toContainText("VERY POOR");
    await expect(page.locator("#vayubot-mask-cue")).toContainText("N95");
    await expect(page.locator("#vayubot-wind-text")).toContainText("7.4 km/h");
    await expect(page.locator("#hero-aqi-scene-img")).toHaveAttribute("src", /aqi-smog\.jpg/);
    await expect(page.locator("#companion-playbook-grid > div")).toHaveCount(4);

    // Scale switching updates hero AQI & VayuBot state
    await page.locator('.scale-btn[data-scale="european_aqi"]').first().click();
    expect(await page.locator("#hero-aqi-value").textContent()).toBe("84");
    await page.locator('.scale-btn[data-scale="us_aqi"]').first().click();
    expect(await page.locator("#hero-aqi-value").textContent()).toBe("198");
    await expect(page.locator("#vayubot-status-badge")).toContainText("HARD AIR");
    await page.locator('.scale-btn[data-scale="indian_indicative"]').first().click();
    expect(await page.locator("#hero-aqi-value").textContent()).toBe("319");

    // Checklist scoring & reset on Overview page
    const checkboxes = page.locator(".defense-check");
    await checkboxes.first().check();
    expect(await page.locator("#defense-score-display").textContent()).toBe("50 / 100");
    await page.locator("#reset-checklist-btn").click();
    expect(await page.locator("#defense-score-display").textContent()).toBe("0 / 100");

    // AI Assistant submission (live Gemini or transparent fallback)
    await page.locator("#chat-input-field").fill("What is the difference between AQI and PM2.5?");
    await page.locator("#chat-submit-btn").click();
    await expect(page.locator("#chat-messages-container")).toContainText("Direct Answer:", { timeout: 30000 });

    // Switch to Page 2: 24h Forecast & Plan
    await page.locator('.nav-tab[data-page="forecast"]').click();
    await expect(page.locator("#page-forecast")).toBeVisible();
    await expect(page.locator("#page-overview")).toBeHidden();
    await expect(page.locator("#action-plan-blocks")).toContainText("Morning");

    // Switch to Page 3: Household & Interventions
    await page.locator('.nav-tab[data-page="interventions"]').click();
    await expect(page.locator("#page-interventions")).toBeVisible();
    await page.locator('.filter-btn[data-filter="sanctuary"]').click();
    await expect(page.locator(".intervention-card.sanctuary")).toBeVisible();
    await expect(page.locator(".intervention-card.routine")).toBeHidden();
    await page.locator('.filter-btn[data-filter="all"]').click();

    const firstAcc = page.locator(".rationale-toggle").first();
    await firstAcc.click();
    await expect(firstAcc).toHaveAttribute("aria-expanded", "true");

    // Switch to Page 4: Methodology & Audit + Manual Calculator
    await page.locator('.nav-tab[data-page="methodology"]').click();
    await expect(page.locator("#page-methodology")).toBeVisible();
    await page.locator('#manual-aqi-form input[name="pm2_5"]').fill("90");
    await page.locator('#manual-aqi-form input[name="pm10"]').fill("150");
    await page.locator('#manual-aqi-form input[name="no2"]').fill("50");
    await page.locator('#manual-aqi-form button[type="submit"]').click();
    await expect(page.locator("#manual-aqi-result")).toContainText("Overall AQI: 200 (Moderate)");

    // Back to Overview + Breathing Modal + High Contrast
    await page.locator('.nav-tab[data-page="overview"]').click();
    await page.locator("#contrast-toggle-btn").click();
    await expect(page.locator("html")).toHaveClass(/high-contrast/);
    await page.locator("#open-breathe-btn").click();
    await expect(page.locator("#breathe-modal")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#breathe-modal")).toBeHidden();

    const desktopOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(desktopOverflow).toBe(false);
    expect(consoleErrors).toEqual([]);
  });

  test("supports persona switching with images, HEPA toggle, location search, and provenance popover", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    // Persona switching on Overview updates checklist & Interventions page cards
    await page.locator("#persona-btn-commuter").click();
    await expect(page.locator("#checklist-container")).toContainText("N95/FFP2 respirator");
    await page.locator("#hepa-toggle").check();

    // Navigate to Interventions page and verify visual cards & HEPA update
    await page.locator('.nav-tab[data-page="interventions"]').click();
    await expect(page.locator("#interventions-container")).toContainText("True-HEPA Filtration");
    await expect(page.locator('.persona-visual-card[data-persona="commuter"]')).toHaveAttribute("aria-checked", "true");

    // Provenance popover opens & closes
    await page.locator("#status-popover-btn").click();
    await expect(page.locator("#status-popover")).toBeVisible();
    await expect(page.locator("#status-popover-body")).toContainText("Timezone: Asia/Kolkata");
    await page.locator("#close-status-popover").click();
    await expect(page.locator("#status-popover")).toBeHidden();

    // Location search preset dropdown opens
    await page.locator("#location-search-input").click();
    await expect(page.locator("#location-results")).toBeVisible();
    await expect(page.locator("#location-results")).toContainText("Lucknow");
  });

  test("responsive layout has zero horizontal overflow on Tablet and Mobile with working mobile menu", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("/");
    await expect(page.locator("#hero-aqi-value")).toHaveText("319");
    const tabletOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(tabletOverflow).toBe(false);

    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.locator("#mobile-menu-btn")).toBeVisible();
    await page.locator("#mobile-menu-btn").click();
    await expect(page.locator("#mobile-nav-drawer")).toBeVisible();
    await page.locator('.mobile-nav-link[data-page="forecast"]').click();
    await expect(page.locator("#mobile-nav-drawer")).toBeHidden();
    await expect(page.locator("#page-forecast")).toBeVisible();

    const mobileOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(mobileOverflow).toBe(false);
  });
});
