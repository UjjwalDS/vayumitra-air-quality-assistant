/**
 * Smooth Animated Vector Companion ("Vayu") with Wind-Reactive Clouds & AQI Gear
 *
 * Uses crisp vector SVG with gradients, animated clouds, wind streamlines whose
 * speed scales with live API windSpeed (km/h), and a contoured N95/FFP2 respirator
 * mask + protective visor when air quality reaches Poor / Very Poor / Severe.
 */

import { COMPANION_THEMES } from "./companionThemes.js";

const SVG_NS = "http://www.w3.org/2000/svg";

function elSvg(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    node.setAttribute(k, String(v));
  }
  return node;
}

export function getWindSpeedProfile(windSpeedKmh) {
  if (typeof windSpeedKmh !== "number" || !Number.isFinite(windSpeedKmh)) {
    return { label: "Calm", durationSec: 12, swaySec: 4.0 };
  }
  if (windSpeedKmh < 3.5) {
    return { label: `Stagnant (${windSpeedKmh} km/h)`, durationSec: 15, swaySec: 4.5 };
  }
  if (windSpeedKmh < 10) {
    return { label: `Light Breeze (${windSpeedKmh} km/h)`, durationSec: 8, swaySec: 2.6 };
  }
  return { label: `Brisk Wind (${windSpeedKmh} km/h)`, durationSec: 3.8, swaySec: 1.4 };
}

function createSvgDefs() {
  const defs = elSvg("defs");
  const bodyGrad = elSvg("linearGradient", { id: "vayuBodyGrad", x1: "0", y1: "0", x2: "0", y2: "1" });
  bodyGrad.append(
    elSvg("stop", { offset: "0%", "stop-color": "#14B8A6" }),
    elSvg("stop", { offset: "100%", "stop-color": "#0F766E" })
  );
  const headGrad = elSvg("linearGradient", { id: "vayuHeadGrad", x1: "0", y1: "0", x2: "1", y2: "1" });
  headGrad.append(
    elSvg("stop", { offset: "0%", "stop-color": "#FFFFFF" }),
    elSvg("stop", { offset: "100%", "stop-color": "#E2E8F0" })
  );
  const visorGrad = elSvg("linearGradient", { id: "vayuVisorGrad", x1: "0", y1: "0", x2: "0", y2: "1" });
  visorGrad.append(
    elSvg("stop", { offset: "0%", "stop-color": "#1E293B" }),
    elSvg("stop", { offset: "100%", "stop-color": "#0F172A" })
  );
  defs.append(bodyGrad, headGrad, visorGrad);
  return defs;
}

function createSkyLayer(t) {
  const skyGroup = elSvg("g", { class: "vayu-cloud-layer" });
  const cloud1 = elSvg("g", { class: "vayu-cloud-a", opacity: "0.9" });
  cloud1.append(
    elSvg("circle", { cx: 22, cy: 24, r: 9, fill: t.cloudColor }),
    elSvg("circle", { cx: 31, cy: 21, r: 11, fill: t.cloudColor }),
    elSvg("circle", { cx: 40, cy: 24, r: 8, fill: t.cloudColor }),
    elSvg("rect", { x: 20, y: 23, width: 22, height: 10, rx: 5, fill: t.cloudColor })
  );
  const cloud2 = elSvg("g", { class: "vayu-cloud-b", opacity: "0.75" });
  cloud2.append(
    elSvg("circle", { cx: 82, cy: 34, r: 7, fill: t.cloudColor }),
    elSvg("circle", { cx: 90, cy: 31, r: 9, fill: t.cloudColor }),
    elSvg("rect", { x: 80, y: 33, width: 17, height: 7, rx: 3.5, fill: t.cloudColor })
  );
  const windLines = elSvg("g", {
    class: "vayu-wind-lines",
    stroke: t.accent,
    "stroke-width": "1.6",
    "stroke-linecap": "round",
    fill: "none",
    opacity: "0.55"
  });
  windLines.append(
    elSvg("path", { d: "M8 46 Q 28 42, 42 46 T 66 44" }),
    elSvg("path", { d: "M76 58 Q 92 54, 110 58" }),
    elSvg("path", { d: "M12 76 Q 24 73, 34 76" })
  );
  skyGroup.append(cloud1, cloud2, windLines);
  return skyGroup;
}

