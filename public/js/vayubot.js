/**
 * Smooth Animated Vector Companion ("Vayu") with Wind-Reactive Clouds & AQI Gear
 *
 * Uses crisp vector SVG with gradients, animated clouds, wind streamlines whose
 * speed scales with live API windSpeed (km/h), and a contoured N95/FFP2 respirator
 * mask + protective visor when air quality reaches Poor / Very Poor / Severe.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

const COMPANION_THEMES = {
  good: {
    statusLabel: "FRESH AIR • NORMAL",
    maskCue: "Clean breeze outside — great time for normal outdoor routines and brief ventilation.",
    sceneImage: "/assets/aqi-clear.jpg",
    sceneAlt: "Clear bright urban park skyline under fresh sky",
    skyBg: "linear-gradient(135deg, #ECFDF5 0%, #E0F2FE 100%)",
    stageClass: "bg-gradient-to-br from-emerald-50 to-teal-50 border-emerald-200 text-emerald-950",
    badgeClass: "bg-emerald-100 text-emerald-900 border border-emerald-300",
    accent: "#10B981",
    eyeColor: "#34D399",
    scarfColor: "#14B8A6",
    cloudColor: "#FFFFFF",
    hasMask: false,
    hasVisor: false,
    isWaving: true,
    animClass: "vayu-idle",
    hazeCount: 0
  },
  satisfactory: {
    statusLabel: "SATISFACTORY • NORMAL",
    maskCue: "Air is generally comfortable; sensitive individuals can keep an eye on busy roads.",
    sceneImage: "/assets/aqi-clear.jpg",
    sceneAlt: "Pleasant urban park skyline with light clouds",
    skyBg: "linear-gradient(135deg, #F0FDFA 0%, #E0F2FE 100%)",
    stageClass: "bg-gradient-to-br from-teal-50 to-sky-50 border-teal-200 text-teal-950",
    badgeClass: "bg-teal-100 text-teal-900 border border-teal-300",
    accent: "#14B8A6",
    eyeColor: "#5EEAD4",
    scarfColor: "#0D9488",
    cloudColor: "#FFFFFF",
    hasMask: false,
    hasVisor: false,
    isWaving: true,
    animClass: "vayu-idle",
    hazeCount: 1
  },
  moderate: {
    statusLabel: "MODERATE • CAUTION",
    maskCue: "Light haze building — keep strenuous outdoor workouts gentle and watch peak traffic.",
    sceneImage: "/assets/aqi-moderate.jpg",
    sceneAlt: "City skyline with soft amber afternoon haze",
    skyBg: "linear-gradient(135deg, #FFFBEB 0%, #FEF3C7 100%)",
    stageClass: "bg-gradient-to-br from-amber-50 to-orange-50/70 border-amber-200 text-amber-950",
    badgeClass: "bg-amber-100 text-amber-900 border border-amber-300",
    accent: "#F59E0B",
    eyeColor: "#FBBF24",
    scarfColor: "#D97706",
    cloudColor: "#FEF3C7",
    hasMask: false,
    hasVisor: false,
    isWaving: false,
    animClass: "vayu-caution",
    hazeCount: 4
  },
  poor: {
    statusLabel: "HARD AIR • WEAR N95 MASK",
    maskCue: "Mask on! Wear a snug N95/FFP2 respirator outdoors and avoid heavy exertion.",
    sceneImage: "/assets/aqi-smog.jpg",
    sceneAlt: "Urban skyline in hazy evening air with lit indoor apartments",
    skyBg: "linear-gradient(135deg, #FFF7ED 0%, #FFEDD5 100%)",
    stageClass: "bg-gradient-to-br from-orange-50 to-amber-50 border-orange-300 text-orange-950",
    badgeClass: "bg-orange-100 text-orange-900 border border-orange-300",
    accent: "#F97316",
    eyeColor: "#FDBA74",
    scarfColor: "#EA580C",
    cloudColor: "#FED7AA",
    hasMask: true,
    hasVisor: false,
    isWaving: false,
    animClass: "vayu-mask",
    hazeCount: 6
  },
  very_poor: {
    statusLabel: "VERY POOR • N95 + INDOORS",
    maskCue: "High particulate load — keep windows sealed, stay indoors, and wear N95 outside.",
    sceneImage: "/assets/aqi-smog.jpg",
    sceneAlt: "Dense winter smog over city skyline with warm indoor lights",
    skyBg: "linear-gradient(135deg, #FEF2F2 0%, #FEE2E2 100%)",
    stageClass: "bg-gradient-to-br from-red-50 to-rose-50 border-red-300 text-red-950",
    badgeClass: "bg-error-container text-error border border-error/30",
    accent: "#EF4444",
    eyeColor: "#FCA5A5",
    scarfColor: "#DC2626",
    cloudColor: "#FECACA",
    hasMask: true,
    hasVisor: true,
    isWaving: false,
    animClass: "vayu-severe",
    hazeCount: 8
  },
  severe: {
    statusLabel: "SEVERE • STAY INDOORS",
    maskCue: "Severe smog episode — stay inside sealed rooms and wear a fitted N95 if stepping out.",
    sceneImage: "/assets/aqi-smog.jpg",
    sceneAlt: "Severe winter smog over rooftops with protected indoor homes",
    skyBg: "linear-gradient(135deg, #FFE4E6 0%, #FECDD3 100%)",
    stageClass: "bg-gradient-to-br from-rose-100/90 to-red-50 border-rose-300 text-rose-950",
    badgeClass: "bg-rose-100 text-rose-900 border border-rose-300",
    accent: "#DC2626",
    eyeColor: "#FECACA",
    scarfColor: "#B91C1C",
    cloudColor: "#FDA4AF",
    hasMask: true,
    hasVisor: true,
    isWaving: false,
    animClass: "vayu-severe",
    hazeCount: 10
  },
  unavailable: {
    statusLabel: "STANDBY • CHECKING",
    maskCue: "Syncing environmental forecast — apply general precautions meanwhile.",
    sceneImage: "/assets/sanctuary.jpg",
    sceneAlt: "Calm apartment balcony indoor sanctuary",
    skyBg: "linear-gradient(135deg, #F1F5F9 0%, #E2E8F0 100%)",
    stageClass: "bg-slate-100 border-slate-300 text-slate-900",
    badgeClass: "bg-slate-200 text-slate-800 border border-slate-300",
    accent: "#64748B",
    eyeColor: "#CBD5E1",
    scarfColor: "#64748B",
    cloudColor: "#CBD5E1",
    hasMask: false,
    hasVisor: false,
    isWaving: false,
    animClass: "vayu-static",
    hazeCount: 0
  }
};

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

export function buildSmoothCompanionSvg(tier = "unavailable", windSpeedKmh = null, sizePx = 96) {
  const t = COMPANION_THEMES[tier] || COMPANION_THEMES.unavailable;
  const wind = getWindSpeedProfile(windSpeedKmh);

  const svg = elSvg("svg", {
    viewBox: "0 0 120 120",
    width: sizePx,
    height: sizePx,
    "aria-hidden": "true"
  });
  svg.classList.add("vayubot-sprite", "relative", "z-10");
  svg.style.overflow = "visible";
  svg.style.setProperty("--wind-duration", `${wind.durationSec}s`);
  svg.style.setProperty("--sway-duration", `${wind.swaySec}s`);

  // Defs: smooth gradients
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
  svg.appendChild(defs);

  // 1. Background Wind-Reactive Drifting Clouds & Wind Streamlines
  const skyGroup = elSvg("g", { class: "vayu-cloud-layer" });
  // Cloud 1
  const cloud1 = elSvg("g", { class: "vayu-cloud-a", opacity: "0.9" });
  cloud1.append(
    elSvg("circle", { cx: 22, cy: 24, r: 9, fill: t.cloudColor }),
    elSvg("circle", { cx: 31, cy: 21, r: 11, fill: t.cloudColor }),
    elSvg("circle", { cx: 40, cy: 24, r: 8, fill: t.cloudColor }),
    elSvg("rect", { x: 20, y: 23, width: 22, height: 10, rx: 5, fill: t.cloudColor })
  );
  // Cloud 2
  const cloud2 = elSvg("g", { class: "vayu-cloud-b", opacity: "0.75" });
  cloud2.append(
    elSvg("circle", { cx: 82, cy: 34, r: 7, fill: t.cloudColor }),
    elSvg("circle", { cx: 90, cy: 31, r: 9, fill: t.cloudColor }),
    elSvg("rect", { x: 80, y: 33, width: 17, height: 7, rx: 3.5, fill: t.cloudColor })
  );
  // Wind streamline curves
  const windLines = elSvg("g", { class: "vayu-wind-lines", stroke: t.accent, "stroke-width": "1.6", "stroke-linecap": "round", fill: "none", opacity: "0.55" });
  windLines.append(
    elSvg("path", { d: "M8 46 Q 28 42, 42 46 T 66 44" }),
    elSvg("path", { d: "M76 58 Q 92 54, 110 58" }),
    elSvg("path", { d: "M12 76 Q 24 73, 34 76" })
  );
  skyGroup.append(cloud1, cloud2, windLines);
  svg.appendChild(skyGroup);

  // 2. Soft ground shadow (pulses as companion leaps out of frame)
  svg.appendChild(elSvg("ellipse", { cx: 60, cy: 111, rx: 24, ry: 4.5, fill: "#0F172A", class: "vayu-shadow-pulse" }));

  // 3. Animated Companion Body Group
  const botGroup = elSvg("g", { class: `vayu-body-group ${t.animClass}` });

  // Flowing Wind-Swaying Scarf Tail behind shoulder
  const scarfTail = elSvg("path", {
    d: "M73 72 Q 90 70, 96 78 Q 88 84, 72 80 Z",
    fill: t.scarfColor,
    class: "vayu-scarf-sway"
  });
  botGroup.appendChild(scarfTail);

  // Torso (sleek rounded pill)
  botGroup.appendChild(elSvg("rect", { x: 40, y: 70, width: 40, height: 32, rx: 14, fill: "url(#vayuBodyGrad)" }));
  // White chest badge plate
  botGroup.appendChild(elSvg("rect", { x: 49, y: 78, width: 22, height: 14, rx: 7, fill: "#FFFFFF", opacity: "0.94" }));
  // Glowing heart/AQI LED core
  botGroup.appendChild(elSvg("circle", { cx: 60, cy: 85, r: 4.2, fill: t.accent, class: "vayubot-beacon" }));

  // Neck collar / scarf wrap
  botGroup.appendChild(elSvg("rect", { x: 44, y: 67, width: 32, height: 7, rx: 3.5, fill: t.scarfColor }));

  // Left Arm (dancing rhythm)
  const leftArm = elSvg("g", { class: "vayu-arm-left" });
  leftArm.appendChild(elSvg("rect", { x: 29, y: 72, width: 10, height: 21, rx: 5, fill: "#0F766E" }));
  leftArm.appendChild(elSvg("circle", { cx: 34, cy: 92, r: 4, fill: "#CBD5E1" }));
  botGroup.appendChild(leftArm);

  // Right Arm (friendly wave in clean air, or rhythmic dance)
  if (t.isWaving) {
    const waveArm = elSvg("g", { class: "vayubot-wave-arm" });
    waveArm.appendChild(elSvg("rect", { x: 80, y: 58, width: 10, height: 22, rx: 5, fill: "#14B8A6", transform: "rotate(22 85 75)" }));
    waveArm.appendChild(elSvg("circle", { cx: 91, cy: 56, r: 4.5, fill: "#F8FAFC" }));
    botGroup.appendChild(waveArm);
  } else {
    const rightArm = elSvg("g", { class: "vayu-arm-right" });
    rightArm.appendChild(elSvg("rect", { x: 81, y: 72, width: 10, height: 21, rx: 5, fill: "#0F766E" }));
    rightArm.appendChild(elSvg("circle", { cx: 86, cy: 92, r: 4, fill: "#CBD5E1" }));
    botGroup.appendChild(rightArm);
  }

  // Antenna stem + glowing beacon orb
  botGroup.appendChild(elSvg("rect", { x: 58.5, y: 12, width: 3, height: 10, rx: 1.5, fill: "#64748B" }));
  botGroup.appendChild(elSvg("circle", { cx: 60, cy: 11, r: 5, fill: t.accent, class: "vayubot-beacon" }));
  botGroup.appendChild(elSvg("circle", { cx: 58.5, cy: 9.5, r: 1.5, fill: "#FFFFFF", opacity: "0.85" }));

  // Ear sensor pods
  botGroup.appendChild(elSvg("rect", { x: 25, y: 35, width: 7, height: 20, rx: 3.5, fill: "#334155" }));
  botGroup.appendChild(elSvg("rect", { x: 88, y: 35, width: 7, height: 20, rx: 3.5, fill: "#334155" }));

  // Rounded ceramic white head + teal visor
  botGroup.appendChild(elSvg("rect", { x: 30, y: 21, width: 60, height: 48, rx: 20, fill: "url(#vayuHeadGrad)", stroke: "#0F766E", "stroke-width": "2.2" }));
  botGroup.appendChild(elSvg("rect", { x: 36, y: 28, width: 48, height: 32, rx: 13, fill: "url(#vayuVisorGrad)" }));

  // Expressive Blinking Eyes
  const eyes = elSvg("g", { class: "vayubot-eyes" });
  if (tier === "good" || tier === "satisfactory") {
    // Joyful curved arc eyes
    eyes.appendChild(elSvg("path", { d: "M44 42 Q 49 36, 54 42", stroke: t.eyeColor, "stroke-width": "3.5", "stroke-linecap": "round", fill: "none" }));
    eyes.appendChild(elSvg("path", { d: "M66 42 Q 71 36, 76 42", stroke: t.eyeColor, "stroke-width": "3.5", "stroke-linecap": "round", fill: "none" }));
  } else {
    eyes.appendChild(elSvg("rect", { x: 44, y: 36, width: 9, height: 9, rx: 4.5, fill: t.eyeColor }));
    eyes.appendChild(elSvg("circle", { cx: 47, cy: 39, r: 1.6, fill: "#FFFFFF" }));
    eyes.appendChild(elSvg("rect", { x: 67, y: 36, width: 9, height: 9, rx: 4.5, fill: t.eyeColor }));
    eyes.appendChild(elSvg("circle", { cx: 70, cy: 39, r: 1.6, fill: "#FFFFFF" }));
  }
  botGroup.appendChild(eyes);

  // Smile / Cautious mouth when unmasked
  if (!t.hasMask) {
    if (tier === "good" || tier === "satisfactory") {
      botGroup.appendChild(elSvg("path", { d: "M53 50 Q 60 56, 67 50", stroke: t.eyeColor, "stroke-width": "2.6", "stroke-linecap": "round", fill: "none" }));
    } else if (tier === "moderate") {
      botGroup.appendChild(elSvg("line", { x1: 53, y1: 52, x2: 67, y2: 52, stroke: "#FBBF24", "stroke-width": "2.6", "stroke-linecap": "round" }));
    }
  }

  // Protective Translucent Goggle Visor (Very Poor / Severe)
  if (t.hasVisor) {
    botGroup.appendChild(elSvg("rect", {
      x: 35,
      y: 31,
      width: 50,
      height: 17,
      rx: 7,
      fill: "#38BDF8",
      opacity: "0.22",
      stroke: "#BAE6FD",
      "stroke-width": "1.6"
    }));
  }

  // SLEEK CONTOURED N95/FFP2 RESPIRATOR MASK (Poor / Very Poor / Severe)
  if (t.hasMask) {
    const maskGroup = elSvg("g", { class: "vayu-n95-mask" });
    // Clear elastic ear straps wrapping visibly to ear pods
    maskGroup.appendChild(elSvg("path", { d: "M31 44 L 42 49 M31 54 L 44 59", stroke: "#CBD5E1", "stroke-width": "2.2", "stroke-linecap": "round" }));
    maskGroup.appendChild(elSvg("path", { d: "M89 44 L 78 49 M89 54 L 76 59", stroke: "#CBD5E1", "stroke-width": "2.2", "stroke-linecap": "round" }));

    // Contoured 3D white N95 shell over lower face
    maskGroup.appendChild(elSvg("path", {
      d: "M41 48 Q 60 41, 79 48 L 76 62 Q 60 70, 44 62 Z",
      fill: "#FFFFFF",
      stroke: "#94A3B8",
      "stroke-width": "1.5"
    }));
    // Center nose-bridge fold + metallic clip
    maskGroup.appendChild(elSvg("rect", { x: 54, y: 44.5, width: 12, height: 2.5, rx: 1.2, fill: "#64748B" }));
    maskGroup.appendChild(elSvg("path", { d: "M45 53 Q 60 56, 75 53 M46 58 Q 60 61, 74 58", stroke: "#CBD5E1", "stroke-width": "1.2", fill: "none" }));

    // Distinct teal HEPA/N95 filter valve disc on cheek
    maskGroup.appendChild(elSvg("circle", { cx: 69, cy: 55, r: 4.5, fill: "#0F766E", stroke: "#CBD5E1", "stroke-width": "1" }));
    maskGroup.appendChild(elSvg("circle", { cx: 69, cy: 55, r: 2, fill: "#5EEAD4" }));

    botGroup.appendChild(maskGroup);
  }

  svg.appendChild(botGroup);
  return svg;
}

export function getBotTheme(tier = "unavailable") {
  return COMPANION_THEMES[tier] || COMPANION_THEMES.unavailable;
}
