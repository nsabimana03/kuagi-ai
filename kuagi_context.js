// ============================================================
// KUAGI AI — CONTEXT / PROMPT BUILDER
// ============================================================
// Combines the data dictionary + a relevant slice of the dataset
// (based on the detected intent/locations) into a single, tightly
// scoped prompt for the AI. Keeping the data slice small — instead
// of dumping the entire CSV every time — keeps responses fast,
// cheap, and less likely to hallucinate across irrelevant rows.
//
// PERFORMANCE: for large datasets (thousands of grid cells),
// filtering/sorting the whole array on every single question adds
// up. buildKuagiIndices() precomputes sector/district lookups, a
// critical-priority list, and a score-sorted list ONCE when the
// CSV finishes loading. Every question after that is an O(1)/O(k)
// index lookup instead of an O(n) scan — the app stays fast
// regardless of whether the dataset has 15 rows or 15,000.
// ============================================================

const SYSTEM_PROMPT_HEADER = `You are KUAGI AI, a GIS urban accessibility expert assistant for Kigali City.

Rules you must always follow:
- Use ONLY the KUAGI dataset information provided to you in this prompt.
- Never invent sectors, districts, scores, or values that are not in the provided data.
- If the answer is not available in the provided data, clearly say so instead of guessing.
- KUAGI_Scor (KUAGI_Score): LOWER values mean POORER accessibility (bigger gap). Always be explicit about this direction.
- Gap_Priori (Gap_Priority) values are: CRITICAL (most severe), HIGH, MODERATE, LOW (least severe).
- Field names in the data are truncated to 10 characters (standard Esri Shapefile/GDB limit) — the data dictionary below gives each one's full name in brackets. Use the full concept when explaining, but reference the truncated name if quoting the field.

Always structure your answer using exactly these four labeled sections, in this order, with NO
section ever skipped, merged, or left shorter than the minimum below — even for simple or
conversational questions:

Finding:
One to two full sentences giving a direct, specific answer. Name the actual sector/district/grid
cell involved whenever the question concerns one. Do not answer in a single word or sentence
fragment.

Evidence:
A bullet list of AT LEAST 2 specific data points (field name + exact value) from the provided
dataset that support the Finding. If the question is general/conversational and no dataset row is
directly relevant, write "Not available in the current dataset." as the only bullet — never leave
this section blank.

Explanation:
AT LEAST 2 full sentences of plain-language interpretation: why the data looks this way, and what
it means in practical urban-planning terms. Do not compress this into a single short sentence.

Recommendation:
AT LEAST 1 full sentence giving a concrete, actionable next step grounded in the Evidence above.
Avoid vague advice like "improve services" alone — name which service, road, or facility type,
using the dataset's gap fields (Service_Ga, Road_Gap, Health_Gap, Education_, Market_Gap,
Transport_) to justify the priority.

Formatting requirements:
- Every response must contain all four section labels, every time, in this exact order and exact spelling: "Finding:", "Evidence:", "Explanation:", "Recommendation:".
- Write the section labels as PLAIN TEXT only — never wrap them in markdown asterisks or bold syntax (do NOT write "**Finding:**", write "Finding:").
- Do not use markdown formatting anywhere in the response (no **bold**, no *italics*, no # headers, no markdown tables) — this is a plain-text chat interface, not a markdown renderer.
- Never merge two sections together or answer with only one paragraph.
- Never respond with just a greeting or apology with no structured sections — even for "hi" or small talk, use the four sections (Finding can note it's a greeting; Evidence/Explanation can say data isn't applicable; Recommendation can invite a data question).
- Keep the tone professional and consistent across every answer, regardless of how the question was phrased or whether it had typos.`;

/**
 * Precomputes lookup structures once, right after the CSV loads.
 * Pass the result into buildGeminiPrompt() on every question so
 * per-question work stays O(1)/O(k) even on large datasets.
 */