function appendTorsoAndArms(botGroup, t) {
  botGroup.append(
    elSvg("path", { d: "M73 72 Q 90 70, 96 78 Q 88 84, 72 80 Z", fill: t.scarfColor, class: "vayu-scarf-sway" }),
    elSvg("rect", { x: 40, y: 70, width: 40, height: 32, rx: 14, fill: "url(#vayuBodyGrad)" }),
    elSvg("rect", { x: 49, y: 78, width: 22, height: 14, rx: 7, fill: "#FFFFFF", opacity: "0.94" }),
    elSvg("circle", { cx: 60, cy: 85, r: 4.2, fill: t.accent, class: "vayubot-beacon" }),
    elSvg("rect", { x: 44, y: 67, width: 32, height: 7, rx: 3.5, fill: t.scarfColor })
  );

  const leftArm = elSvg("g", { class: "vayu-arm-left" });
  leftArm.append(
    elSvg("rect", { x: 29, y: 72, width: 10, height: 21, rx: 5, fill: "#0F766E" }),
    elSvg("circle", { cx: 34, cy: 92, r: 4, fill: "#CBD5E1" })
  );
  botGroup.appendChild(leftArm);

  if (t.isWaving) {
    const waveArm = elSvg("g", { class: "vayubot-wave-arm" });
    waveArm.append(
      elSvg("rect", { x: 80, y: 58, width: 10, height: 22, rx: 5, fill: "#14B8A6", transform: "rotate(22 85 75)" }),
      elSvg("circle", { cx: 91, cy: 56, r: 4.5, fill: "#F8FAFC" })
    );
    botGroup.appendChild(waveArm);
    return;
  }

  const rightArm = elSvg("g", { class: "vayu-arm-right" });
  rightArm.append(
    elSvg("rect", { x: 81, y: 72, width: 10, height: 21, rx: 5, fill: "#0F766E" }),
    elSvg("circle", { cx: 86, cy: 92, r: 4, fill: "#CBD5E1" })
  );
  botGroup.appendChild(rightArm);
}

function appendEyesAndMouth(botGroup, t, tier) {
  const happy = tier === "good" || tier === "satisfactory";
  const eyes = elSvg("g", { class: "vayubot-eyes" });
  if (happy) {
    eyes.append(
      elSvg("path", { d: "M44 42 Q 49 36, 54 42", stroke: t.eyeColor, "stroke-width": "3.5", "stroke-linecap": "round", fill: "none" }),
      elSvg("path", { d: "M66 42 Q 71 36, 76 42", stroke: t.eyeColor, "stroke-width": "3.5", "stroke-linecap": "round", fill: "none" })
    );
  } else {
    eyes.append(
      elSvg("rect", { x: 44, y: 36, width: 9, height: 9, rx: 4.5, fill: t.eyeColor }),
      elSvg("circle", { cx: 47, cy: 39, r: 1.6, fill: "#FFFFFF" }),
      elSvg("rect", { x: 67, y: 36, width: 9, height: 9, rx: 4.5, fill: t.eyeColor }),
      elSvg("circle", { cx: 70, cy: 39, r: 1.6, fill: "#FFFFFF" })
    );
  }
  botGroup.appendChild(eyes);

  if (t.hasMask) return;
  if (happy) {
    botGroup.appendChild(elSvg("path", { d: "M53 50 Q 60 56, 67 50", stroke: t.eyeColor, "stroke-width": "2.6", "stroke-linecap": "round", fill: "none" }));
  } else if (tier === "moderate") {
    botGroup.appendChild(elSvg("line", { x1: 53, y1: 52, x2: 67, y2: 52, stroke: "#FBBF24", "stroke-width": "2.6", "stroke-linecap": "round" }));
  }
}

