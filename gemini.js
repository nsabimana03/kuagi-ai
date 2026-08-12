// ============================================================
// KUAGI AI — GEMINI API CLIENT
// ============================================================
// Thin wrapper around the Gemini generateContent REST endpoint.
// No backend/server required — calls go directly from the browser
// using the API key in config.js.
//
// Tries each model in GEMINI_MODEL_FALLBACKS in order, moving to
// the next one only when a model is unavailable (404 "no longer
// available"). Other errors (bad key, quota, network) fail fast
// instead of retrying, since retrying won't help.
// ============================================================

class GeminiError extends Error {
  constructor(message, kind) {
    super(message);
    this.kind = kind; // "auth" | "quota" | "network" | "empty" | "unknown"
  }
}

async function callGeminiModel(model, promptText) {
  const url = `${geminiEndpointFor(model)}?key=${encodeURIComponent(GEMINI_API_KEY)}`;

  const body = {
    contents: [{ role: "user", parts: [{ text: promptText }] }],
    generationConfig: { maxOutputTokens: 1400 },
  };

  let response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch (networkErr) {
    throw new GeminiError(
      "Network error — could not reach the Gemini API. Check your internet connection.",
      "network"
    );
  }

  if (!response.ok) {
    let detail = "";
    let isModelUnavailable = false;
    try {
      const errJson = await response.json();
      detail = errJson?.error?.message || "";
      isModelUnavailable =
        response.status === 404 && /no longer available/i.test(detail);
    } catch (_) { /* ignore parse failure */ }

    if (isModelUnavailable) {
      const err = new GeminiError(`Model "${model}" is unavailable. ${detail}`, "model_unavailable");
      err.model = model;
      throw err;
    }
    if (response.status === 401 || response.status === 403) {
      throw new GeminiError(
        `Gemini rejected the request (${response.status}). Check that your API key in config.js is valid. ${detail}`,
        "auth"
      );
    }
    if (response.status === 429) {
      throw new GeminiError(
        "Gemini quota/rate limit exceeded. Wait a moment and try again, or check your API quota in Google AI Studio.",
        "quota"
      );
    }
    throw new GeminiError(`Gemini API error (${response.status}). ${detail}`, "unknown");
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text).join("") || "";

  if (!text.trim()) {
    throw new GeminiError(
      "Gemini returned an empty response. This can happen if the question was blocked by safety filters — try rephrasing.",
      "empty"
    );
  }

  return text.trim();
}

/**
 * Sends a single-turn prompt to Gemini, trying each model in
 * GEMINI_MODEL_FALLBACKS until one works.
 */
async function askGemini(promptText) {
  if (!GEMINI_API_KEY || GEMINI_API_KEY === "YOUR_API_KEY") {
    throw new GeminiError(
      "No Gemini API key configured. Add your key to config.js (GEMINI_API_KEY), or switch the provider to Ollama in the sidebar.",
      "auth"
    );
  }
  if (!promptText || !promptText.trim()) {
    throw new GeminiError("Question is empty.", "empty");
  }

  let lastError = null;
  for (const model of GEMINI_MODEL_FALLBACKS) {
    try {
      return await callGeminiModel(model, promptText);
    } catch (err) {
      if (err instanceof GeminiError && err.kind === "model_unavailable") {
        lastError = err;
        continue; // try the next model in the list
      }
      throw err; // auth/quota/network/empty — no point trying other models
    }
  }

  throw new GeminiError(
    `All configured Gemini models are unavailable. Last error: ${lastError?.message || "unknown"}. ` +
      `Check https://ai.google.dev/gemini-api/docs/changelog for the current model name and update GEMINI_MODEL_FALLBACKS in config.js.`,
    "model_unavailable"
  );
}
