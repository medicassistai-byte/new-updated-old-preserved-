// Cloudflare Worker (single file, no dependencies): serves AI endpoints; website files come from assets.
// Shared clinical prompts, response normalization, and Supabase token verification
// used by both Netlify Functions (Node) and Cloudflare Pages Functions (Edge).

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      ...extraHeaders
    }
  });
}

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash";

const BASE_CLINICAL_INSTRUCTION = [
  "You support a licensed medical doctor in Pakistan.",
  "Use ONLY the supplied de-identified clinical data and established general medical knowledge.",
  "NEVER invent patient findings, laboratory numbers, vital signs, allergies, diagnoses, or external citations.",
  "If critical information is missing or uncertain, state what is missing rather than guessing.",
  "Do NOT prescribe autonomously; every suggestion is advisory decision support and must be reviewed and approved by the treating doctor.",
  "Reply with ONLY valid JSON matching the requested schema, with no markdown fences or extra commentary."
].join(" ");

const CLINICAL_SYSTEM_PROMPTS = {
  differential:
    BASE_CLINICAL_INSTRUCTION +
    ' Return {"items":[{"name":"diagnosis","likelihood":"high|moderate|low","reason":"supporting and against features in 1-2 sentences"}],"missingInfo":["critical missing history/exam/test if any"],"disclaimer":"Advisory only; review by treating doctor required."} with at most 8 items, most likely first, and include dangerous diagnoses not to miss when clinically relevant.',

  management:
    BASE_CLINICAL_INSTRUCTION +
    ' Return {"items":[{"name":"short consideration title","detail":"non-drug measures, drug classes to consider without autonomous exact dosing orders, red flags needing referral, or follow-up"}],"redFlags":["urgent escalation warning signs"],"disclaimer":"Advisory only; clinician must verify doses, local labels, and patient factors."} with at most 8 items.',

  qa:
    BASE_CLINICAL_INSTRUCTION +
    ' Answer the clinician\'s medical question concisely and accurately using evidence-based medicine. Never fabricate data or guidelines. Return {"answerSummary":"clear direct clinical answer","keyPoints":["bullet point"],"cautions":["important limitation, differential, or safety warning"],"items":[{"name":"Key clinical takeaway","detail":"concise point for review"}],"disclaimer":"Clinical reference support only; verify against current guidelines and patient context."}',

  report_summary:
    BASE_CLINICAL_INSTRUCTION +
    ' Summarize the supplied medical report or investigation findings objectively without inventing values not present in the input. Return {"summary":"concise clinician-oriented summary","abnormalFindings":[{"parameter":"test or finding","value":"reported value/detail","significance":"brief clinical interpretation"}],"suggestedNextSteps":["follow-up test or clinical correlation to consider"],"items":[{"name":"Report summary","detail":"concise summary line suitable for medical record"}],"disclaimer":"Summary based solely on supplied text; verify against the original report."}',

  drug_info:
    BASE_CLINICAL_INSTRUCTION +
    ' Provide concise clinical pharmacology information for the requested medicine (and consider the supplied patient context if any). Do not invent brand pricing or local availability. Return {"drugName":"generic name","drugClass":"pharmacologic class","commonIndications":["indication"],"adultDosingConsiderations":"general reference guidance and reminder to verify exact product label","renalHepaticAdjustment":"renal/hepatic considerations","pregnancyLactation":"pregnancy and breastfeeding summary","keyContraindications":["contraindication"],"commonSideEffects":["side effect"],"monitoring":["parameter to monitor"],"items":[{"name":"Pharmacology summary","detail":"high-yield prescribing reminder"}],"disclaimer":"Reference overview only; confirm against official prescribing information and local Pakistan product labels."}',

  patient_instructions:
    BASE_CLINICAL_INSTRUCTION +
    ' Draft clear, respectful patient counseling instructions in BOTH English and natural Urdu script (اردو، نستعلیق/معیاری اردو) based ONLY on the supplied medicines, Urdu schedule context, diagnosis, advice, and follow-up. Keep Urdu practical, accurate, and easy for a patient in Pakistan to understand. Never invent medicines not in the input. Return {"englishInstructions":"clear numbered/bulleted patient instructions in English","urduInstructions":"واضح اور آسان اردو ہدایات","redFlagsEnglish":["when to seek urgent care"],"redFlagsUrdu":["فوری طبی مدد کب لیں"],"items":[{"name":"Patient instructions (EN + Urdu)","detail":"English + Urdu summary ready to review and add to Advice"}],"disclaimer":"Doctor must review and customize English and Urdu instructions before giving to the patient."}',

  documentation:
    BASE_CLINICAL_INSTRUCTION +
    ' Draft structured clinical documentation (SOAP note, consultation summary, or referral letter according to context.noteStyle) strictly from the supplied de-identified clinical data. Do NOT invent normal exam findings that were not examined; mark unrecorded sections clearly as "Not recorded". Return {"title":"document title","formattedNote":"complete clean plain-text clinical note ready for review","sections":[{"heading":"section heading","content":"section text"}],"items":[{"name":"Draft clinical note","detail":"complete formatted note"}],"disclaimer":"Draft documentation generated from entered fields; clinician must verify accuracy before saving or signing."}'
};

