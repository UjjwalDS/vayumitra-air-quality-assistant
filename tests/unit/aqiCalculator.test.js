import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  calculateIndicativeIndianAqi,
  classifyEuropeanAqi,
  classifyIndianAqi,
  classifyUsEpaAqi,
  computeSubIndex,
  CPCB_POLLUTANT_SPECS
} from "../../server/services/aqiCalculator.js";

describe("CPCB NAQI Indicative Calculator", () => {
  it("defines all 8 official CPCB pollutants", () => {
    assert.equal(CPCB_POLLUTANT_SPECS.length, 8);
    const keys = CPCB_POLLUTANT_SPECS.map((s) => s.key);
    assert.deepEqual(keys, ["pm2_5", "pm10", "no2", "so2", "co", "o3", "nh3", "pb"]);
  });

  it("computes exact sub-index boundary values for PM2.5", () => {
    assert.equal(computeSubIndex("pm2_5", 0), 0);
    assert.equal(computeSubIndex("pm2_5", 30), 50);
    assert.equal(computeSubIndex("pm2_5", 60), 100);
    assert.equal(computeSubIndex("pm2_5", 90), 200);
    assert.equal(computeSubIndex("pm2_5", 120), 300);
    assert.equal(computeSubIndex("pm2_5", 250), 400);
    assert.equal(computeSubIndex("pm2_5", 380), 500);
  });

  it("handles fractional boundaries without gaps (e.g. PM2.5 = 30.5)", () => {
    const idx = computeSubIndex("pm2_5", 30.5);
    assert.ok(idx >= 51 && idx <= 53);
  });

  it("classifies all 6 Indian NAQI categories accurately", () => {
    assert.equal(classifyIndianAqi(45).category, "Good");
    assert.equal(classifyIndianAqi(85).category, "Satisfactory");
    assert.equal(classifyIndianAqi(155).category, "Moderate");
    assert.equal(classifyIndianAqi(250).category, "Poor");
    assert.equal(classifyIndianAqi(342).category, "Very Poor");
    assert.equal(classifyIndianAqi(430).category, "Severe");
    assert.equal(classifyIndianAqi(null).category, "Unavailable");
  });

  it("labels Open-Meteo derived score as indicative and accounts for missing NH3/Pb", () => {
    const result = calculateIndicativeIndianAqi({
      pm2_5: 120,
      pm10: 210,
      no2: 65,
      o3: 45,
      co: 1.5,
      so2: 18
    });
    assert.equal(result.value, 300);
    assert.equal(result.dominantPollutant, "pm2_5");
    assert.equal(result.isOfficialCpcb, false);
    assert.equal(result.status, "indicative_model_derived");
    assert.equal(result.meetsMinPollutantRule, true);
    assert.ok(result.scaleName.includes("Indicative Indian AQI"));
    assert.deepEqual(result.missingPollutants, ["nh3", "pb"]);
  });

  it("marks status as indicative_partial when fewer than 3 pollutants or no PM is supplied", () => {
    const partialTwo = calculateIndicativeIndianAqi({ pm2_5: 90, no2: 40 });
    assert.equal(partialTwo.status, "indicative_partial");
    assert.equal(partialTwo.meetsMinPollutantRule, false);

    const noPm = calculateIndicativeIndianAqi({ no2: 50, o3: 60, so2: 20 });
    assert.equal(noPm.status, "indicative_partial");
    assert.equal(noPm.meetsMinPollutantRule, false);
  });

  it("returns unavailable when all pollutants are null or missing", () => {
    const empty = calculateIndicativeIndianAqi({ pm2_5: null, pm10: undefined });
    assert.equal(empty.value, null);
    assert.equal(empty.status, "unavailable");
    assert.equal(empty.category, "Unavailable");
  });

  it("enforces >=16h data requirement on 24h pollutants while still disseminating individual sub-indices", () => {
    const res = calculateIndicativeIndianAqi({
      pm2_5: { value: 90, hoursUsed: 12 }, // < 16h insufficient for overall AQI
      pm10: { value: 150, hoursUsed: 20 },
      no2: { value: 50, hoursUsed: 20 }
    });
    assert.equal(res.status, "indicative_partial");
    assert.equal(res.meetsMinPollutantRule, false);
    assert.equal(res.subIndices.pm2_5, 200);
    assert.equal(res.subIndexDetails.pm2_5.sufficientHours, false);
    assert.equal(res.subIndices.pm10, 134);
    assert.equal(res.subIndexDetails.pm10.sufficientHours, true);
  });

  it("supports manual CPCB calculator mode and disseminates sub-indices even when overall AQI is insufficient", () => {
    const insufficientManual = calculateIndicativeIndianAqi(
      { pm2_5: 90, no2: 40 },
      { mode: "manual" }
    );
    assert.equal(insufficientManual.value, null);
    assert.equal(insufficientManual.meetsMinPollutantRule, false);
    assert.equal(insufficientManual.subIndices.pm2_5, 200);
    assert.equal(insufficientManual.subIndices.no2, 50);

    const validManual = calculateIndicativeIndianAqi(
      { pm2_5: 90, pm10: 150, no2: 40 },
      { mode: "manual" }
    );
    assert.equal(validManual.value, 200);
    assert.equal(validManual.meetsMinPollutantRule, true);
  });

  it("keeps European AQI and US-EPA AQI scales distinct", () => {
    assert.equal(classifyEuropeanAqi(35).category, "Fair");
    assert.equal(classifyEuropeanAqi(85).category, "Very Poor");
    assert.equal(classifyUsEpaAqi(120).category, "Unhealthy for Sensitive Groups");
    assert.equal(classifyUsEpaAqi(310).category, "Hazardous");
  });
});
