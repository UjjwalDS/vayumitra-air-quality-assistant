/**
 * Checklist readiness scoring and structured AI chat bubble renderers.
 */

import { el } from "./domUtils.js";

/**
 * Renders the 5-item household defense checklist and binds toggle listeners.
 */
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

    const statusSub = el(
      "span",
      `text-[10px] font-mono ${checkbox.checked ? "text-teal-700 font-semibold" : "text-slate-500"}`,
      checkbox.checked ? `+${item.weight} pts (Completed)` : `+${item.weight} pts pending`
    );
    textCol.appendChild(statusSub);

    checkbox.addEventListener("change", () => {
      statusSub.textContent = checkbox.checked ? `+${item.weight} pts (Completed)` : `+${item.weight} pts pending`;
      statusSub.className = `text-[10px] font-mono ${checkbox.checked ? "text-teal-700 font-semibold" : "text-slate-500"}`;
      onToggle(item.id, checkbox.checked);
    });

    label.append(checkbox, textCol);
    container.appendChild(label);
  }

  updateChecklistScoreDisplay(items, checkedIds);
}

/**
 * Updates the readiness progress bar, ARIA value, and completion status text.
 */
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

  const display = document.getElementById("defense-score-display");
  const bar = document.getElementById("defense-progress-bar");
  const roleEl = document.getElementById("defense-progress-role");
  const statusText = document.getElementById("defense-status-text");
  const pendingText = document.getElementById("defense-pending-text");

  if (display) display.textContent = `${score} / 100`;
  if (bar) bar.style.width = `${score}%`;
  if (roleEl) roleEl.setAttribute("aria-valuenow", String(score));

  if (pendingText) {
    pendingText.textContent =
      pendingCount === 0
        ? "All household actions completed"
        : `${pendingCount} action${pendingCount > 1 ? "s" : ""} remaining`;
  }

  if (statusText) {
    statusText.replaceChildren();
    statusText.appendChild(document.createTextNode("Status: "));
    const strong = el(
      "strong",
      score === 100
        ? "text-emerald-700 font-semibold"
        : score >= 60
          ? "text-teal-700 font-semibold"
          : "text-amber-700 font-semibold",
      score === 100 ? "Checklist Complete" : score >= 60 ? "In Progress" : "Needs Attention"
    );
    statusText.appendChild(strong);
  }

  return { score, pendingCount, total: items.length };
}

/**
 * Appends a right-aligned user question bubble to the chat feed.
 */
export function appendUserChatBubble(container, text) {
  const wrap = el("div", "flex flex-col items-end gap-1");
  const bubble = el("div", "max-w-[88%] p-3 rounded-xl rounded-tr-xs bg-primary text-white leading-relaxed", text);
  const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  wrap.append(bubble, el("span", "text-[10px] text-slate-500 font-mono", `${timeStr} • You`));
  container.appendChild(wrap);
  container.scrollTop = container.scrollHeight;
}

/**
 * Appends a structured assistant response card (Gemini AI or deterministic fallback)
 * with copy-to-clipboard support and caution badges.
 */
export function appendAssistantChatBubble(container, responsePayload) {
  const s = responsePayload?.structured || {};
  const isFallback = Boolean(responsePayload?.isFallback);

  const wrap = el("div", "flex flex-col items-start gap-1");
  const borderClass =
    s.cautionLevel === "high" ? "border-error" : s.cautionLevel === "low" ? "border-emerald-600" : "border-teal-600";

  const card = el(
    "div",
    `max-w-[98%] p-3.5 rounded-xl rounded-tl-xs bg-surface-container-low text-slate-800 leading-relaxed border-l-4 ${borderClass} space-y-2`
  );

  // Header badges
  const head = el("div", "flex flex-wrap items-center justify-between gap-1 text-[10px] font-mono");
  const modeBadge = el(
    "span",
    `font-bold uppercase px-1.5 py-0.5 rounded ${isFallback ? "bg-amber-100 text-amber-900" : "bg-teal-100 text-teal-900"}`,
    isFallback ? "Rule-Based Fallback (Gemini Unavailable)" : `Gemini AI (${responsePayload.model || "configured"})`
  );
  const cautionBadge = el("span", "text-slate-600 uppercase font-semibold", `Caution: ${s.cautionLevel || "moderate"}`);
  head.append(modeBadge, cautionBadge);
  card.appendChild(head);

  if (isFallback && responsePayload.fallbackReason) {
    card.appendChild(el("div", "text-[10px] text-amber-900 font-mono", responsePayload.fallbackReason));
  }

  const addSection = (title, body) => {
    if (!body) return;
    const p = el("p", "text-xs leading-relaxed text-slate-800");
    p.append(el("strong", "text-slate-900", `${title}: `), document.createTextNode(body));
    card.appendChild(p);
  };

  addSection("Direct Answer", s.directAnswer);
  addSection("Recommendation", s.recommendation);
  addSection("Reasoning", s.reasoning);
  addSection("Data Used", s.relevantDataUsed);
  addSection("Limitations", s.limitations);

  if (Array.isArray(s.sources) && s.sources.length > 0) {
    addSection("Sources", s.sources.join(" • "));
  }
  if (s.medicalDisclaimer) {
    card.appendChild(el("p", "text-[10px] text-slate-600 italic", s.medicalDisclaimer));
  }

  const copyBar = el(
    "div",
    "p-2 rounded bg-surface-container-lowest border border-outline-variant/60 text-[11px] text-teal-900 flex items-center justify-between gap-2"
  );
  const copyStatus = el("span", "font-mono text-[10px] text-slate-600", "Copy structured summary");
  const copyBtn = el(
    "button",
    "text-slate-500 hover:text-slate-900 p-1 rounded focus-visible:ring-2 focus-visible:ring-primary flex items-center gap-1"
  );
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
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard API unavailable");
      }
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
  card.appendChild(copyBar);

  const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  wrap.append(
    card,
    el(
      "span",
      "text-[10px] text-slate-500 font-mono ml-1",
      `${timeStr} • ${isFallback ? "Deterministic Fallback" : "Gemini Structured Output"}`
    )
  );
  container.appendChild(wrap);
  container.scrollTop = container.scrollHeight;
}