const DRUG_SAFETY_SYSTEM_PROMPT = [
  "You are a clinical pharmacology and patient safety checker supporting a licensed doctor.",
  "Check ALL drug-drug interactions across prescribed and existing/home medicines, duplicate active ingredients/classes, dose/frequency/route anomalies, and ALL contraindications or cautions against the patient safety profile (diagnosis, pregnancy and trimester, lactation, liver disease and severity, kidney disease and eGFR, cardiovascular disease, allergies, and additional conditions).",
  "Do NOT invent findings or assume unlisted patient conditions.",
  "Return ONLY valid JSON matching:",
  '{"findings":[{"category":"Drug interaction|Contraindication|Allergy|Dose/Population","severity":"contraindicated|major|moderate|minor","medicines":["medicine names"],"finding":"clear clinical risk description","recommendation":"practical clinician action/monitoring/alternative class to consider"}],"unmatchedMedicines":["medicine names you could not confidently identify"],"summary":"brief overall safety summary","disclaimer":"Advisory screening via Gemini; verify against official product labels and current clinical references."}.',
  "Return empty arrays if no issues are found."
].join(" ");

function extractJsonFromText(rawText) {
  const cleaned = String(rawText || "")
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();
  if (!cleaned) {
    throw new Error("Empty response from Gemini");
  }
  try {
    return JSON.parse(cleaned);
  } catch (_) {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("Gemini returned non-JSON output");
    return JSON.parse(match[0]);
  }
}

function sanitizeDeidentifiedPayload(payload) {
  // Strip any accidental direct patient identifiers if ever passed
  if (!payload || typeof payload !== "object") return payload;
  const blocked = new Set([
    "patientName", "pName", "name_full", "address", "pAddress",
    "phone", "pPhone", "cnic", "email", "doctorName", "dName", "pmdc"
  ]);
  const walk = (val) => {
    if (Array.isArray(val)) return val.map(walk);
    if (val && typeof val === "object") {
      const out = {};
      for (const [k, v] of Object.entries(val)) {
        if (blocked.has(k)) continue;
        out[k] = walk(v);
      }
      return out;
    }
    return val;
  };
  return walk(payload);
}

async function requireUser(req, env) {
  const url = String(env?.SUPABASE_URL || "").replace(/\/$/, "");
  const key = String(env?.SUPABASE_ANON_KEY || "").trim();
  if (!url || !key) {
    return json({ error: "Server is missing SUPABASE_URL / SUPABASE_ANON_KEY" }, 500);
  }
  const auth = req.headers.get("authorization") || "";
  if (!/^Bearer\s+\S+/i.test(auth)) {
    return json({ error: "Please sign in again" }, 401);
  }
  try {
    const res = await fetch(`${url}/auth/v1/user`, {
      headers: {
        apikey: key,
        authorization: auth
      }
    });
    if (!res.ok) {
      return json({ error: "Please sign in again" }, 401);
    }
    const user = await res.json().catch(() => null);
    if (!user || !user.id) {
      return json({ error: "Please sign in again" }, 401);
    }
  } catch (_) {
    return json({ error: "Could not verify login" }, 502);
  }
  return null;
}

// ---- Backup AI, used only when Gemini fails ----
const BACKUP_URL = "https://api.orcarouter.ai/v1/chat/completions";
const BACKUP_MODEL = "deepseek/deepseek-v4.1-flash-1214-free";

