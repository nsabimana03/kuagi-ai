// ============================================================
// KUAGI AI — APPLICATION LOGIC
// ============================================================
// Wires together: CSV loading, the understanding engine, the
// AI provider (Gemini or local Ollama), and the chat UI. This is
// the only file that touches the DOM.
//
// PERFORMANCE: locationNames, vocabulary, and kuagiIndices are all
// built ONCE, right after the CSV finishes loading (see
// initialize()), and reused for every question afterwards. This
// keeps per-question work fast and roughly constant-time even as
// the dataset grows from a handful of rows to many thousands.
// ============================================================

const chatWindow = document.getElementById("chatWindow");
const chatForm = document.getElementById("chatForm");
const chatInput = document.getElementById("chatInput");
const sendBtn = document.getElementById("sendBtn");
const dataStatusEl = document.getElementById("dataStatus");
const apiStatusEl = document.getElementById("apiStatus");
const suggestedQuestionsEl = document.getElementById("suggestedQuestions");
const providerSelectEl = document.getElementById("providerSelect");
const sidebarEl = document.getElementById("sidebar");
const sidebarToggleEl = document.getElementById("sidebarToggle");
const sidebarCloseEl = document.getElementById("sidebarClose");
const sidebarBackdropEl = document.getElementById("sidebarBackdrop");
const miniStatusEl = document.getElementById("miniStatus");

let kuagiRecords = [];
let dataReady = false;
let currentProvider = AI_PROVIDER_DEFAULT;

// Precomputed once after load — see initialize().
let cachedLocationNames = null;
let cachedVocabulary = null;
let cachedIndices = null;

const DEFAULT_SUGGESTIONS = [
  "Which areas have critical accessibility gaps?",
  "Why is Kigarama classified as critical?",
  "Which district needs urgent intervention?",
  "Compare accessibility between sectors.",
  "What infrastructure should be improved first?",
];

// ---------- UI helpers ----------

function scrollToBottom() {
  chatWindow.scrollTop = chatWindow.scrollHeight;
}

function addMessage(text, role) {
  const bubble = document.createElement("div");
  bubble.className = `msg ${role}`;

  if (role === "ai") {
    bubble.innerHTML = formatAiResponse(text);
  } else {
    bubble.textContent = text;
  }

  chatWindow.appendChild(bubble);
  scrollToBottom();
  return bubble;
}

/** Bolds the Finding / Evidence / Explanation / Recommendation labels,
 *  and normalizes cases where the model wrapped them in markdown
 *  asterisks (e.g. "**Finding:**") instead of plain text. */
function formatAiResponse(text) {
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // Normalize "**Finding:**", "**Finding**:", "Finding**:" etc. down to
  // a plain "Finding:" before applying the label styling below.
  const normalized = escaped.replace(
    /\*{1,2}(Finding|Evidence|Explanation|Recommendation)\*{0,2}:\*{0,2}/gm,
    "$1:"
  );

  // Style the (now-normalized) section labels.
  const labeled = normalized.replace(
    /^(Finding:|Evidence:|Explanation:|Recommendation:)/gm,
    '<span class="section-label">$1</span>'
  );

  // Any remaining stray markdown bold markers elsewhere in the text
  // (the model sometimes bolds a stat mid-sentence) render as plain text
  // instead of literal asterisks, since this view isn't a markdown renderer.
  return labeled.replace(/\*\*(.+?)\*\*/g, "$1");
}

function showTyping() {
  const el = document.createElement("div");
  el.className = "typing";
  el.id = "typingIndicator";
  el.innerHTML = "<span></span><span></span><span></span>";
  chatWindow.appendChild(el);
  scrollToBottom();
}

function hideTyping() {
  const el = document.getElementById("typingIndicator");
  if (el) el.remove();
}

function setStatus(el, text, kind) {
  el.textContent = text;
  el.className = `status-pill status-${kind}`;
  if (el === dataStatusEl || el === apiStatusEl) refreshCombinedMiniStatus();
}

/** Rolls the two detailed sidebar status pills into one compact
 *  header indicator (dot + short label) for narrow/embedded layouts. */
function refreshCombinedMiniStatus() {
  const kindOf = (el) => (el.className.includes("error") ? "error" : el.className.includes("loading") ? "loading" : "ok");
  const dataKind = kindOf(dataStatusEl);
  const apiKind = kindOf(apiStatusEl);

  let kind = "ok";
  if (dataKind === "error" || apiKind === "error") kind = "error";
  else if (dataKind === "loading" || apiKind === "loading") kind = "loading";

  const label = kind === "ok" ? "Ready" : kind === "loading" ? "Loading…" : "Needs attention";
  updateMiniStatus(kind, label);
}

// ---------- Responsive drawer (dashboard-panel / phone) ----------

function openSidebar() {
  sidebarEl.classList.add("open");
  sidebarBackdropEl.classList.add("open");
  sidebarToggleEl.setAttribute("aria-expanded", "true");
}
function closeSidebar() {
  sidebarEl.classList.remove("open");
  sidebarBackdropEl.classList.remove("open");
  sidebarToggleEl.setAttribute("aria-expanded", "false");
}
sidebarToggleEl.addEventListener("click", openSidebar);
sidebarCloseEl.addEventListener("click", closeSidebar);
sidebarBackdropEl.addEventListener("click", closeSidebar);

