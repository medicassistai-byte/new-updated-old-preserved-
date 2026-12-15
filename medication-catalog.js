/**
 * MediAssist AI — standalone medication catalogue search module
 * Source: U.S. National Library of Medicine RxNorm / RxNav public API.
 * NLM asks applications using its data to display its attribution statement.
 */

const RXNAV_BASE = "https://rxnav.nlm.nih.gov/REST";
const DEFAULT_LIMIT = 30;
const CACHE_PREFIX = "mediassist-rxnav-v1:";
const CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const ROUTES = [
  { code: "PO", label: "Oral" },
  { code: "IV", label: "Intravenous" },
  { code: "IM", label: "Intramuscular" },
  { code: "SC", label: "Subcutaneous" },
  { code: "ID", label: "Intradermal" },
  { code: "PR", label: "Rectal" },
  { code: "SL", label: "Sublingual" },
  { code: "BUCCAL", label: "Buccal" },
  { code: "TOP", label: "Topical" },
  { code: "TD", label: "Transdermal" },
  { code: "INH", label: "Inhalational" },
  { code: "IN", label: "Intranasal" },
  { code: "OPH", label: "Ophthalmic" },
  { code: "OT", label: "Otic" },
  { code: "VAG", label: "Vaginal" },
  { code: "IO", label: "Intraosseous" },
  { code: "IT", label: "Intrathecal" },
  { code: "IA", label: "Intra-articular" },
  { code: "NG", label: "Enteral tube" }
];

const normalize = value => String(value ?? "").trim().toLocaleLowerCase();

function readCache(key) {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const item = JSON.parse(raw);
    if (Date.now() - item.savedAt > CACHE_TTL_MS) {
      localStorage.removeItem(CACHE_PREFIX + key);
      return null;
    }
    return item.data;
  } catch {
    return null;
  }
}

function writeCache(key, data) {
  try {
    localStorage.setItem(
      CACHE_PREFIX + key,
      JSON.stringify({ savedAt: Date.now(), data })
    );
  } catch {
    // Storage may be unavailable or full; search still works without caching.
  }
}

function mapCandidate(candidate) {
  return {
    id: candidate.rxcui || "",
    name: candidate.name || "",
    source: candidate.source || "RxNorm",
    score: Number(candidate.score || 0),
    rank: Number(candidate.rank || 0),
    type: "RxNorm concept"
  };
}

function deduplicate(items) {
  const seen = new Set();
  return items.filter(item => {
    const key = normalize(item.name);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function searchRxNorm(term, options = {}) {
  const query = String(term || "").trim();
  const limit = Math.min(Math.max(Number(options.limit) || DEFAULT_LIMIT, 1), 100);
  if (query.length < 1) return [];

  const cacheKey = `${normalize(query)}:${limit}`;
  const cached = readCache(cacheKey);
  if (cached) return cached;

  const url = new URL(`${RXNAV_BASE}/approximateTerm.json`);
  url.searchParams.set("term", query);
  url.searchParams.set("maxEntries", String(Math.max(limit * 3, 50)));

  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json" }
  });
  if (!response.ok) throw new Error(`RxNorm search failed (${response.status})`);

  const payload = await response.json();
  const candidates = payload?.approximateGroup?.candidate || [];
  const mapped = candidates.map(mapCandidate).filter(x => x.name);

  const q = normalize(query);
  const startsWith = mapped.filter(x => normalize(x.name).startsWith(q));
  const otherMatches = mapped.filter(x => !normalize(x.name).startsWith(q));
  const results = deduplicate([...startsWith, ...otherMatches]).slice(0, limit);

  writeCache(cacheKey, results);
  return results;
}

export async function loadLocalCatalogue(url = "./medications.json") {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`Could not load ${url} (${response.status})`);
  const data = await response.json();
  if (!Array.isArray(data)) throw new Error("medications.json must contain a JSON array");
  return data;
}

