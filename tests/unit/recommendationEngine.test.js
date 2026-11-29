import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildChecklistForPersona,
  buildChronologicalActionPlan,
  buildCompanionPlaybook,
  buildInterventions
} from "../../server/services/recommendationEngine.js";
import { getBotTheme, getWindSpeedProfile } from "../../public/js/vayubot.js";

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
      const noHepaItems = buildChecklistForPersona(persona, false);
      assert.ok(items.length >= 4);
      assert.equal(items.reduce((acc, i) => acc + i.weight, 0), 100);
      assert.equal(noHepaItems.reduce((acc, i) => acc + i.weight, 0), 100);
    }
  });

  it("tailors companion playbook steps, HEPA advice, activity hints, and wind insights across all 4 personas", () => {
    const sampleEnv = {
      location: { label: "Anand Vihar, Delhi" },
      pollutants: { pm2_5: { value: 210 } },
      scales: { indian_indicative: { value: 369, category: "Very Poor" } },
      weather: { windSpeed: { value: 2.8 }, temperature: { value: 14 }, humidity: { value: 78 } }
    };
    const actionPlan = buildChronologicalActionPlan({
      hourlyForecast: [{ hourLabel: "14:00", pm2_5: 112, indianIndicativeAqi: 273, windSpeed: 9, temperature: 21 }],
      persona: "family",
      hasHepaFilter: true,
      plannedActivity: "exercise"
    });

    for (const persona of ["family", "elderly", "commuter", "rwa"]) {
      const playbookWithHepa = buildCompanionPlaybook({
        environmentalData: sampleEnv,
        actionPlan,
        persona,
        hasHepaFilter: true,
        plannedActivity: "exercise"
      });
      const playbookNoHepa = buildCompanionPlaybook({
        environmentalData: {
          ...sampleEnv,
          weather: { windSpeed: { value: 12.5 }, temperature: { value: 20 }, humidity: { value: 50 } }
        },
        actionPlan,
        persona,
        hasHepaFilter: false,
        plannedActivity: "commute"
      });

      assert.equal(playbookWithHepa.persona, persona);
      assert.equal(playbookWithHepa.steps.length, 4);
      assert.equal(playbookWithHepa.quickPrompts.length, 3);
      assert.match(playbookWithHepa.windInsight, /calm/i);
      assert.match(playbookNoHepa.windInsight, /Brisk wind/i);
      assert.ok(playbookWithHepa.greeting.includes("369"));
      assert.ok(playbookWithHepa.greeting.includes("Anand Vihar, Delhi"));
    }
  });

  it("computes wind animation profiles and companion gear flags accurately across thresholds", () => {
    assert.equal(getWindSpeedProfile(null).label, "Calm");
    assert.match(getWindSpeedProfile(2.1).label, /Stagnant/);
    assert.match(getWindSpeedProfile(6.4).label, /Light Breeze/);
    assert.match(getWindSpeedProfile(14.2).label, /Brisk Wind/);

    const goodTheme = getBotTheme("good");
    const severeTheme = getBotTheme("severe");
    assert.equal(goodTheme.hasMask, false);
    assert.equal(severeTheme.hasMask, true);
    assert.equal(severeTheme.hasVisor, true);
  });
});
