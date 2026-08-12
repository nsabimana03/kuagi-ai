// ============================================================
// KUAGI AI — CSV READER
// ============================================================
// Loads kuagi_data.csv, detects columns, and converts every row
// into a JSON object keyed by column name. Handles quoted commas
// and missing/blank values gracefully.
//
// NOTE: fetch() requires the page to be served over http(s) —
// opening index.html directly as a file:// URL will fail to load
// the CSV in most browsers due to CORS restrictions. Run a local
// server (see README.md) or host on GitHub Pages.
// ============================================================

/**
 * Parses raw CSV text into an array of objects.
 * Supports simple quoted fields containing commas.
 */
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (char === '"' && next === '"') { field += '"'; i++; }
      else if (char === '"') { inQuotes = false; }
      else { field += char; }
    } else {
      if (char === '"') inQuotes = true;
      else if (char === ",") { row.push(field); field = ""; }
      else if (char === "\n" || char === "\r") {
        if (char === "\r" && next === "\n") i++;
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
      } else {
        field += char;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.length > 1 || (r.length === 1 && r[0].trim() !== ""));
}

/**
 * Converts a value to a number when it looks numeric, otherwise
 * returns the trimmed string (or null for empty cells).
 */
function coerceValue(raw) {
  if (raw === undefined || raw === null) return null;
  const trimmed = String(raw).trim();
  if (trimmed === "") return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return trimmed;
}

/**
 * Loads and parses the KUAGI CSV file, returning an array of
 * row objects keyed by header name.
 */
async function loadKuagiData(csvPath) {
  const response = await fetch(csvPath, { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`Could not load ${csvPath} (HTTP ${response.status}). Is the file present?`);
  }
  const text = await response.text();
  const rows = parseCSV(text);
  if (rows.length < 2) {
    throw new Error(`${csvPath} appears to be empty or missing a header row.`);
  }

  const headers = rows[0].map((h) => h.trim());
  const records = [];

  for (let i = 1; i < rows.length; i++) {
    const raw = rows[i];
    if (raw.every((cell) => cell.trim() === "")) continue; // skip blank lines
    const record = {};
    headers.forEach((h, idx) => {
      record[h] = coerceValue(raw[idx]);
    });
    records.push(record);
  }

  return records;
}
