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

/**
 * Generates an offline demonstration air-quality + weather dataset by feeding a
 * synthetic 48-hour diurnal smog profile through the shared normalizer.
 *
 * @param {Function} normalizeFn - Payload normalizer from airQualityService
 * @param {string} [locationLabel] - Label to display for the demo location
 * @returns {object} Normalized environmental dataset tagged as demo_simulation
 */
export function createDemoDataset(
  normalizeFn,
  locationLabel = "Demo Location (Anand Vihar Area, Delhi)"
) {
  const now = new Date();
  const baseDate = now.toISOString().slice(0, 10);
  const startHour = now.getHours();

  const hourlyTimes = [];
  const pm25Series = [];
  const pm10Series = [];
  const no2Series = [];
  const o3Series = [];
  const coSeries = [];
  const so2Series = [];
  const eaqiSeries = [];
  const usAqiSeries = [];
  const tempSeries = [];
  const humSeries = [];
  const windSeries = [];

  // Include past 24 hours + next 24 hours (48h) so trailing 24h/8h CPCB averages work identically
  for (let offset = -24; offset < 24; offset++) {
    const d = new Date(now.getTime() + offset * 3600 * 1000);
    const localHour = ((startHour + offset) % 24 + 24) % 24;
    const hh = String(localHour).padStart(2, "0");
    const dayStr = d.toISOString().slice(0, 10);
    hourlyTimes.push(`${dayStr}T${hh}:00`);

    const p25 = DIURNAL_PM25_SAMPLE[localHour];
    pm25Series.push(p25);
    pm10Series.push(Math.round(p25 * 1.45));
    no2Series.push(Math.round(35 + p25 / 10));
    o3Series.push(localHour >= 11 && localHour <= 16 ? 78 : 28);
    coSeries.push(Math.round(1400 + p25 * 4));
    so2Series.push(18);
    eaqiSeries.push(Math.min(140, Math.round(p25 / 2.2)));
    usAqiSeries.push(Math.min(420, Math.round(p25 * 1.28)));
    tempSeries.push(localHour >= 12 && localHour <= 15 ? 21.5 : localHour <= 6 ? 10.5 : 15.0);
    humSeries.push(localHour >= 12 && localHour <= 15 ? 48 : 78);
    windSeries.push(localHour >= 12 && localHour <= 15 ? 9.5 : 3.2);
  }

  const curIdx = 24;
  const normalized = normalizeFn({
    aqData: {
      latitude: 28.647,
      longitude: 77.316,
      timezone: "Asia/Kolkata",
      timezone_abbreviation: "IST",
      current: {
        time: hourlyTimes[curIdx],
        pm2_5: pm25Series[curIdx],
        pm10: pm10Series[curIdx],
        nitrogen_dioxide: no2Series[curIdx],
        ozone: o3Series[curIdx],
        carbon_monoxide: coSeries[curIdx],
        sulphur_dioxide: so2Series[curIdx],
        european_aqi: eaqiSeries[curIdx],
        us_aqi: usAqiSeries[curIdx]
      },
      hourly: {
        time: hourlyTimes,
        pm2_5: pm25Series,
        pm10: pm10Series,
        nitrogen_dioxide: no2Series,
        ozone: o3Series,
        carbon_monoxide: coSeries,
        sulphur_dioxide: so2Series,
        european_aqi: eaqiSeries,
        us_aqi: usAqiSeries
      }
    },
    wxData: {
      latitude: 28.647,
      longitude: 77.316,
      timezone: "Asia/Kolkata",
      timezone_abbreviation: "IST",
      current: {
        time: hourlyTimes[curIdx],
        temperature_2m: tempSeries[curIdx],
        relative_humidity_2m: humSeries[curIdx],
        wind_speed_10m: windSeries[curIdx],
        wind_direction_10m: 315,
        surface_pressure: 1015.2
      },
      hourly: {
        time: hourlyTimes,
        temperature_2m: tempSeries,
        relative_humidity_2m: humSeries,
        wind_speed_10m: windSeries
      }
    },
    locationLabel,
    requestedLat: 28.6469,
    requestedLon: 77.3164
  });

  normalized.metadata.dataType = "demo_simulation";
  normalized.metadata.isDemo = true;
  normalized.metadata.sources = ["VayuMitra Demonstration Dataset (Offline / Sample Winter Smog Profile)"];
  normalized.location.gridCaveat =
    `DEMONSTRATION MODE (${baseDate}): Sample winter pollution profile shown for offline preview or testing. Not live measurements or live forecast data.`;

  for (const key of Object.keys(normalized.pollutants)) {
    if (normalized.pollutants[key].status !== "unavailable") {
      normalized.pollutants[key].status = "demo";
      normalized.pollutants[key].source = "Demonstration Dataset";
    }
  }
  for (const key of ["temperature", "humidity", "windSpeed", "surfacePressure"]) {
    if (normalized.weather[key].status !== "unavailable") {
      normalized.weather[key].status = "demo";
      normalized.weather[key].source = "Demonstration Dataset";
    }
  }

  return normalized;
}
