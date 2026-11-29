/**
 * Checklist readiness scoring and structured AI chat bubble renderers.
 */

import { el, setText } from "./domUtils.js";

export function renderChecklist(items = [], checkedIds = new Set(), onToggle) {
  const container = document.getElementById("checklist-container");
  if (!container) return;
  container.replaceChildren();

  for (const item of items) {
    const label = el(
      "label",
      "flex items-start gap-2.5 p-2.5 rounded-lg bg-surface-container-low/60 hover:bg-surface-container-low transition-colors cursor-pointer border border-transparent hover:border-outline-variant"
    );

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "defense-check mt-0.5 h-4 w-4 rounded border-slate-300 text-primary focus:ring-primary accent-primary cursor-pointer";
    checkbox.checked = checkedIds.has(item.id);
    checkbox.dataset.itemId = item.id;
    checkbox.dataset.weight = String(item.weight);

    const textCol = el("div", "flex-1 flex flex-col gap-0.5");
    textCol.appendChild(el("span", "font-medium text-slate-900 leading-snug", item.label));

    const getSubMeta = (done) => ({
      text: done ? `+${item.weight} pts (Completed)` : `+${item.weight} pts pending`,
      cls: `text-[10px] font-mono ${done ? "text-teal-700 font-semibold" : "text-slate-500"}`
    });
    const initMeta = getSubMeta(checkbox.checked);
    const statusSub = el("span", initMeta.cls, initMeta.text);
    textCol.appendChild(statusSub);

    checkbox.addEventListener("change", () => {
      const next = getSubMeta(checkbox.checked);
      statusSub.textContent = next.text;
      statusSub.className = next.cls;
      onToggle(item.id, checkbox.checked);
    });

    label.append(checkbox, textCol);
    container.appendChild(label);
  }

  updateChecklistScoreDisplay(items, checkedIds);
}

function getScoreBadgeMeta(score) {
  if (score === 100) return { label: "Checklist Complete", cls: "text-emerald-700 font-semibold" };
  if (score >= 60) return { label: "In Progress", cls: "text-teal-700 font-semibold" };
  return { label: "Needs Attention", cls: "text-amber-700 font-semibold" };
}

export function updateChecklistScoreDisplay(items = [], checkedIds = new Set()) {
  let totalWeight = 0;
  let completedWeight = 0;
  let pendingCount = 0;

  for (const item of items) {
    const w = Number(item.weight || 0);
    totalWeight += w;
    if (checkedIds.has(item.id)) completedWeight += w;
    else pendingCount++;
  }

  const score = totalWeight > 0 ? Math.round((completedWeight / totalWeight) * 100) : 0;

  setText("defense-score-display", `${score} / 100`);
  const bar = document.getElementById("defense-progress-bar");
  if (bar) bar.style.width = `${score}%`;
  document.getElementById("defense-progress-role")?.setAttribute("aria-valuenow", String(score));

  const pendingLabel = pendingCount === 0
    ? "All household actions completed"
    : `${pendingCount} action${pendingCount > 1 ? "s" : ""} remaining`;
  setText("defense-pending-text", pendingLabel);

  const statusText = document.getElementById("defense-status-text");
  if (statusText) {
    const badge = getScoreBadgeMeta(score);
    statusText.replaceChildren(document.createTextNode("Status: "), el("strong", badge.cls, badge.label));
  }

  return { score, pendingCount, total: items.length };
}

export function appendUserChatBubble(container, text) {
  const wrap = el("div", "flex flex-col items-end gap-1");
  const bubble = el("div", "max-w-[88%] p-3 rounded-xl rounded-tr-xs bg-primary text-white leading-relaxed", text);
  const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  wrap.append(bubble, el("span", "text-[10px] text-slate-500 font-mono", `${timeStr} • You`));
  container.appendChild(wrap);
  container.scrollTop = container.scrollHeight;
}

