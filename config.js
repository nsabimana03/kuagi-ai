// ============================================================
// KUAGI AI — CONFIGURATION
// ============================================================
// This app supports TWO interchangeable AI providers:
//
//   "gemini" — Google's cloud API. Best answer quality, needs an
//              API key and internet access.
//   "ollama" — a model running locally on your own computer via
//              Ollama (https://ollama.com). No API key, works
//              offline, but slower and less capable on modest
//              hardware (CPU-only, 16GB RAM class machines).
//
// Switch providers live from the dropdown in the sidebar, or set
// the default below.
// ============================================================

const AI_PROVIDER_DEFAULT = "gemini"; // "gemini" | "ollama"

// ---------- Gemini settings ----------
// Get a free key from https://aistudio.google.com/app/apikey
const GEMINI_API_KEY = "AQ.Ab8RN6LOa76MswyfeQ8xv3g66BZvgqaCww_CdHQ4JLC-Pn9uxg";

// Tried in order. Google periodically retires model IDs ahead of
// their official shutdown date for NEW API keys specifically — if
// the first model 404s as "no longer available to new users",
// gemini.js automatically falls back to the next one in this list.
// If all of these eventually stop working, check
// https://ai.google.dev/gemini-api/docs/changelog for the current
// model name and add it to the front of this list.
const GEMINI_MODEL_FALLBACKS = [
  "gemini-3.6-flash",
  "gemini-3.5-flash-lite",
  "gemini-2.5-flash",
];

function geminiEndpointFor(model) {
  return `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
}

// ---------- Ollama (local) settings ----------
// 1. Install Ollama from https://ollama.com
// 2. Run: ollama pull llama3.2:3b   (or another small model)
// 3. Make sure Ollama is running (it starts automatically on
//    install, or run `ollama serve`)
const OLLAMA_ENDPOINT = "http://localhost:11434/api/generate";
const OLLAMA_MODEL = "llama3.2:3b";

// ---------- Dataset ----------
const KUAGI_CSV_PATH = "kuagi_data.csv";
