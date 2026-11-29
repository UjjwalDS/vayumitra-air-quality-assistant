/**
 * AI Assistant Chat Session Controller
 */

import { askVayuMitraAssistant } from "./api.js";
import { el, setText } from "./domUtils.js";
import { appendAssistantChatBubble, appendUserChatBubble } from "./renderChat.js";

/**
 * Resets the assistant chat feed with an honest Gemini/Fallback status card.
 */
export function resetChatSession(state) {
  state.chatHistory = [];
  state.lastFailedQuestion = null;
  const container = document.getElementById("chat-messages-container");
  if (!container) return;
  container.replaceChildren();

  const box = el("div", "max-w-[98%] p-3.5 rounded-xl rounded-tl-xs bg-surface-container-low text-slate-800 leading-relaxed border-l-4 border-teal-600 space-y-1.5");
  const modeMsg = state.geminiConfigured
    ? `Ready • Gemini AI (${state.geminiModel})`
    : "Ready • Rule-Based Fallback Mode (Set GEMINI_API_KEY in .env)";
  box.append(
    el("div", "text-[10px] font-mono text-teal-800 font-bold uppercase", modeMsg),
    el("p", "text-xs text-slate-700", "Ask about outdoor timing, ventilation, N95 masks, indoor HEPA practices, or RWA steps. Answers strictly reference active environmental context and disclose caveats.")
  );
  const welcomeWrap = el("div", "flex flex-col items-start gap-1");
  welcomeWrap.appendChild(box);
  container.appendChild(welcomeWrap);
}

function setChatLoadingUi(state, isLoading) {
  const statusBar = document.getElementById("chat-status-bar");
  const retryBtn = document.getElementById("chat-retry-btn");
  const submitBtn = document.getElementById("chat-submit-btn");

  if (submitBtn) submitBtn.disabled = isLoading;
  if (isLoading) {
    retryBtn?.classList.add("hidden");
    statusBar?.classList.remove("hidden");
    setText("chat-status-text", state.geminiConfigured ? "Generating grounded guidance via Gemini..." : "Generating rule-based guidance...");
  }
}

/**
 * Submits a user question to `/api/assistant` with grounded state context.
 */
export async function submitChatQuestion(state, questionText) {
  const trimmed = (questionText || "").trim();
  const container = document.getElementById("chat-messages-container");
  if (!trimmed || !container) return;

  appendUserChatBubble(container, trimmed);
  state.lastFailedQuestion = null;
  setChatLoadingUi(state, true);

  try {
    const response = await askVayuMitraAssistant({
      question: trimmed,
      persona: state.persona,
      hasHepaFilter: state.hasHepaFilter,
      plannedActivity: state.plannedActivity,
      history: state.chatHistory,
      environmentalContext: state.envData || {}
    });
    appendAssistantChatBubble(container, response);
    const structured = response.structured || {};
    state.chatHistory.push({ role: "user", text: trimmed }, { role: "model", text: structured.directAnswer || "" });
    document.getElementById("chat-status-bar")?.classList.add("hidden");
  } catch (err) {
    state.lastFailedQuestion = trimmed;
    document.getElementById("chat-status-bar")?.classList.remove("hidden");
    setText("chat-status-text", err.message || "Unable to reach assistant endpoint.");
    document.getElementById("chat-retry-btn")?.classList.remove("hidden");
  } finally {
    setChatLoadingUi(state, false);
  }
}
