// ============================================================
// KUAGI AI — OLLAMA (LOCAL) CLIENT
// ============================================================
// Talks to a model running locally via Ollama instead of a cloud
// API. No API key, no internet dependency — but requires Ollama
// to be installed and running on this computer.
//
// Setup:
//   1. Install from https://ollama.com
//   2. Run: ollama pull llama3.2:3b   (~2GB, fits 16GB RAM machines)
//   3. Ollama runs a local server automatically after install.
// ============================================================

class OllamaError extends Error {
  constructor(message, kind) {
    super(message);
    this.kind = kind; // "not_running" | "model_missing" | "empty" | "unknown"
  }
}

/**
 * Sends a single-turn prompt to a local Ollama model and returns
 * the text response.
 */
async function askOllama(promptText) {
  if (!promptText || !promptText.trim()) {
    throw new OllamaError("Question is empty.", "empty");
  }

  let response;
  try {
    response = await fetch(OLLAMA_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt: promptText,
        stream: false,
        options: { num_predict: 700 },
      }),
    });
  } catch (networkErr) {
    throw new OllamaError(
      `Could not reach Ollama at ${OLLAMA_ENDPOINT}. Is Ollama installed and running? ` +
        `Open a terminal and run "ollama serve", or open the Ollama desktop app, then try again.`,
      "not_running"
    );
  }

  if (!response.ok) {
    let detail = "";
    try {
      const errJson = await response.json();
      detail = errJson?.error || "";
    } catch (_) { /* ignore */ }

    if (/model.*not found/i.test(detail)) {
      throw new OllamaError(
        `Model "${OLLAMA_MODEL}" isn't installed locally yet. Run: ollama pull ${OLLAMA_MODEL}`,
        "model_missing"
      );
    }
    throw new OllamaError(`Ollama error (${response.status}). ${detail}`, "unknown");
  }

  const data = await response.json();
  const text = (data?.response || "").trim();

  if (!text) {
    throw new OllamaError("Ollama returned an empty response. Try rephrasing the question.", "empty");
  }

  return text;
}

/**
 * Quick reachability check (used by the UI to show a status pill)
 * — does NOT throw, just returns true/false.
 */
async function isOllamaReachable() {
  try {
    const res = await fetch(OLLAMA_ENDPOINT.replace("/api/generate", "/api/tags"), {
      method: "GET",
    });
    return res.ok;
  } catch (_) {
    return false;
  }
}
