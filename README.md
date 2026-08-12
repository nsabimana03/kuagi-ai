# KUAGI AI Accessibility Intelligence Assistant

An AI-powered chat assistant that analyzes **Kigali Urban Accessibility Gap Index (KUAGI)** data
using Google Gemini. It behaves like a GIS urban-planning expert: it reads your KUAGI CSV export,
understands what every field means, tolerates typos and incomplete questions, and always answers
using the dataset you give it — never invented data.

Built for **Map<>kathon 2026** (OSM Dashboard or Analysis track) as a companion tool to the
KUAGI AI Accessibility Gap Explorer dashboard.

---

## 1. Project Description

This is a pure front-end app — plain **HTML, CSS, and JavaScript**, no backend, no build step.
It runs entirely in the browser and calls the Gemini API directly.

Pipeline for each question you ask:

1. **`csv_reader.js`** loads `kuagi_data.csv` and converts every row into a JSON object.
2. **`ai_engine.js`** corrects likely spelling mistakes, detects your intent (e.g. "find critical
   areas", "compare sectors"), and pulls out any sector/district names you mentioned.
3. **`kuagi_context.js`** builds a tightly-scoped prompt: the data dictionary + only the relevant
   rows for your question (not the whole file), plus strict instructions to never invent data.
4. **`gemini.js`** / **`ollama.js`** send that prompt to whichever AI provider is selected in the
   sidebar and return the answer.
5. **`app.js`** renders the conversation in a ChatGPT-style interface, formatting the response into
   **Finding / Evidence / Explanation / Recommendation** sections.

---

## 2. Folder Structure

```
KUAGI_GEMINI_AI_ACCESSIBILITY_ASSISTANT/
│
├── index.html            Chat UI shell
├── style.css              Styling (KUAGI brand palette, mobile responsive)
├── app.js                 Wires everything together, owns the DOM
├── config.js               Gemini API key + model settings
├── gemini.js               Gemini REST API client + model fallback + error handling
├── ollama.js                Local Ollama API client (no API key, runs offline)
├── csv_reader.js           CSV → JSON loader/parser
├── ai_engine.js             Spelling correction + intent detection
├── data_dictionary.js       Plain-language meaning of every CSV field
├── kuagi_context.js         Builds the grounded prompt sent to Gemini
├── kuagi_data.csv            Sample KUAGI dataset (replace with your real export)
├── README.md                 This file
└── sample_questions.md       Example questions to try
```

---

## 3. Installation Steps

No `npm install`, no build tools — just files.

1. Download / clone this folder.
2. (Optional but recommended) Replace `kuagi_data.csv` with your real KUAGI dashboard export,
   keeping the same column headers.
3. Add your Gemini API key (see next section).
4. Run it locally with a simple static server (see **How to Run** below).

---

## 4. Two AI Providers — Gemini or Local (Ollama)

This app can answer your questions using either:

- **Gemini (cloud)** — best answer quality, needs an API key and internet.
- **Ollama (local)** — runs a model on your own computer, no API key, works offline. Slower on
  CPU-only machines, and the answers are less capable than Gemini's, but it never breaks due to
  Google changing or retiring a model.

Switch between them anytime from the **AI Provider** dropdown in the sidebar — no code changes
needed to switch, though each provider needs its own one-time setup below.

### 4a. Setting up Gemini

1. Get a free key from **[Google AI Studio](https://aistudio.google.com/app/apikey)**.
2. Open `config.js` and replace:
   ```js
   const GEMINI_API_KEY = "YOUR_API_KEY";
   ```
   with your real key.

Google periodically retires older Gemini model names for **new** API keys ahead of the model's
official shutdown date. If you see an error like *"this model is no longer available to new
users"*, the app automatically retries the next model listed in `GEMINI_MODEL_FALLBACKS` inside
`config.js`. If every model in that list eventually stops working, check
[the Gemini API changelog](https://ai.google.dev/gemini-api/docs/changelog) for the current model
name and add it to the top of the list.

**Security note:** this app calls Gemini directly from the browser, so the key is visible to
anyone who views your page source. That's fine for local use and hackathon demos. If you publish
this on GitHub Pages, restrict the key (HTTP referrer restriction) in Google AI Studio / Google
Cloud Console, and never commit a key you care about to a public repo.

### 4b. Setting up Ollama (local, no API key)

1. Install Ollama from **[ollama.com](https://ollama.com)** (Windows, Mac, Linux).
2. Open a terminal and download a small model:
   ```bash
   ollama pull llama3.2:3b
   ```
   This is about a 2GB download and runs comfortably on a CPU-only machine with 16GB RAM. If you
   have more RAM or a GPU, larger models (e.g. `llama3.1:8b`, `gemma2:9b`) will give noticeably
   better answers.
3. Ollama runs a local server automatically after install (usually at `http://localhost:11434`).
   If it's not running, start it with:
   ```bash
   ollama serve
   ```
4. In the app's sidebar, switch **AI Provider** to "Ollama (local, no key)". The status pill
   should show "Ollama running (llama3.2:3b)".

If you switch to a different model, update `OLLAMA_MODEL` in `config.js` to match (must be exactly
what `ollama list` shows).

**Trade-offs to expect with Ollama on modest hardware:** responses take roughly 10–30 seconds
instead of Gemini's 1–3 seconds, and a 3B model reasons less reliably than Gemini — it's more
likely to miss instructions or format answers inconsistently. It's still genuinely useful for
offline testing or demoing without depending on an internet connection.

---

## 5. How to Run

Browsers block `fetch()` of local files opened as `file://…`, so `kuagi_data.csv` won't load if
you just double-click `index.html`. Use a tiny local server instead:

**Option A — Python (built into most systems):**
```bash
cd KUAGI_GEMINI_AI_ACCESSIBILITY_ASSISTANT
python3 -m http.server 8000
```
Then open **http://localhost:8000** in your browser.

**Option B — Node.js:**
```bash
npx serve .
```

**Option C — VS Code:** install the "Live Server" extension, right-click `index.html`, and choose
**Open with Live Server**.

**Option D — GitHub Pages:** push this folder to a GitHub repo, enable Pages in the repo settings,
and it will work directly — GitHub Pages serves over HTTPS, so the CSV loads normally.

---

## 6. Embedding This as a Panel in Your ArcGIS Dashboard

This app is responsive and works in three contexts without any code changes:

- **Standalone desktop** — full sidebar always visible (what you've been testing locally).
- **Standalone phone** — sidebar becomes a slide-out drawer, opened via the ☰ button in the header.
- **Embedded as a narrow panel** (e.g. inside your KUAGI ArcGIS Dashboard, next to the map and pie
  chart) — same drawer behavior as phone, automatically triggered by the panel's width rather than
  the device type. A compact status dot + label in the header ("Ready" / "Loading…" / "Needs
  attention") lets you glance at provider/data status without opening the drawer.

To actually embed it in your ArcGIS Dashboard:

1. **Host the app somewhere with a public URL** — ArcGIS Dashboard's Embedded Content element loads
   an iframe, which needs a real URL, not a local file. The easiest option is **GitHub Pages**:
   push this folder to a GitHub repo, enable Pages in the repo settings, and you'll get a URL like
   `https://yourusername.github.io/your-repo/`.
2. In ArcGIS Dashboard (edit mode), add a new **Embedded Content** element to your layout, in the
   spot next to your map/chart.
3. Paste your GitHub Pages URL into it.
4. Resize the element to whatever width fits your layout — the app will automatically switch to
   the compact drawer mode once the panel drops below ~860px wide.

**Reminder on the API key:** since `config.js` is a public file on GitHub Pages, don't put a key you
care about in it directly. Either restrict the key by HTTP referrer (your GitHub Pages domain) in
Google AI Studio, or default the embedded version to the Ollama/local provider if you don't want a
key exposed publicly at all.

---

## 7. Example Questions

See `sample_questions.md` for a longer list. Quick examples:

- "Which areas have critical accessibility gaps?"
- "Why is Kigarama classified as critical?"
- "Which district needs urgent intervention?"
- "Compare accessibility between sectors."
- "whch secter hav higest accesbility problm" *(the assistant corrects typos automatically)*

---

## 8. Dataset Explanation

`kuagi_data.csv` is a grid-cell-level export (500m × 500m cells) of the KUAGI accessibility model,
using the real field names as exported from the source GIS layer (Esri Shapefile/GDB, truncated to
10 characters). Each row is one grid cell with counts of nearby services, gap scores per category,
an overall `KUAGI_Scor` (KUAGI_Score), and a `Gap_Priori` (Gap_Priority) classification (`CRITICAL`,
`HIGH`, `MODERATE`, `LOW`).

Full field-by-field meanings — including each truncated name's full original meaning — are
documented in `data_dictionary.js`, the same file the AI reads before answering, so its
interpretation of the data matches this documentation exactly. Note that `Builiding_` preserves a
misspelling ("Building" → "Builiding") present in the original source data; this is intentional and
must not be "corrected" in code, or the app will stop reading that column.

**Important:** `KUAGI_Scor` is inverted — **lower values mean worse accessibility**. The assistant
is explicitly instructed to state this direction whenever it references a score.

The sample data included here uses realistic Kigali district/sector names (Gasabo, Kicukiro,
Nyarugenge and several of their sectors) but illustrative values — swap in your real dashboard
export before using this for actual analysis or submission. As long as your real CSV uses the same
33 column headers (see the field list in `data_dictionary.js`), no code changes are needed.

---

## 9. Performance & Scale

This app is built to stay fast as your dataset grows, not just on the 15-row sample:

- **CSV field names**: reads the real Esri-truncated (10-character) field names exactly as
  exported from ArcGIS/Shapefile — e.g. `Gap_Priori`, `KUAGI_Scor`, `Builiding_` — with no renaming
  required. `data_dictionary.js` documents each truncated name's full meaning for both the AI and
  anyone reading the code.
- **One-time indexing**: right after the CSV loads, `app.js` builds sector/district lookup maps, a
  precomputed CRITICAL-priority list, and a score-sorted list — once. Every question after that
  reuses these instead of re-scanning the whole dataset.
- **Bounded prompt size**: no matter how large the dataset is, only the ~25 most relevant rows for
  a given question are sent to the AI — never the whole file. This keeps responses fast and
  affordable regardless of dataset size.
- **Tested at scale**: a synthetic 10,000-row dataset was used to verify this holds up —
  parsing completed in under a second (one-time cost at page load), index building took ~60ms, and
  each subsequent question processed in **~4ms** before being sent to the AI provider. The AI
  provider's own response time (1–3s for Gemini, 10–30s for local Ollama on modest hardware) is the
  actual bottleneck, not this app's data handling.

---

## 10. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| "Dataset failed to load" | Opened via `file://` or CSV missing | Run a local server (see above); confirm `kuagi_data.csv` is present |
| "No Gemini API key configured" | `config.js` still has the placeholder | Paste your real key into `GEMINI_API_KEY` |
| "Gemini rejected the request (401/403)" | Invalid or restricted API key | Check the key in Google AI Studio |
| "Gemini quota/rate limit exceeded" | Free-tier quota hit | Wait a moment, or check your quota in Google AI Studio |
| "All configured Gemini models are unavailable" | Every model in `GEMINI_MODEL_FALLBACKS` has been retired | Check the [Gemini changelog](https://ai.google.dev/gemini-api/docs/changelog) for the current model name and add it to `config.js` |
| "Could not reach Ollama" | Ollama isn't installed or isn't running | Install from ollama.com, then run `ollama serve` |
| "Model ... isn't installed locally yet" | You haven't pulled that model | Run `ollama pull llama3.2:3b` (or your configured model name) |
| Answers still say old model in the error after you edited `config.js` | Browser cached the old JS file | Hard refresh with **Ctrl+Shift+R**, and confirm you edited the `config.js` in the same folder as `index.html` |
| Empty response | Safety filters blocked the reply (Gemini), or the local model returned nothing (Ollama) | Rephrase the question |

---

## 11. License / Attribution

Sample dataset structure inspired by the KUAGI AI Accessibility Gap Explorer, built for
Map<>kathon 2026. OpenStreetMap data © OpenStreetMap contributors, available under the Open
Database License (ODbL).