function buildCopySummaryBar(s) {
  const copyBar = el("div", "p-2 rounded bg-surface-container-lowest border border-outline-variant/60 text-[11px] text-teal-900 flex items-center justify-between gap-2");
  const copyStatus = el("span", "font-mono text-[10px] text-slate-600", "Copy structured summary");
  const copyBtn = el("button", "text-slate-500 hover:text-slate-900 p-1 rounded focus-visible:ring-2 focus-visible:ring-primary flex items-center gap-1");
  copyBtn.type = "button";
  copyBtn.title = "Copy assistant response";
  copyBtn.setAttribute("aria-label", "Copy assistant response");

  const copyIcon = el("span", "material-symbols-outlined text-sm", "content_copy");
  copyIcon.setAttribute("aria-hidden", "true");
  copyBtn.appendChild(copyIcon);

  const plainTextToCopy = [
    `Direct Answer: ${s.directAnswer || ""}`,
    `Recommendation: ${s.recommendation || ""}`,
    `Reasoning: ${s.reasoning || ""}`,
    `Data Used: ${s.relevantDataUsed || ""}`,
    `Limitations: ${s.limitations || ""}`
  ].join("\n");

  copyBtn.addEventListener("click", async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error("Clipboard API unavailable");
      await navigator.clipboard.writeText(plainTextToCopy);
      copyIcon.textContent = "check";
      copyStatus.textContent = "Copied!";
    } catch {
      copyStatus.textContent = "Copy blocked by browser permissions";
    } finally {
      setTimeout(() => {
        copyIcon.textContent = "content_copy";
        copyStatus.textContent = "Copy structured summary";
      }, 1800);
    }
  });

  copyBar.append(copyStatus, copyBtn);
  return copyBar;
}

function buildAssistantHeader(responsePayload, cautionLevel, isFallback) {
  const head = el("div", "flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono");
  const modeCls = isFallback ? "bg-amber-100 text-amber-900" : "bg-teal-100 text-teal-900";
  const modeLabel = isFallback ? "Rule-Based Fallback (Gemini Unavailable)" : `Gemini AI (${responsePayload.model || "configured"})`;
  head.append(
    el("span", `font-bold uppercase px-1.5 py-0.5 rounded ${modeCls}`, modeLabel),
    el("span", "text-slate-600 uppercase font-semibold", `Caution: ${cautionLevel}`)
  );
  return head;
}

function appendStructuredSections(card, s) {
  const sourcesText = Array.isArray(s.sources) && s.sources.length ? s.sources.join(" • ") : "";
  for (const [title, body] of [
    ["Direct Answer", s.directAnswer],
    ["Recommendation", s.recommendation],
    ["Reasoning", s.reasoning],
    ["Data Used", s.relevantDataUsed],
    ["Limitations", s.limitations],
    ["Sources", sourcesText]
  ]) {
    if (!body) continue;
    const p = el("p", "text-xs leading-relaxed text-slate-800");
    p.append(el("strong", "text-slate-900", `${title}: `), document.createTextNode(body));
    card.appendChild(p);
  }
}

export function appendAssistantChatBubble(container, responsePayload) {
  const payload = responsePayload || {};
  const s = payload.structured || {};
  const isFallback = Boolean(payload.isFallback);
  const borderMap = { high: "border-error", low: "border-emerald-600" };
  const borderClass = borderMap[s.cautionLevel] || "border-teal-600";

  const card = el(
    "div",
    `max-w-[98%] p-3.5 rounded-xl rounded-tl-xs bg-surface-container-low text-slate-800 leading-relaxed border-l-4 ${borderClass} space-y-2`
  );
  card.appendChild(buildAssistantHeader(payload, s.cautionLevel || "moderate", isFallback));
  if (isFallback && payload.fallbackReason) {
    card.appendChild(el("div", "text-[10px] text-amber-900 font-mono", payload.fallbackReason));
  }

  appendStructuredSections(card, s);
  if (s.medicalDisclaimer) card.appendChild(el("p", "text-[10px] text-slate-600 italic", s.medicalDisclaimer));
  card.appendChild(buildCopySummaryBar(s));

  const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const footerText = `${timeStr} • ${isFallback ? "Deterministic Fallback" : "Gemini Structured Output"}`;
  const wrap = el("div", "flex flex-col items-start gap-1");
  wrap.append(card, el("span", "text-[10px] text-slate-500 font-mono ml-1", footerText));
  container.appendChild(wrap);
  container.scrollTop = container.scrollHeight;
}
