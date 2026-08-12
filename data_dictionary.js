// ============================================================
// KUAGI AI — DATA DICTIONARY
// ============================================================
// GEOMATICS NOTE: These field names are truncated to 10 characters
// because they come directly from an Esri Shapefile / File
// Geodatabase export (the classic .dbf 10-character field-name
// limit). This dictionary uses the EXACT field names as they
// appear in the real kuagi_data.csv export — including the
// "Builiding_" field, which preserves a typo present in the
// original source data ("Building_Count" was misspelled upstream
// and truncated to 10 chars). Do not "fix" these names in code —
// they must match the CSV header exactly or the app will silently
// stop reading that column.
//
// This is injected into the Gemini/Ollama system prompt so the
// model interprets column values correctly instead of guessing
// what a truncated name means.
// ============================================================

const KUAGI_DATA_DICTIONARY = {
  OID_: "Internal row/object ID from the source GIS table. Not meaningful for analysis.",
  Join_Count: "Number of matched records from a spatial join operation (GIS processing artifact).",
  TARGET_FID: "Feature ID of the target geometry in the original GIS layer.",
  Shape_Leng: "[Full name: Shape_Length] Perimeter length of the grid cell polygon (GIS units).",
  Shape_Area: "Area of the grid cell polygon (GIS units).",
  Builiding_: "[Full name: Building_Count — note: original field name is misspelled upstream as 'Builiding'] Number of buildings recorded within the grid cell (from OpenStreetMap).",
  school_Cou: "[Full name: school_Count] Number of schools within the grid cell.",
  Health_Cou: "[Full name: Health_Count] Number of health facilities (clinics, hospitals) within the grid cell.",
  busstop_Co: "[Full name: busstop_Count] Number of bus stops / transport stops within the grid cell.",
  market_Cou: "[Full name: market_Count] Number of markets within the grid cell.",
  GRID_ID: "Unique identifier for the 500m x 500m analysis grid cell.",
  Road_Lengt: "[Full name: Road_Length] Total length of roads within the grid cell (meters).",
  Total_Serv: "[Full name: Total_Service] Sum of all essential services (schools + health + markets + bus stops) present in the cell.",
  Service_Ga: "[Full name: Service_Gap] Measures the shortage of essential services relative to need. Higher = more severe shortage.",
  Road_Gap: "Measures transport and road-accessibility problems. Higher = worse road access.",
  Building_P: "Building density pressure indicator for the grid cell.",
  Transport_: "[Full name: Transport_Gap] Measures mobility / public-transport access problems. Higher = worse transport access.",
  Infrastruc: "[Full name: Infrastructure_Gap] Overall infrastructure deficiency, combining road, building, and service shortfalls.",
  Gap_Priori: "[Full name: Gap_Priority] Accessibility severity classification: CRITICAL, HIGH, MODERATE, or LOW. This is the primary priority label for the cell.",
  SUM: "Aggregated/summed value used internally in the KUAGI scoring calculation.",
  Pop_Densit: "[Full name: Pop_Density] Population pressure indicator — how many people are estimated to live in or need services from this cell.",
  FieldPopul: "[Full name: FieldPopulation] Raw population field value used as an input to Pop_Densit and demand estimation.",
  Health_Gap: "Measures health-facility accessibility problems specifically. Higher = worse health access.",
  Education_: "[Full name: Education_Gap] Measures school accessibility problems specifically. Higher = worse education access.",
  Market_Gap: "Measures economic/market accessibility problems specifically. Higher = worse market access.",
  KUAGI_Scor: "[Full name: KUAGI_Score] The overall composite accessibility index for the cell. LOWER scores represent POORER accessibility (bigger gap); higher scores represent better accessibility. Always state which direction is worse when discussing a score.",
  AI_Explain: "Pre-generated plain-language explanation of why the cell received its Gap_Priori classification (if present in the dataset).",
  AI_Action: "Pre-generated recommended action for the cell (if present in the dataset).",
  NOMSECT: "Alternate/normalized sector name field, used for matching sector names across datasets.",
  REGION: "Broader region grouping, if applicable.",
  DISTR: "District name (e.g. Gasabo, Kicukiro, Nyarugenge).",
  SECT_NAME: "Sector name (Kigali's administrative sub-division within a district, e.g. Jali, Bumbogo, Kigarama).",
  WEB_ID: "Identifier used to link the row to the published web dashboard feature.",
};

// Fields considered "gap" or "priority" fields — used by ai_engine.js
// to decide when a question is about accessibility severity, and by
// kuagi_context.js to pick which rows/sort order to send to the AI.
const KUAGI_GAP_FIELDS = [
  "Service_Ga", "Road_Gap", "Transport_", "Infrastruc",
  "Health_Gap", "Education_", "Market_Gap", "Gap_Priori", "KUAGI_Scor",
];

// Cache the dictionary text so it's only formatted once, not on
// every single question — meaningful when a session asks dozens
// of questions against a large dataset.
let _dataDictionaryTextCache = null;
function buildDataDictionaryText() {
  if (_dataDictionaryTextCache) return _dataDictionaryTextCache;
  _dataDictionaryTextCache = Object.entries(KUAGI_DATA_DICTIONARY)
    .map(([field, desc]) => `- ${field}: ${desc}`)
    .join("\n");
  return _dataDictionaryTextCache;
}