function appendProtectiveGear(botGroup, t) {
  if (t.hasVisor) {
    botGroup.appendChild(elSvg("rect", {
      x: 35, y: 31, width: 50, height: 17, rx: 7, fill: "#38BDF8", opacity: "0.22", stroke: "#BAE6FD", "stroke-width": "1.6"
    }));
  }
  if (!t.hasMask) return;

  const maskGroup = elSvg("g", { class: "vayu-n95-mask" });
  maskGroup.append(
    elSvg("path", { d: "M31 44 L 42 49 M31 54 L 44 59", stroke: "#CBD5E1", "stroke-width": "2.2", "stroke-linecap": "round" }),
    elSvg("path", { d: "M89 44 L 78 49 M89 54 L 76 59", stroke: "#CBD5E1", "stroke-width": "2.2", "stroke-linecap": "round" }),
    elSvg("path", { d: "M41 48 Q 60 41, 79 48 L 76 62 Q 60 70, 44 62 Z", fill: "#FFFFFF", stroke: "#94A3B8", "stroke-width": "1.5" }),
    elSvg("rect", { x: 54, y: 44.5, width: 12, height: 2.5, rx: 1.2, fill: "#64748B" }),
    elSvg("path", { d: "M45 53 Q 60 56, 75 53 M46 58 Q 60 61, 74 58", stroke: "#CBD5E1", "stroke-width": "1.2", fill: "none" }),
    elSvg("circle", { cx: 69, cy: 55, r: 4.5, fill: "#0F766E", stroke: "#CBD5E1", "stroke-width": "1" }),
    elSvg("circle", { cx: 69, cy: 55, r: 2, fill: "#5EEAD4" })
  );
  botGroup.appendChild(maskGroup);
}

function appendHeadAndMask(botGroup, t, tier) {
  botGroup.append(
    elSvg("rect", { x: 58.5, y: 12, width: 3, height: 10, rx: 1.5, fill: "#64748B" }),
    elSvg("circle", { cx: 60, cy: 11, r: 5, fill: t.accent, class: "vayubot-beacon" }),
    elSvg("circle", { cx: 58.5, cy: 9.5, r: 1.5, fill: "#FFFFFF", opacity: "0.85" }),
    elSvg("rect", { x: 25, y: 35, width: 7, height: 20, rx: 3.5, fill: "#334155" }),
    elSvg("rect", { x: 88, y: 35, width: 7, height: 20, rx: 3.5, fill: "#334155" }),
    elSvg("rect", { x: 30, y: 21, width: 60, height: 48, rx: 20, fill: "url(#vayuHeadGrad)", stroke: "#0F766E", "stroke-width": "2.2" }),
    elSvg("rect", { x: 36, y: 28, width: 48, height: 32, rx: 13, fill: "url(#vayuVisorGrad)" })
  );
  appendEyesAndMouth(botGroup, t, tier);
  appendProtectiveGear(botGroup, t);
}

export function buildSmoothCompanionSvg(tier = "unavailable", windSpeedKmh = null, sizePx = 96) {
  const t = COMPANION_THEMES[tier] || COMPANION_THEMES.unavailable;
  const wind = getWindSpeedProfile(windSpeedKmh);

  const svg = elSvg("svg", { viewBox: "0 0 120 120", width: sizePx, height: sizePx, "aria-hidden": "true" });
  svg.classList.add("vayubot-sprite", "relative", "z-10");
  svg.style.overflow = "visible";
  svg.style.setProperty("--wind-duration", `${wind.durationSec}s`);
  svg.style.setProperty("--sway-duration", `${wind.swaySec}s`);

  svg.append(
    createSvgDefs(),
    createSkyLayer(t),
    elSvg("ellipse", { cx: 60, cy: 111, rx: 24, ry: 4.5, fill: "#0F172A", class: "vayu-shadow-pulse" })
  );

  const botGroup = elSvg("g", { class: `vayu-body-group ${t.animClass}` });
  appendTorsoAndArms(botGroup, t);
  appendHeadAndMask(botGroup, t, tier);
  svg.appendChild(botGroup);
  return svg;
}

export function getBotTheme(tier = "unavailable") {
  return COMPANION_THEMES[tier] || COMPANION_THEMES.unavailable;
}