export function searchLocalCatalogue(records, term, options = {}) {
  const q = normalize(term);
  const limit = Math.min(Math.max(Number(options.limit) || DEFAULT_LIMIT, 1), 200);
  if (!q || !Array.isArray(records)) return [];

  const prefix = [];
  const contains = [];
  for (const record of records) {
    const names = [
      record.genericName, record.brandName, record.name,
      ...(Array.isArray(record.aliases) ? record.aliases : [])
    ].filter(Boolean).map(normalize);

    if (names.some(name => name.startsWith(q))) prefix.push(record);
    else if (names.some(name => name.includes(q))) contains.push(record);
  }
  return [...prefix, ...contains].slice(0, limit);
}

export async function searchMedications(term, options = {}) {
  const localRecords = options.localRecords || [];
  const local = searchLocalCatalogue(localRecords, term, {
    limit: options.limit || DEFAULT_LIMIT
  });

  let remote = [];
  if (options.useRxNorm !== false && String(term || "").trim().length >= 1) {
    try {
      remote = await searchRxNorm(term, { limit: options.limit || DEFAULT_LIMIT });
    } catch (error) {
      if (!local.length) throw error;
    }
  }

  const combined = [
    ...local.map(item => ({ ...item, source: item.source || "Local catalogue" })),
    ...remote
  ];
  const seen = new Set();
  return combined.filter(item => {
    const key = normalize(item.genericName || item.brandName || item.name);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, options.limit || DEFAULT_LIMIT);
}

export function getMedicationRoutes() {
  return ROUTES.map(route => ({ ...route }));
}

export function renderMedicationSuggestions(container, results, onSelect) {
  container.replaceChildren();
  if (!results.length) {
    const empty = document.createElement("div");
    empty.className = "medcat-empty";
    empty.textContent = "No matching medication found. You may enter a manual name.";
    container.append(empty);
    return;
  }

  for (const item of results) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "medcat-option";
    button.textContent = [
      item.name || item.genericName || item.brandName,
      item.strength,
      item.dosageForm,
      item.route
    ].filter(Boolean).join(" · ");
    button.addEventListener("click", () => onSelect(item));
    container.append(button);
  }
}

export function attachMedicationAutocomplete(input, list, onSelect, options = {}) {
  let timer;
  let requestNumber = 0;
  const localRecords = options.localRecords || [];

  const close = () => { list.hidden = true; };
  const search = async () => {
    const term = input.value.trim();
    const thisRequest = ++requestNumber;
    if (!term) {
      list.replaceChildren();
      close();
      return;
    }
    try {
      const results = await searchMedications(term, {
        localRecords,
        limit: options.limit || DEFAULT_LIMIT,
        useRxNorm: options.useRxNorm
      });
      if (thisRequest !== requestNumber) return;
      renderMedicationSuggestions(list, results, item => {
        input.value = item.name || item.genericName || item.brandName || "";
        close();
        onSelect?.(item);
      });
      list.hidden = false;
    } catch (error) {
      list.replaceChildren();
      const message = document.createElement("div");
      message.className = "medcat-empty";
      message.textContent = "Online medication search is unavailable. Check your connection or use manual entry.";
      list.append(message);
      list.hidden = false;
      options.onError?.(error);
    }
  };

  const onInput = () => {
    clearTimeout(timer);
    timer = setTimeout(search, options.debounceMs ?? 250);
  };
  const onKeyDown = event => {
    if (event.key === "Escape") close();
  };
  input.addEventListener("input", onInput);
  input.addEventListener("keydown", onKeyDown);
  document.addEventListener("click", event => {
    if (!list.contains(event.target) && event.target !== input) close();
  });

  return () => {
    clearTimeout(timer);
    input.removeEventListener("input", onInput);
    input.removeEventListener("keydown", onKeyDown);
  };
}

export const NLM_ATTRIBUTION =
  "This product uses publicly available data from the U.S. National Library of Medicine (NLM), " +
  "National Institutes of Health, Department of Health and Human Services; NLM is not responsible " +
  "for the product and does not endorse or recommend this or any other product.";
