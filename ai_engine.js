// ============================================================
// KUAGI AI — UNDERSTANDING ENGINE
// ============================================================
// A small, dependency-free NLU layer that runs BEFORE the
// question is sent to the AI. It:
//   1. Corrects likely spelling mistakes against a known vocabulary
//   2. Detects the user's intent (critical areas, comparison, etc.)
//   3. Extracts sector/district names mentioned in the question
//   4. Prepares a "cleaned" query for the AI prompt
//
// PERFORMANCE: extractUniqueLocationNames() and buildVocabulary()
// are meant to be called ONCE, right after the CSV loads (see
// app.js), not on every keystroke or question. Scanning thousands
// of grid-cell rows to rebuild the same ~35 sector names on every
// question would be wasted work on a large dataset. Pass the
// cached result into understandQuestion() every time instead.
// ============================================================

/** Pulls the unique sector/district names out of the dataset once. */
function extractUniqueLocationNames(records) {
  const sectors = new Set();
  const districts = new Set();
  for (const r of records) {
    if (r.SECT_NAME) sectors.add(String(r.SECT_NAME));
    if (r.DISTR) districts.add(String(r.DISTR));
  }
  return { sectorNames: [...sectors], districtNames: [...districts] };
}

// Vocabulary the spelling-corrector checks against: domain terms +
// field concepts + every sector/district name in the dataset.
function buildVocabulary(locationNames) {
  const base = [
    "sector", "district", "accessibility", "critical", "high", "moderate", "low",
    "priority", "score", "kuagi", "gap", "service", "road", "transport",
    "health", "education", "school", "market", "population", "density",
    "recommendation", "compare", "explain", "highest", "lowest", "urgent",
    "infrastructure", "building", "hospital", "clinic", "busstop",
  ];
  return [...new Set([...base, ...locationNames.sectorNames, ...locationNames.districtNames])];
}

// Classic Levenshtein edit distance — small, fast, good enough
// for correcting short typos in single words.
function levenshtein(a, b) {
  const al = a.length, bl = b.length;
  const dp = Array.from({ length: al + 1 }, () => new Array(bl + 1).fill(0));
  for (let i = 0; i <= al; i++) dp[i][0] = i;
  for (let j = 0; j <= bl; j++) dp[0][j] = j;
  for (let i = 1; i <= al; i++) {
    for (let j = 1; j <= bl; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[al][bl];
}

// Common English words that must NEVER be "corrected" against the
// domain vocabulary, even if they happen to be a short edit-distance
// away from a domain term (e.g. "which" is distance-2 from "high" —
// without this guard the corrector would silently turn "which" into
// "high" and corrupt the question).
const ENGLISH_STOPWORDS = new Set([
  "which", "what", "who", "whom", "how", "where", "when", "why", "whose",
  "is", "are", "was", "were", "be", "been", "being", "am",
  "have", "has", "had", "do", "does", "did", "can", "could", "will", "would",
  "should", "shall", "may", "might", "must",
  "the", "a", "an", "this", "that", "these", "those",
  "and", "or", "but", "nor", "so", "yet",
  "in", "on", "at", "to", "of", "for", "with", "by", "from", "as", "about",
  "you", "your", "i", "me", "my", "we", "our", "they", "them", "their",
  "it", "its", "he", "she", "him", "her",
  "not", "no", "yes", "please", "thanks", "thank", "hello", "hi", "hey",
  "give", "tell", "show", "list", "find", "get",
]);

/**
 * Corrects each word in the input against the vocabulary if a
 * close-enough match exists (edit distance <= 2 for words 4+
 * letters, <= 1 for shorter words). Common English function words
 * (see ENGLISH_STOPWORDS) are always left alone, since they're
 * frequently a short edit-distance away from some domain term but
 * are essentially never a typo of one.
 */
function correctSpelling(input, vocabulary) {
  const words = input.split(/\s+/);
  let corrected = false;

  const fixedWords = words.map((word) => {
    const clean = word.replace(/[^a-zA-Z]/g, "");
    if (clean.length < 3) return word;
    const lower = clean.toLowerCase();

    // never touch common English words — see ENGLISH_STOPWORDS above
    if (ENGLISH_STOPWORDS.has(lower)) return word;

    // already a known word — leave as-is
    if (vocabulary.some((v) => v.toLowerCase() === lower)) return word;

    let best = null;
    let bestDist = Infinity;
    for (const v of vocabulary) {
      const dist = levenshtein(lower, v.toLowerCase());
      if (dist < bestDist) { bestDist = dist; best = v; }
    }
    const threshold = lower.length <= 4 ? 1 : 2;
    if (best && bestDist <= threshold && bestDist > 0) {
      corrected = true;
      return word.replace(clean, best);
    }
    return word;
  });

  return { correctedText: fixedWords.join(" "), wasCorrected: corrected };
}

// Intent keyword map. First matching intent wins (checked in order).
const INTENT_RULES = [
  { intent: "find_critical_areas", keywords: ["critical", "urgent", "worst", "severe", "priority"] },
  { intent: "compare_sectors", keywords: ["compare", "versus", "vs", "difference", "between"] },
  { intent: "explain_score", keywords: ["kuagi score", "score mean", "what is score", "explain score"] },
  { intent: "give_recommendations", keywords: ["recommend", "improve", "suggest", "should", "action", "fix"] },
  { intent: "find_service_gaps", keywords: ["service gap", "school", "health", "market", "transport", "road"] },
  { intent: "explain_location", keywords: ["why", "explain", "sector", "district"] },
];

function detectIntent(text) {
  const lower = text.toLowerCase();
  for (const rule of INTENT_RULES) {
    if (rule.keywords.some((k) => lower.includes(k))) return rule.intent;
  }
  return "general_question";
}

/**
 * Finds any sector or district names mentioned in the question.
 * Checks against the small, precomputed unique-name lists (fast,
 * independent of how many grid-cell rows the dataset has) rather
 * than scanning every row.
 */
function extractLocations(text, locationNames) {
  const lower = text.toLowerCase();
  const sectors = locationNames.sectorNames.filter((name) => lower.includes(name.toLowerCase()));
  const districts = locationNames.districtNames.filter((name) => lower.includes(name.toLowerCase()));
  return { sectors, districts };
}

/**
 * Full pipeline: correct spelling, detect intent, extract locations.
 * Returns everything kuagi_context.js needs to build a grounded prompt.
 *
 * @param {string} rawText        the user's question
 * @param {object[]} records      full dataset (only used as a fallback
 *                                if locationNames/vocabulary aren't
 *                                supplied — pass them for speed)
 * @param {object} [locationNames] cached output of extractUniqueLocationNames()
 * @param {string[]} [vocabulary]  cached output of buildVocabulary()
 */
function understandQuestion(rawText, records, locationNames, vocabulary) {
  const names = locationNames || extractUniqueLocationNames(records);
  const vocab = vocabulary || buildVocabulary(names);

  const { correctedText, wasCorrected } = correctSpelling(rawText, vocab);
  const intent = detectIntent(correctedText);
  const locations = extractLocations(correctedText, names);

  return {
    originalText: rawText,
    correctedText,
    wasCorrected,
    intent,
    locations,
  };
}