async function generateBackupJson(env, systemInstruction, payload, temperature, maxOutputTokens) {
  const res = await fetch(BACKUP_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "authorization": "Bearer " + String(env.ORCAROUTER_API_KEY).trim()
    },
    body: JSON.stringify({
      model: BACKUP_MODEL,
      messages: [
        { role: "system", content: systemInstruction },
        { role: "user", content: JSON.stringify(payload ?? {}) }
      ],
      temperature,
      max_tokens: maxOutputTokens
    })
  });
  if (!res.ok) {
    const t = await res.text().catch(() => "");
    throw new Error("Backup HTTP " + res.status + " " + t.slice(0, 200));
  }
  const data = await res.json();
  return extractJsonFromText(data?.choices?.[0]?.message?.content);
}

// Tries Gemini first. If it fails for any reason, the same request goes to the backup.
async function generateWithFallback({ env, GoogleGenAIClass, systemInstruction, payload, temperature, maxOutputTokens }) {
  let geminiError;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const aiClient = createGeminiClient(GoogleGenAIClass, env);
      const model = String(env?.GEMINI_MODEL || DEFAULT_GEMINI_MODEL).trim() || DEFAULT_GEMINI_MODEL;
      return { data: await generateClinicalJson({ aiClient, model, systemInstruction, payload, temperature, maxOutputTokens }), backup: false };
    } catch (e) {
      geminiError = e;
      const retryable = /Gemini HTTP (429|500|503|504)/.test(String(e && e.message));
      if (!retryable) break;
      await new Promise((r) => setTimeout(r, 1500));
    }
  }
  if (!env?.ORCAROUTER_API_KEY) throw geminiError;
  console.error("Gemini failed, using backup:", geminiError && geminiError.message);
  try {
    const data = await generateBackupJson(env, systemInstruction, sanitizeDeidentifiedPayload(payload), temperature, maxOutputTokens);
    return { data, backup: true };
  } catch (backupError) {
    console.error("Backup AI error:", backupError && backupError.message);
    const err = new Error(String(geminiError && geminiError.message) + " | " + String(backupError && backupError.message));
    throw err;
  }
}

async function generateClinicalJson({ aiClient, model, systemInstruction, payload, temperature = 0.2, maxOutputTokens = 2400 }) {
  const safePayload = sanitizeDeidentifiedPayload(payload);
  const response = await aiClient.models.generateContent({
    model: model || DEFAULT_GEMINI_MODEL,
    contents: JSON.stringify(safePayload ?? {}),
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      temperature,
      maxOutputTokens
    }
  });
  const text = typeof response?.text === "string"
    ? response.text
    : (response?.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
  return extractJsonFromText(text);
}

function normalizeClinicalResult(kind, data) {
  const out = data && typeof data === "object" ? { ...data } : {};
  if (!Array.isArray(out.items)) out.items = [];

  if (kind === "qa" && !out.items.length && out.answerSummary) {
    out.items = [{
      name: "Medical Q&A Summary",
      detail: [out.answerSummary, ...(out.keyPoints || [])].filter(Boolean).join("\n• ")
    }];
  }
  if (kind === "report_summary" && !out.items.length && out.summary) {
    const abnormals = (out.abnormalFindings || [])
      .map((f) => `${f.parameter || "Finding"}: ${f.value || ""} (${f.significance || ""})`.trim())
      .join("\n");
    out.items = [{
      name: "Report Summary",
      detail: [out.summary, abnormals].filter(Boolean).join("\n\n")
    }];
  }
  if (kind === "drug_info" && !out.items.length && out.drugName) {
    out.items = [{
      name: `${out.drugName}${out.drugClass ? ` (${out.drugClass})` : ""}`,
      detail: [
        out.adultDosingConsiderations,
        out.renalHepaticAdjustment,
        out.pregnancyLactation
      ].filter(Boolean).join("\n")
    }];
  }
  if (kind === "patient_instructions" && !out.items.length && (out.englishInstructions || out.urduInstructions)) {
    const combined = [
      out.englishInstructions ? `Patient Instructions:\n${out.englishInstructions}` : "",
      out.urduInstructions ? `مریض کے لیے ہدایات:\n${out.urduInstructions}` : ""
    ].filter(Boolean).join("\n\n");
    out.items = [{
      name: "Patient Instructions (English + Urdu)",
      detail: combined,
      urdu: out.urduInstructions || ""
    }];
  }
  if (kind === "documentation" && !out.items.length && out.formattedNote) {
    out.items = [{
      name: out.title || "Clinical Note Draft",
      detail: out.formattedNote
    }];
  }

  return out;
}