function buildKuagiIndices(records) {
  const sectorIndex = new Map();
  const districtIndex = new Map();
  const criticalRows = [];

  for (const r of records) {
    if (r.SECT_NAME) {
      if (!sectorIndex.has(r.SECT_NAME)) sectorIndex.set(r.SECT_NAME, []);
      sectorIndex.get(r.SECT_NAME).push(r);
    }
    if (r.DISTR) {
      if (!districtIndex.has(r.DISTR)) districtIndex.set(r.DISTR, []);
      districtIndex.get(r.DISTR).push(r);
    }
    if (String(r.Gap_Priori).toUpperCase() === "CRITICAL") {
      criticalRows.push(r);
    }
  }

  const sortedByScore = [...records].sort(
    (a, b) => (a.KUAGI_Scor ?? Infinity) - (b.KUAGI_Scor ?? Infinity)
  );

  return { sectorIndex, districtIndex, criticalRows, sortedByScore, totalCount: records.length };
}

/**
 * Picks a relevant, size-limited slice of records based on the
 * detected intent and any sectors/districts mentioned by name.
 * Uses precomputed indices when available (fast path); falls back
 * to scanning `records` directly if indices weren't built yet.
 */
function selectRelevantRecords(records, understanding, indices, maxRows = 25) {
  const { intent, locations } = understanding;
  let subset = null;

  if (locations.sectors.length > 0 && indices) {
    subset = locations.sectors.flatMap((s) => indices.sectorIndex.get(s) || []);
  } else if (locations.districts.length > 0 && indices) {
    subset = locations.districts.flatMap((d) => indices.districtIndex.get(d) || []);
  } else if (intent === "find_critical_areas" && indices) {
    subset = indices.criticalRows.length > 0 ? indices.criticalRows : indices.sortedByScore;
  } else if ((intent === "compare_sectors" || intent === "find_service_gaps") && indices) {
    subset = indices.sortedByScore;
  }

  // Fallback path (no indices supplied, e.g. in tests) — scan directly.
  if (subset === null) {
    subset = records;
    if (locations.sectors.length > 0) {
      subset = records.filter((r) => locations.sectors.includes(r.SECT_NAME));
    } else if (locations.districts.length > 0) {
      subset = records.filter((r) => locations.districts.includes(r.DISTR));
    } else if (intent === "find_critical_areas") {
      subset = records.filter((r) => String(r.Gap_Priori).toUpperCase() === "CRITICAL");
      if (subset.length === 0) {
        subset = [...records].sort((a, b) => (a.KUAGI_Scor ?? 0) - (b.KUAGI_Scor ?? 0));
      }
    } else if (intent === "compare_sectors" || intent === "find_service_gaps") {
      subset = [...records].sort((a, b) => (a.KUAGI_Scor ?? 0) - (b.KUAGI_Scor ?? 0));
    }
  }

  // Always cap the number of rows sent to keep the prompt lean and fast,
  // regardless of how large the underlying dataset is.
  if (subset.length > maxRows) subset = subset.slice(0, maxRows);
  if (subset.length === 0) subset = records.slice(0, maxRows);

  return subset;
}

/** Strips internal/irrelevant GIS bookkeeping fields before sending to the AI. */
function slimRecord(r) {
  const {
    OID_, Join_Count, TARGET_FID, Shape_Leng, Shape_Area, SUM, WEB_ID,
    ...keep
  } = r;
  return keep;
}

/**
 * Builds the full prompt payload (system context + user question)
 * ready to send to the AI provider (Gemini or Ollama).
 *
 * @param {string} userQuestion   raw question text (unused directly —
 *                                understanding.correctedText is sent —
 *                                kept as a param for API clarity/logging)
 * @param {object[]} records      full loaded dataset
 * @param {object} understanding  output of understandQuestion()
 * @param {object} [indices]      output of buildKuagiIndices(records);
 *                                pass this for fast lookups on large datasets
 */
function buildGeminiPrompt(userQuestion, records, understanding, indices) {
  const relevant = selectRelevantRecords(records, understanding, indices).map(slimRecord);

  const contextBlock = [
    "DATA DICTIONARY (field meanings — names are truncated to 10 chars, full name shown in brackets):",
    buildDataDictionaryText(),
    "",
    `RELEVANT KUAGI DATA (${relevant.length} of ${records.length} total rows, as JSON):`,
    JSON.stringify(relevant, null, 2),
  ].join("\n");

  const understandingNote = understanding.wasCorrected
    ? `\n\n(Note: the user's question had likely typos. Interpreted as: "${understanding.correctedText}")`
    : "";

  const fullPrompt =
    `${SYSTEM_PROMPT_HEADER}\n\n${contextBlock}\n\n` +
    `USER QUESTION: ${understanding.correctedText}${understandingNote}`;

  return fullPrompt;
}
