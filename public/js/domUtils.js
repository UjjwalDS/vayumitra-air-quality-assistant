/**
 * Shared DOM element builders, AQI tier styling tokens, and timestamp formatters.
 */

/**
 * Creates a DOM element with optional class list and plain-text content (XSS-safe).
 */
export function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

/**
 * Safely sets `textContent` on an element looked up by ID if present.
 */
export function setText(id, text) {
  const node = document.getElementById(id);
  if (node) node.textContent = text;
  return node;
}

/**
 * Safely replaces `className` on an element looked up by ID if present.
 */
export function setClass(id, className) {
  const node = document.getElementById(id);
  if (node) node.className = className;
  return node;
}

/**
 * Formats a nullable value cleanly without repeated conditional branches.
 */
export function fmt(val, fallback = "N/A") {
  return val !== null && val !== undefined ? String(val) : fallback;
}

export const TIER_STYLES = {
  good: {
    pillBg: "bg-emerald-50 text-emerald-800 border border-emerald-200",
    text: "text-emerald-700",
    bar: "bg-emerald-500",
    border: "border-emerald-600"
  },
  satisfactory: {
    pillBg: "bg-teal-50 text-teal-800 border border-teal-200",
    text: "text-teal-700",
    bar: "bg-teal-500",
    border: "border-teal-600"
  },
  moderate: {
    pillBg: "bg-amber-50 text-amber-800 border border-amber-200",
    text: "text-amber-700",
    bar: "bg-amber-400",
    border: "border-amber-500"
  },
  poor: {
    pillBg: "bg-orange-50 text-orange-800 border border-orange-200",
    text: "text-orange-700",
    bar: "bg-orange-500",
    border: "border-orange-500"
  },
  very_poor: {
    pillBg: "bg-error-container text-error border border-error/20",
    text: "text-error",
    bar: "bg-error",
    border: "border-error"
  },
  severe: {
    pillBg: "bg-rose-100 text-rose-900 border border-rose-300",
    text: "text-rose-800",
    bar: "bg-rose-700",
    border: "border-rose-700"
  },
  unavailable: {
    pillBg: "bg-slate-100 text-slate-700 border border-slate-200",
    text: "text-slate-600",
    bar: "bg-slate-400",
    border: "border-slate-400"
  }
};

export function getTierStyle(tier) {
  return TIER_STYLES[tier] || TIER_STYLES.unavailable;
}

export function formatShortTimestamp(isoString) {
  if (!isoString) return "Time unavailable";
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(isoString)) {
    return `${isoString.slice(0, 10)} ${isoString.slice(11, 16)}`;
  }
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return isoString;
  return d.toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function formatRelativeAge(isoString) {
  if (!isoString) return "";
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return "";
  const mins = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins === 1) return "1m ago";
  return `${mins}m ago`;
}
