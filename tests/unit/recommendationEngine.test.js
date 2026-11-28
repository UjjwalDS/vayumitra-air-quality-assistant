import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildChecklistForPersona,
  buildChronologicalActionPlan,
  buildInterventions
} from "../../server/services/recommendationEngine.js";

describe("Deterministic Recommendation & Chronological Action Engine", () => {
  it("determines best and worst windows dynamically from forecast values (even if morning is cleaner than afternoon)", () => {
    const hourlyForecast = [
      { hourLabel: "07:00", pm2_5: 42, indianIndicativeAqi: 70, windSpeed: 12, temperature: 16 },
      { hourLabel: "09:00", pm2_5: 48, indianIndicativeAqi: 80, windSpeed: 11, temperature: 18 },
      { hourLabel: "13:00", pm2_5: 195, indianIndicativeAqi: 358, windSpeed: 2, temperature: 22 },
      { hourLabel: "15:00", pm2_5: 210, indianIndicativeAqi: 369, windSpeed: 2, temperature: 23 },
      { hourLabel: "19:00", pm2_5: 160, indianIndicativeAqi: 331, windSpeed: 4, temperature: 17 },
      { hourLabel: "22:00", pm2_5: 130, indianIndicativeAqi: 308, windSpeed: 5, temperature: 14 }
    ];

    const plan = buildChronologicalActionPlan({
      hourlyForecast,
      persona: "family",
      hasHepaFilter: true,
      plannedActivity: "outdoor_play"
    });

    assert.equal(plan.hasForecastData, true);
    assert.equal(plan.bestWindowKey, "morning");
    assert.equal(plan.worstWindowKey, "afternoon");
    assert.equal(plan.lowestHour.hour, "07:00");
    assert.ok(!plan.summaryNote.toLowerCase().includes("completely safe"));
  });

  it("falls back cleanly to labeled general precautions when hourly forecast is unavailable", () => {
    const plan = buildChronologicalActionPlan({
      hourlyForecast: [],
      persona: "elderly",
      hasHepaFilter: false,
      plannedActivity: "general"
    });

    assert.equal(plan.hasForecastData, false);
    assert.equal(plan.blocks.length, 4);
    for (const block of plan.blocks) {
      assert.equal(block.basis, "General Precaution");
      assert.equal(block.severityTier, "unavailable");
    }
  });

  it("produces distinct persona interventions across all 3 pillars without fabricated percentages", () => {
    const sampleEnv = {
      pollutants: {
        pm2_5: { value: 185 },
        pm10: { value: 260 },
        no2: { value: 72 }
      },
      weather: { windSpeed: { value: 3.1 } },
      scales: { indian_indicative: { value: 350 } }
    };
    const plan = buildChronologicalActionPlan({
      hourlyForecast: [{ hourLabel: "13:00", pm2_5: 110, indianIndicativeAqi: 267, windSpeed: 7, temperature: 21 }],
      persona: "commuter"
    });

    const commuterItems = buildInterventions({
      environmentalData: sampleEnv,
      actionPlan: plan,
      persona: "commuter",
      hasHepaFilter: false,
      plannedActivity: "commute"
    });
    const rwaItems = buildInterventions({
      environmentalData: sampleEnv,
      actionPlan: plan,
      persona: "rwa",
      hasHepaFilter: false,
      plannedActivity: "general"
    });

    assert.equal(commuterItems.length, 3);
    assert.deepEqual(
      commuterItems.map((i) => i.pillar),
      ["routine", "sanctuary", "civic"]
    );
    assert.notEqual(commuterItems[0].title, rwaItems[0].title);
    for (const item of commuterItems) {
      assert.ok(item.impactDimension);
      assert.ok(item.limitations);
      assert.ok(!/\b\d{2,3}%\s*(reduction|decrease|drop)/i.test(item.expectedBenefit));
    }
  });

  it("builds persona-specific checklists whose weights sum consistently to 100", () => {
    for (const persona of ["family", "elderly", "commuter", "rwa"]) {
      const items = buildChecklistForPersona(persona, true);
      assert.ok(items.length >= 4);
      const sum = items.reduce((acc, i) => acc + i.weight, 0);
      assert.equal(sum, 100);
    }
  });
});