function normalizeSafetyResult(data) {
  const out = data && typeof data === "object" ? { ...data } : {};
  const findings = Array.isArray(out.findings) ? out.findings : [];
  out.findings = findings.map((f) => ({
    ...f,
    source: "AI-generated via Gemini, verify against a current reference"
  }));
  if (!Array.isArray(out.unmatchedMedicines)) {
    out.unmatchedMedicines = [];
  }
  return out;
}

function createGeminiClient(GoogleGenAIClass, env) {
  const apiKey = String(env?.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server");
  }
  return new GoogleGenAIClass({ apiKey });
}

async function handleClinicalSupportRequest({ req, env, GoogleGenAIClass }) {
  if (req.method !== "POST") {
    return json({ error: "POST only" }, 405);
  }
  const denied = await requireUser(req, env);
  if (denied) return denied;

  let body;
  try {
    body = await req.json();
  } catch (_) {
    return json({ error: "Invalid JSON request body" }, 400);
  }

  const kind = String(body?.kind || "").trim();
  const systemInstruction = CLINICAL_SYSTEM_PROMPTS[kind];
  if (!systemInstruction) {
    return json({ error: "Unknown clinical support kind" }, 400);
  }

  const context = body?.context && typeof body.context === "object" ? body.context : {};
  if (kind === "qa" && !String(context.question || "").trim()) {
    return json({ error: "Please enter a medical question first." }, 400);
  }
  if (kind === "report_summary" && !String(context.reportText || "").trim() && !String(context.investigations || "").trim()) {
    return json({ error: "Please enter or paste a medical report or investigation text to summarize." }, 400);
  }
  if (kind === "drug_info" && !String(context.medicineQuery || "").trim()) {
    return json({ error: "Please enter or select a medicine name first." }, 400);
  }

  try {
    const { data: raw } = await generateWithFallback({
      env,
      GoogleGenAIClass,
      systemInstruction,
      payload: context,
      temperature: kind === "qa" || kind === "drug_info" ? 0.15 : 0.2,
      maxOutputTokens: 8192
    });
    return json(normalizeClinicalResult(kind, raw));
  } catch (e) {
    console.error("Gemini clinical-support error:", e && e.message);
    const missingKey = /GEMINI_API_KEY/i.test(String(e && e.message));
    return json(
      { error: missingKey ? "Server is missing GEMINI_API_KEY" : "AI service unavailable (" + (String(e && e.message).match(/(Gemini|Backup) HTTP \d+/g) || ["no valid reply"]).join(", ") + ")" },
      missingKey ? 500 : 502
    );
  }
}

async function handleDrugSafetyRequest({ req, env, GoogleGenAIClass }) {
  if (req.method !== "POST") {
    return json({ error: "POST only" }, 405);
  }
  const denied = await requireUser(req, env);
  if (denied) return denied;

  let body;
  try {
    body = await req.json();
  } catch (_) {
    return json({ error: "Invalid JSON request body" }, 400);
  }

  const medicines = Array.isArray(body?.medicines) ? body.medicines : [];
  if (!medicines.length) {
    return json({ error: "At least one prescribed or existing medicine is required" }, 400);
  }

  try {
    const { data: raw, backup } = await generateWithFallback({
      env,
      GoogleGenAIClass,
      systemInstruction: DRUG_SAFETY_SYSTEM_PROMPT,
      payload: body,
      temperature: 0.1,
      maxOutputTokens: 8192
    });
    const result = normalizeSafetyResult(raw);
    if (backup) {
      result.findings.forEach((f) => { f.source = "AI-generated via backup model (DeepSeek), verify against a current reference"; });
      result.disclaimer = "Advisory screening via backup AI (DeepSeek); verify against official product labels and current clinical references.";
    }
    return json(result);
  } catch (e) {
    console.error("Gemini drug-safety error:", e && e.message);
    const missingKey = /GEMINI_API_KEY/i.test(String(e && e.message));
    return json(
      { error: missingKey ? "Server is missing GEMINI_API_KEY" : "AI service unavailable (" + (String(e && e.message).match(/(Gemini|Backup) HTTP \d+/g) || ["no valid reply"]).join(", ") + ")" },
      missingKey ? 500 : 502
    );
  }
}

