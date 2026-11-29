/**
 * Official CPCB NAQI (2014) pollutant specs, breakpoints, and multi-scale classification tables.
 */

export const CPCB_POLLUTANT_SPECS = [
  { key: "pm2_5", label: "PM2.5", unit: "µg/m³", officialAveraging: "24-hour average", windowHours: 24, minHours: 16, cpcbIncluded: true },
  { key: "pm10", label: "PM10", unit: "µg/m³", officialAveraging: "24-hour average", windowHours: 24, minHours: 16, cpcbIncluded: true },
  { key: "no2", label: "NO₂", unit: "µg/m³", officialAveraging: "24-hour average", windowHours: 24, minHours: 16, cpcbIncluded: true },
  { key: "so2", label: "SO₂", unit: "µg/m³", officialAveraging: "24-hour average", windowHours: 24, minHours: 16, cpcbIncluded: true },
  { key: "co", label: "CO", unit: "mg/m³", officialAveraging: "8-hour average", windowHours: 8, minHours: 6, cpcbIncluded: true },
  { key: "o3", label: "O₃", unit: "µg/m³", officialAveraging: "8-hour average", windowHours: 8, minHours: 6, cpcbIncluded: true },
  { key: "nh3", label: "NH₃", unit: "µg/m³", officialAveraging: "24-hour average", windowHours: 24, minHours: 16, cpcbIncluded: true },
  { key: "pb", label: "Pb (Lead)", unit: "µg/m³", officialAveraging: "24-hour average", windowHours: 24, minHours: 16, cpcbIncluded: true }
];

export const CPCB_BREAKPOINTS = {
  pm2_5: [[0, 30, 0, 50], [30, 60, 51, 100], [60, 90, 101, 200], [90, 120, 201, 300], [120, 250, 301, 400], [250, 380, 401, 500]],
  pm10: [[0, 50, 0, 50], [50, 100, 51, 100], [100, 250, 101, 200], [250, 350, 201, 300], [350, 430, 301, 400], [430, 510, 401, 500]],
  no2: [[0, 40, 0, 50], [40, 80, 51, 100], [80, 180, 101, 200], [180, 280, 201, 300], [280, 400, 301, 400], [400, 520, 401, 500]],
  o3: [[0, 50, 0, 50], [50, 100, 51, 100], [100, 168, 101, 200], [168, 208, 201, 300], [208, 748, 301, 400], [748, 1000, 401, 500]],
  co: [[0, 1.0, 0, 50], [1.0, 2.0, 51, 100], [2.0, 10.0, 101, 200], [10.0, 17.0, 201, 300], [17.0, 34.0, 301, 400], [34.0, 50.0, 401, 500]],
  so2: [[0, 40, 0, 50], [40, 80, 51, 100], [80, 380, 101, 200], [380, 800, 201, 300], [800, 1600, 301, 400], [1600, 2100, 401, 500]],
  nh3: [[0, 200, 0, 50], [200, 400, 51, 100], [400, 800, 101, 200], [800, 1200, 201, 300], [1200, 1800, 301, 400], [1800, 2400, 401, 500]],
  pb: [[0, 0.5, 0, 50], [0.5, 1.0, 51, 100], [1.0, 2.0, 101, 200], [2.0, 3.0, 201, 300], [3.0, 3.5, 301, 400], [3.5, 4.5, 401, 500]]
};

export const INDIAN_AQI_BANDS = [
  { max: 50, category: "Good", severityTier: "good", guidance: "Minimal expected respiratory impact for the general public based on standard AQI category guidance." },
  { max: 100, category: "Satisfactory", severityTier: "satisfactory", guidance: "Minor breathing discomfort may affect exceptionally sensitive individuals." },
  { max: 200, category: "Moderate", severityTier: "moderate", guidance: "Breathing discomfort possible for people with asthma, lung or heart conditions, children, and older adults." },
  { max: 300, category: "Poor", severityTier: "poor", guidance: "Breathing discomfort likely for most people on prolonged exposure; higher caution advised for sensitive households." },
  { max: 400, category: "Very Poor", severityTier: "very_poor", guidance: "Respiratory illness risk increases on prolonged exposure; outdoor exertion should be reduced, especially for sensitive households." },
  { max: Infinity, category: "Severe", severityTier: "severe", guidance: "May affect healthy individuals and seriously impact people with existing respiratory or cardiac conditions. Minimize outdoor exposure." }
];

export const EUROPEAN_AQI_BANDS = [
  { max: 20, category: "Good", severityTier: "good" },
  { max: 40, category: "Fair", severityTier: "satisfactory" },
  { max: 60, category: "Moderate", severityTier: "moderate" },
  { max: 80, category: "Poor", severityTier: "poor" },
  { max: 100, category: "Very Poor", severityTier: "very_poor" },
  { max: Infinity, category: "Extremely Poor", severityTier: "severe" }
];

export const US_EPA_AQI_BANDS = [
  { max: 50, category: "Good", severityTier: "good" },
  { max: 100, category: "Moderate", severityTier: "satisfactory" },
  { max: 150, category: "Unhealthy for Sensitive Groups", severityTier: "moderate" },
  { max: 200, category: "Unhealthy", severityTier: "poor" },
  { max: 300, category: "Very Unhealthy", severityTier: "very_poor" },
  { max: Infinity, category: "Hazardous", severityTier: "severe" }
];
