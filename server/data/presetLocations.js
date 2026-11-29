/**
 * Preset Indian city coordinates and offline demonstration dataset builder.
 */

export const PRESET_LOCATIONS = [
  {
    name: "East Delhi (Anand Vihar Area)",
    admin1: "Delhi",
    country: "India",
    latitude: 28.6469,
    longitude: 77.3164,
    timezone: "Asia/Kolkata"
  },
  {
    name: "New Delhi (Central)",
    admin1: "Delhi",
    country: "India",
    latitude: 28.6139,
    longitude: 77.209,
    timezone: "Asia/Kolkata"
  },
  {
    name: "Gurugram",
    admin1: "Haryana",
    country: "India",
    latitude: 28.4595,
    longitude: 77.0266,
    timezone: "Asia/Kolkata"
  },
  {
    name: "Noida",
    admin1: "Uttar Pradesh",
    country: "India",
    latitude: 28.5355,
    longitude: 77.391,
    timezone: "Asia/Kolkata"
  },
  {
    name: "Lucknow",
    admin1: "Uttar Pradesh",
    country: "India",
    latitude: 26.8467,
    longitude: 80.9462,
    timezone: "Asia/Kolkata"
  },
  {
    name: "Patna",
    admin1: "Bihar",
    country: "India",
    latitude: 25.5941,
    longitude: 85.1376,
    timezone: "Asia/Kolkata"
  },
  {
    name: "Mumbai",
    admin1: "Maharashtra",
    country: "India",
    latitude: 19.076,
    longitude: 72.8777,
    timezone: "Asia/Kolkata"
  },
  {
    name: "Bengaluru",
    admin1: "Karnataka",
    country: "India",
    latitude: 12.9716,
    longitude: 77.5946,
    timezone: "Asia/Kolkata"
  },
  {
    name: "Kolkata",
    admin1: "West Bengal",
    country: "India",
    latitude: 22.5726,
    longitude: 88.3639,
    timezone: "Asia/Kolkata"
  },
  {
    name: "Jaipur",
    admin1: "Rajasthan",
    country: "India",
    latitude: 26.9124,
    longitude: 75.7873,
    timezone: "Asia/Kolkata"
  }
];

const DIURNAL_PM25_SAMPLE = [
  220, 210, 205, 198, 215, 240, 270, 285, 260, 210, 165, 130,
  112, 105, 118, 145, 180, 225, 275, 310, 325, 305, 275, 245
];

function generateDemoSeries(now) {
  const startHour = now.getHours();
  const hourlyTimes = [];
  const aqHourly = {
    pm2_5: [], pm10: [], nitrogen_dioxide: [], ozone: [],
    carbon_monoxide: [], sulphur_dioxide: [], european_aqi: [], us_aqi: []
  };
  const wxHourly = { temperature_2m: [], relative_humidity_2m: [], wind_speed_10m: [] };

  // Include past 24 hours + next 24 hours (48h) so trailing 24h/8h CPCB averages work identically
  for (let offset = -24; offset < 24; offset++) {
    const d = new Date(now.getTime() + offset * 3600 * 1000);
    const localHour = ((startHour + offset) % 24 + 24) % 24;
    const dayStr = d.toISOString().slice(0, 10);
    hourlyTimes.push(`${dayStr}T${String(localHour).padStart(2, "0")}:00`);

    const p25 = DIURNAL_PM25_SAMPLE[localHour];
    const isAfternoon = localHour >= 12 && localHour <= 15;
    aqHourly.pm2_5.push(p25);
    aqHourly.pm10.push(Math.round(p25 * 1.45));
    aqHourly.nitrogen_dioxide.push(Math.round(35 + p25 / 10));
    aqHourly.ozone.push(localHour >= 11 && localHour <= 16 ? 78 : 28);
    aqHourly.carbon_monoxide.push(Math.round(1400 + p25 * 4));
    aqHourly.sulphur_dioxide.push(18);
    aqHourly.european_aqi.push(Math.min(140, Math.round(p25 / 2.2)));
    aqHourly.us_aqi.push(Math.min(420, Math.round(p25 * 1.28)));

    wxHourly.temperature_2m.push(isAfternoon ? 21.5 : localHour <= 6 ? 10.5 : 15.0);
    wxHourly.relative_humidity_2m.push(isAfternoon ? 48 : 78);
    wxHourly.wind_speed_10m.push(isAfternoon ? 9.5 : 3.2);
  }

  return { hourlyTimes, aqHourly, wxHourly };
}

function tagDemoStatuses(normalized, baseDate) {
  normalized.metadata.dataType = "demo_simulation";
  normalized.metadata.isDemo = true;
  normalized.metadata.sources = ["VayuMitra Demonstration Dataset (Offline / Sample Winter Smog Profile)"];
  normalized.location.gridCaveat =
    `DEMONSTRATION MODE (${baseDate}): Sample winter pollution profile shown for offline preview or testing. Not live measurements or live forecast data.`;

  for (const metric of Object.values(normalized.pollutants)) {
    if (metric.status !== "unavailable") {
      metric.status = "demo";
      metric.source = "Demonstration Dataset";
    }
  }
  for (const key of ["temperature", "humidity", "windSpeed", "surfacePressure"]) {
    const metric = normalized.weather[key];
    if (metric.status !== "unavailable") {
      metric.status = "demo";
      metric.source = "Demonstration Dataset";
    }
  }
  return normalized;
}

/**
 * Generates an offline demonstration air-quality + weather dataset by feeding a
 * synthetic 48-hour diurnal smog profile through the shared normalizer.
 */
export function createDemoDataset(
  normalizeFn,
  locationLabel = "Demo Location (Anand Vihar Area, Delhi)"
) {
  const now = new Date();
  const baseDate = now.toISOString().slice(0, 10);
  const { hourlyTimes, aqHourly, wxHourly } = generateDemoSeries(now);
  const curIdx = 24;

  const normalized = normalizeFn({
    aqData: {
      latitude: 28.647,
      longitude: 77.316,
      timezone: "Asia/Kolkata",
      timezone_abbreviation: "IST",
      current: {
        time: hourlyTimes[curIdx],
        pm2_5: aqHourly.pm2_5[curIdx],
        pm10: aqHourly.pm10[curIdx],
        nitrogen_dioxide: aqHourly.nitrogen_dioxide[curIdx],
        ozone: aqHourly.ozone[curIdx],
        carbon_monoxide: aqHourly.carbon_monoxide[curIdx],
        sulphur_dioxide: aqHourly.sulphur_dioxide[curIdx],
        european_aqi: aqHourly.european_aqi[curIdx],
        us_aqi: aqHourly.us_aqi[curIdx]
      },
      hourly: { time: hourlyTimes, ...aqHourly }
    },
    wxData: {
      latitude: 28.647,
      longitude: 77.316,
      timezone: "Asia/Kolkata",
      timezone_abbreviation: "IST",
      current: {
        time: hourlyTimes[curIdx],
        temperature_2m: wxHourly.temperature_2m[curIdx],
        relative_humidity_2m: wxHourly.relative_humidity_2m[curIdx],
        wind_speed_10m: wxHourly.wind_speed_10m[curIdx],
        wind_direction_10m: 315,
        surface_pressure: 1015.2
      },
      hourly: { time: hourlyTimes, ...wxHourly }
    },
    locationLabel,
    requestedLat: 28.6469,
    requestedLon: 77.3164
  });

  return tagDemoStatuses(normalized, baseDate);
}