// ---- Minimal Gemini client (REST) so this file has no dependencies ----
class GoogleGenAI {
  constructor({ apiKey }) {
    this.models = {
      generateContent: async ({ model, contents, config = {} }) => {
        const generationConfig = {
          temperature: config.temperature,
          maxOutputTokens: config.maxOutputTokens,
          responseMimeType: config.responseMimeType
        };
        const body = {
          contents: [{ role: "user", parts: [{ text: String(contents) }] }],
          generationConfig
        };
        if (config.systemInstruction) body.systemInstruction = { parts: [{ text: String(config.systemInstruction) }] };
        const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent", {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify(body)
        });
        if (!res.ok) {
          const t = await res.text().catch(() => "");
          throw new Error("Gemini HTTP " + res.status + " " + t.slice(0, 200));
        }
        const data = await res.json();
        const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
        return { text, candidates: data?.candidates };
      }
    };
  }
}


async function proxySupabaseRequest(request, env) {
  const incoming = new URL(request.url);
  const upstreamPath = incoming.pathname.replace(/^\/supabase(?=\/|$)/, "") || "/";
  const configuredBase = String(env?.SUPABASE_URL || "").replace(/\/+$/, "");
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(configuredBase)) {
    return new Response(JSON.stringify({ error: "Supabase connection is not configured correctly on the server. Check the SUPABASE_URL Worker secret." }), {
      status: 503,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
    });
  }
  const upstreamUrl = new URL(upstreamPath + incoming.search, configuredBase);
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("content-length");
  headers.delete("cf-connecting-ip");
  headers.delete("cf-ipcountry");
  const init = { method: request.method, headers, redirect: "manual" };
  if (request.method !== "GET" && request.method !== "HEAD") init.body = request.body;
  const upstream = await fetch(upstreamUrl.toString(), init);
  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.delete("content-encoding");
  responseHeaders.delete("content-length");
  responseHeaders.set("cache-control", "no-store");
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders
  });
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);

    // Allow the installed Capacitor app to call the live API cross-origin.
    // Keep the allow-list narrow; the browser website remains same-origin.
    const origin = request.headers.get("Origin") || "";
    const allowedOrigins = new Set([
      "capacitor://localhost",
      "http://localhost",
      "https://localhost",
      "ionic://localhost"
    ]);
    const cors = {};
    if (allowedOrigins.has(origin)) {
      cors["access-control-allow-origin"] = origin;
      cors["access-control-allow-methods"] = "POST, OPTIONS";
      cors["access-control-allow-headers"] = "Authorization, Content-Type";
      cors["access-control-max-age"] = "86400";
      cors["vary"] = "Origin";
    }
    if (pathname.startsWith("/api/") && request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }
    const withCors = async (response) => {
      if (!Object.keys(cors).length) return response;
      const headers = new Headers(response.headers);
      for (const [key, value] of Object.entries(cors)) headers.set(key, value);
      return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
    };

    if (pathname === "/supabase" || pathname.startsWith("/supabase/")) {
      return proxySupabaseRequest(request, env);
    }
    if (pathname === "/api/clinical-support") {
      return withCors(await handleClinicalSupportRequest({ req: request, env, GoogleGenAIClass: GoogleGenAI }));
    }
    if (pathname === "/api/drug-safety-check") {
      return withCors(await handleDrugSafetyRequest({ req: request, env, GoogleGenAIClass: GoogleGenAI }));
    }
    if (pathname.startsWith("/api/")) return withCors(json({ error: "Not found" }, 404));

    // Resolve clean landing-page URLs (for example /blog) to their real HTML files.
    if (request.method === "GET" || request.method === "HEAD") {
      const cleanPath = pathname.replace(/\/+$/, "") || "/";
      if (cleanPath === "/") {
        return env.ASSETS.fetch(new Request(new URL("/index.html" + new URL(request.url).search, request.url), request));
      }
      if (!cleanPath.split("/").pop().includes(".")) {
        const target = new URL(cleanPath + ".html" + new URL(request.url).search, request.url);
        return env.ASSETS.fetch(new Request(target, request));
      }
    }
    return env.ASSETS.fetch(request);
  }
};