/** Compact status dot + label shown in the header when the drawer is collapsed. */
function updateMiniStatus(kind, label) {
  miniStatusEl.className = `mini-status status-${kind}`;
  miniStatusEl.innerHTML = `<span class="dot"></span><span>${label}</span>`;
}

function renderSuggestions() {
  suggestedQuestionsEl.innerHTML = "";
  DEFAULT_SUGGESTIONS.forEach((q) => {
    const chip = document.createElement("button");
    chip.type = "button";
    chip.className = "suggestion-chip";
    chip.textContent = q;
    chip.addEventListener("click", () => {
      chatInput.value = q;
      chatForm.requestSubmit();
      if (window.innerWidth <= 860) closeSidebar();
    });
    suggestedQuestionsEl.appendChild(chip);
  });
}

// ---------- Provider handling ----------

/** Unified call — routes to Gemini or Ollama based on currentProvider. */
async function askAI(promptText) {
  if (currentProvider === "ollama") return askOllama(promptText);
  return askGemini(promptText);
}

async function refreshProviderStatus() {
  if (currentProvider === "gemini") {
    if (!GEMINI_API_KEY || GEMINI_API_KEY === "YOUR_API_KEY") {
      setStatus(apiStatusEl, "Gemini key not set", "error");
    } else {
      setStatus(apiStatusEl, "Gemini key configured", "ok");
    }
  } else {
    setStatus(apiStatusEl, "Checking Ollama…", "loading");
    const reachable = await isOllamaReachable();
    setStatus(
      apiStatusEl,
      reachable ? `Ollama running (${OLLAMA_MODEL})` : "Ollama not reachable",
      reachable ? "ok" : "error"
    );
  }
}

providerSelectEl.addEventListener("change", async (e) => {
  currentProvider = e.target.value;
  await refreshProviderStatus();
  addMessage(
    `Switched to ${currentProvider === "gemini" ? "Gemini (cloud)" : `Ollama (local, ${OLLAMA_MODEL})`}. Ask a question to try it.`,
    "system"
  );
});

// ---------- Core flow ----------

async function initialize() {
  renderSuggestions();
  providerSelectEl.value = currentProvider;
  await refreshProviderStatus();

  try {
    setStatus(dataStatusEl, "Loading dataset…", "loading");
    const loadStart = performance.now();

    kuagiRecords = await loadKuagiData(KUAGI_CSV_PATH);

    // Build all lookup caches once, right after load — this is what
    // keeps every subsequent question fast regardless of dataset size.
    cachedLocationNames = extractUniqueLocationNames(kuagiRecords);
    cachedVocabulary = buildVocabulary(cachedLocationNames);
    cachedIndices = buildKuagiIndices(kuagiRecords);

    const loadMs = Math.round(performance.now() - loadStart);
    dataReady = true;
    setStatus(dataStatusEl, `${kuagiRecords.length} rows loaded (${loadMs}ms)`, "ok");
    addMessage(
      `KUAGI AI is ready. Loaded ${kuagiRecords.length} grid-cell records from ${KUAGI_CSV_PATH} in ${loadMs}ms, ` +
        `across ${cachedLocationNames.sectorNames.length} sectors and ${cachedLocationNames.districtNames.length} districts. ` +
        `Ask a question below, or tap a suggestion on the left.`,
      "system"
    );
  } catch (err) {
    dataReady = false;
    setStatus(dataStatusEl, "Dataset failed to load", "error");
    addMessage(
      `Could not load the dataset: ${err.message}\n\nIf you opened this file directly in a browser (file://), start a local server instead — see README.md.`,
      "error"
    );
  }
}

async function handleSubmit(event) {
  event.preventDefault();
  const question = chatInput.value.trim();
  if (!question) return;

  addMessage(question, "user");
  chatInput.value = "";
  sendBtn.disabled = true;

  if (!dataReady) {
    addMessage(
      "The KUAGI dataset hasn't loaded yet, so I can't ground an answer in real data. Please fix the dataset issue above and reload the page.",
      "error"
    );
    sendBtn.disabled = false;
    return;
  }

  const understanding = understandQuestion(question, kuagiRecords, cachedLocationNames, cachedVocabulary);
  const prompt = buildGeminiPrompt(question, kuagiRecords, understanding, cachedIndices);

  showTyping();
  try {
    const answer = await askAI(prompt);
    hideTyping();
    addMessage(answer, "ai");
  } catch (err) {
    hideTyping();
    addMessage(err.message || `Something went wrong talking to ${currentProvider}.`, "error");
  } finally {
    sendBtn.disabled = false;
    chatInput.focus();
  }
}

chatForm.addEventListener("submit", handleSubmit);

// Scripts are loaded at the end of <body>, so the DOM is already
// parsed by the time this file runs — call initialize() directly
// rather than waiting for a DOMContentLoaded event that may have
// already fired.
initialize();
