(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const v = (id) => ($(id)?.value || "").trim();

  function addStyles() {
    if ($("maiGeminiStyles")) return;
    const style = document.createElement("style");
    style.id = "maiGeminiStyles";
    style.textContent = `
      .mai-ai-shell{margin-top:14px;border:1px solid #d5e5e7;border-radius:14px;padding:14px;background:#f8fbfc}
      .mai-ai-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:8px}
      .mai-ai-head h3{margin:0;font-size:15px;color:#102b3f}
      .mai-ai-badge{font-size:11px;font-weight:700;padding:3px 9px;border-radius:999px;background:#dff4f1;color:#087e82;border:1px solid #b8e3dd}
      .mai-ai-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}
      .mai-ai-tabs button{padding:7px 11px;font-size:13px;border-radius:9px}
      .mai-ai-tabs button.active{background:#102b3f;color:#fff}
      .mai-ai-tool{background:#fff;border:1px solid #dce5eb;border-radius:12px;padding:12px;margin-top:8px}
      .mai-ai-tool label{display:block;font-weight:600;font-size:13px;margin-bottom:5px}
      .mai-ai-tool input,.mai-ai-tool select,.mai-ai-tool textarea{width:100%;padding:9px 11px;border:1px solid #dce5eb;border-radius:9px;background:#fff}
      .mai-ai-tool textarea{min-height:84px;resize:vertical}
      .mai-ai-chips{display:flex;gap:6px;flex-wrap:wrap;margin:8px 0}
      .mai-ai-chips button{padding:5px 10px;font-size:12px;border-radius:999px}
      .mai-ai-card{background:#fff;border:1px solid #dce5eb;border-radius:12px;padding:12px;margin-top:10px}
      .mai-ai-card h4{margin:0 0 6px;font-size:14.5px;color:#102b3f}
      .mai-ai-card ul{margin:6px 0 8px 18px;padding:0}
      .mai-ai-card li{margin:3px 0}
      .mai-ai-card pre{white-space:pre-wrap;font-family:inherit;margin:6px 0;background:#f7fafb;padding:10px;border-radius:8px;border:1px solid #e5eef2}
      .mai-ai-card .urdu{margin-top:8px;padding:10px 12px;background:#f7fbfa;border:1px solid #cfe6e2;border-radius:9px}
      .mai-ai-disclaimer{margin-top:8px;font-size:12px;color:#64748b}
    `;
    document.head.appendChild(style);
  }

  async function postJsonEndpoint(endpointName, payload) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      throw new Error("You are currently offline. Gemini AI requires an internet connection; offline medicines search and prescription printing remain available.");
    }
    const headers = window.MediAssistAuth
      ? await window.MediAssistAuth.headers({ "Content-Type": "application/json" })
      : { "Content-Type": "application/json" };

    // Packaged Capacitor/Electron apps run on an app-local origin, so route AI calls to the live MediAssist API.
    const protocol = String(window.location.protocol || "");
    // Android/iOS Capacitor WebViews commonly report http: as their URL scheme.
    // Detect the native runtime using Capacitor's API, not the URL protocol.
    const capacitor = window.Capacitor;
    const isNativeCapacitor = !!(
      capacitor &&
      typeof capacitor.isNativePlatform === "function" &&
      capacitor.isNativePlatform()
    );
    // Electron's custom mediassist:// protocol proxies /api locally.
    const isElectronApp = protocol === "mediassist:";
    const apiBase = isNativeCapacitor ? "https://getmediassist.online" : "";
    const urls = [apiBase + `/api/${endpointName}`];
    let lastError = null;

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      try {
        const res = await fetch(url, {
          method: "POST",
          headers,
          body: JSON.stringify(payload)
        });
        const raw = await res.text();
        const contentType = (res.headers.get("content-type") || "").toLowerCase();
        const looksHtml = /^\s*</.test(raw) && !contentType.includes("application/json");
        if ((res.status === 404 || res.status === 405 || looksHtml) && i < urls.length - 1) {
          continue;
        }
        let data;
        try {
          data = JSON.parse(raw);
        } catch (_) {
          throw new Error(
            res.status === 404
              ? "AI backend endpoint is not deployed on this host."
              : `AI service sent an unexpected reply (HTTP ${res.status})`
          );
        }
        if (!res.ok) {
          throw new Error(data.error || `AI request failed (HTTP ${res.status})`);
        }
        return data;
      } catch (err) {
        lastError = err;
        if (i === urls.length - 1) throw err;
      }
    }
    throw lastError || new Error("AI service unavailable");
  }

  function ctx(extra) {
    const meds = typeof medicineData === "function"
      ? medicineData().map((m) => ({
          name: m.name,
          strength: m.strength,
          form: m.form,
          route: m.route,
          dose: m.dose,
          frequency: m.frequency,
          duration: m.duration,
          meal: m.meal,
          urdu: m.urdu
        }))
      : [...document.querySelectorAll("#medicinesContainer .med-card")].map((card) => ({
          name: card.querySelector(".m-name")?.value?.trim() || "",
          strength: card.querySelector(".m-strength")?.value?.trim() || "",
          form: card.querySelector(".m-form")?.value || "",
          route: card.querySelector(".m-route")?.value || "",
          dose: card.querySelector(".m-dose")?.value?.trim() || "",
          frequency: card.querySelector(".m-freq")?.value?.trim() || "",
          duration: card.querySelector(".m-dur")?.value?.trim() || ""
        })).filter((m) => m.name);

    const symptomsList = typeof selectedSymptoms !== "undefined" && typeof SYMPTOM_DB !== "undefined"
      ? [...selectedSymptoms].map((k) => SYMPTOM_DB.find((x) => x.key === k)?.label).filter(Boolean)
      : [...document.querySelectorAll("#activeSymptomChips .chip")].map((c) => c.textContent.replace(/×$/, "").trim()).filter(Boolean);

    return Object.assign(
      {
        age: v("pAge"),
        sex: v("pSex"),
        weight_kg: v("pWeight"),
        vitals: {
          bp: v("pBP"),
          hr: v("pHR"),
          spo2: v("pSpO2"),
          temp: v("pTemp")
        },
        allergies: v("safetyAllergies") || v("pAllergies"),
        history: v("pHistory"),
        symptoms: symptomsList,
        hpi: v("hpiInput"),
        examination: v("examText"),
        investigations: v("ixText"),
        working_diagnosis: v("ddxText"),
        final_diagnosis: v("finalDiagnosisInput"),
        management_plan: v("planText"),
        followup: v("followupInput"),
        advice: v("adviceInput"),
        medicines: meds
      },
      extra || {}
    );
  }

  window.MediAssistAI = {
    postJsonEndpoint,
    ctx
  };

  function appendToField(targetId, text) {
    const el = $(targetId);
    if (!el || !text) return;
    el.value = (el.value ? el.value.trimEnd() + "\n" : "") + text.trim();
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function addListSection(parent, title, items) {
    if (!Array.isArray(items) || !items.length) return;
    const h = document.createElement("strong");
    h.textContent = title;
    const ul = document.createElement("ul");
    items.forEach((item) => {
      const li = document.createElement("li");
      li.textContent = String(item);
      ul.appendChild(li);
    });
    parent.append(h, ul);
  }

  function addDisclaimer(parent, text) {
    const d = document.createElement("div");
    d.className = "mai-ai-disclaimer";
    d.textContent = text || "Advisory only — must be reviewed and approved by the treating doctor.";
    parent.appendChild(d);
  }

  function renderResult(kind, d, target) {
    const out = $("aiOut");
    out.innerHTML = "";

    if (kind === "differential" || kind === "management") {
      (d.items || []).forEach((it) => {
        const x = document.createElement("div");
        x.className = "ai";
        const b = document.createElement("b");
        b.textContent = it.name + (it.likelihood ? " (" + it.likelihood + ")" : "");
        const p = document.createElement("div");
        p.textContent = it.reason || it.detail || "";
        const add = document.createElement("button");
        add.type = "button";
        add.className = "secondary";
        add.textContent = "Add";
        add.onclick = () => {
          appendToField(target, it.name + (kind === "management" && it.detail ? " — " + it.detail : ""));
          add.disabled = true;
        };
        x.append(b, p, add);
        out.appendChild(x);
      });
      if (Array.isArray(d.redFlags) && d.redFlags.length) {
        const card = document.createElement("div");
        card.className = "mai-ai-card";
        addListSection(card, "Red flags needing urgent review / referral", d.redFlags);
        out.appendChild(card);
      }
      if (Array.isArray(d.missingInfo) && d.missingInfo.length) {
        const card = document.createElement("div");
        card.className = "mai-ai-card";
        addListSection(card, "Missing clinical details to clarify", d.missingInfo);
        out.appendChild(card);
      }
      addDisclaimer(out, d.disclaimer);
      return;
    }

    const card = document.createElement("div");
    card.className = "mai-ai-card";

    if (kind === "qa") {
      const h = document.createElement("h4");
      h.textContent = "Medical Q&A Response";
      const p = document.createElement("p");
      p.textContent = d.answerSummary || "";
      card.append(h, p);
      addListSection(card, "Key Clinical Points", d.keyPoints);
      addListSection(card, "Cautions & Limitations", d.cautions);
      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "secondary";
      addBtn.textContent = "Add answer to Management / Plan";
      addBtn.onclick = () => {
        appendToField("planText", [d.answerSummary, ...(d.keyPoints || []).map((k) => "- " + k)].filter(Boolean).join("\n"));
        addBtn.disabled = true;
      };
      card.appendChild(addBtn);
    } else if (kind === "report_summary") {
      const h = document.createElement("h4");
      h.textContent = "Medical Report Summary";
      const p = document.createElement("p");
      p.textContent = d.summary || "";
      card.append(h, p);
      if (Array.isArray(d.abnormalFindings) && d.abnormalFindings.length) {
        addListSection(
          card,
          "Highlighted Findings",
          d.abnormalFindings.map((f) => `${f.parameter || "Parameter"}: ${f.value || ""} — ${f.significance || ""}`)
        );
      }
      addListSection(card, "Suggested Clinical Correlation / Next Steps", d.suggestedNextSteps);
      const btnRow = document.createElement("div");
      btnRow.className = "btnrow";
      const addIx = document.createElement("button");
      addIx.type = "button";
      addIx.className = "secondary";
      addIx.textContent = "Add summary to Investigations";
      addIx.onclick = () => {
        const lines = [d.summary, ...(d.abnormalFindings || []).map((f) => `${f.parameter}: ${f.value} (${f.significance})`)].filter(Boolean).join("\n");
        appendToField("ixText", lines);
        addIx.disabled = true;
      };
      btnRow.appendChild(addIx);
      card.appendChild(btnRow);
    } else if (kind === "drug_info") {
      const h = document.createElement("h4");
      h.textContent = (d.drugName || "Drug Information") + (d.drugClass ? ` · ${d.drugClass}` : "");
      card.appendChild(h);
      addListSection(card, "Common Indications", d.commonIndications);
      const fields = [
        ["Dosing Considerations", d.adultDosingConsiderations],
        ["Renal / Hepatic Adjustment", d.renalHepaticAdjustment],
        ["Pregnancy & Lactation", d.pregnancyLactation]
      ];
      fields.forEach(([label, val]) => {
        if (!val) return;
        const p = document.createElement("p");
        const b = document.createElement("strong");
        b.textContent = label + ": ";
        p.append(b, document.createTextNode(val));
        card.appendChild(p);
      });
      addListSection(card, "Key Contraindications", d.keyContraindications);
      addListSection(card, "Common Side Effects", d.commonSideEffects);
      addListSection(card, "Monitoring", d.monitoring);
    } else if (kind === "patient_instructions") {
      const h = document.createElement("h4");
      h.textContent = "Patient Instructions (English & Urdu)";
      card.appendChild(h);
      if (d.englishInstructions) {
        const bEn = document.createElement("strong");
        bEn.textContent = "English Instructions";
        const preEn = document.createElement("pre");
        preEn.textContent = d.englishInstructions;
        card.append(bEn, preEn);
      }
      if (Array.isArray(d.redFlagsEnglish) && d.redFlagsEnglish.length) {
        addListSection(card, "Warning Signs (English)", d.redFlagsEnglish);
      }
      if (d.urduInstructions) {
        const bUr = document.createElement("strong");
        bUr.textContent = "Urdu Instructions (اردو ہدایات)";
        const urBox = document.createElement("div");
        urBox.className = "urdu";
        urBox.dir = "rtl";
        urBox.textContent = d.urduInstructions;
        card.append(bUr, urBox);
      }
      if (Array.isArray(d.redFlagsUrdu) && d.redFlagsUrdu.length) {
        const urWarn = document.createElement("div");
        urWarn.className = "urdu";
        urWarn.dir = "rtl";
        urWarn.textContent = "فوری طبی علامات: " + d.redFlagsUrdu.join(" • ");
        card.appendChild(urWarn);
      }
      const addAdviceBtn = document.createElement("button");
      addAdviceBtn.type = "button";
      addAdviceBtn.className = "secondary";
      addAdviceBtn.style.marginTop = "10px";
      addAdviceBtn.textContent = "Add EN + Urdu instructions to Advice / Precautions";
      addAdviceBtn.onclick = () => {
        const block = [
          d.englishInstructions,
          d.redFlagsEnglish?.length ? "Seek urgent care if: " + d.redFlagsEnglish.join("; ") : "",
          d.urduInstructions,
          d.redFlagsUrdu?.length ? "فوری طبی علامات: " + d.redFlagsUrdu.join("؛ ") : ""
        ].filter(Boolean).join("\n\n");
        appendToField("adviceInput", block);
        addAdviceBtn.disabled = true;
      };
      card.appendChild(addAdviceBtn);
    } else if (kind === "documentation") {
      const h = document.createElement("h4");
      h.textContent = d.title || "Clinical Documentation Draft";
      const pre = document.createElement("pre");
      pre.textContent = d.formattedNote || "";
      card.append(h, pre);
      const row = document.createElement("div");
      row.className = "btnrow";
      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "secondary";
      copyBtn.textContent = "Copy note";
      copyBtn.onclick = () => {
        navigator.clipboard?.writeText(d.formattedNote || "").then(() => {
          copyBtn.textContent = "Copied";
          setTimeout(() => (copyBtn.textContent = "Copy note"), 1500);
        });
      };
      const addPlanBtn = document.createElement("button");
      addPlanBtn.type = "button";
      addPlanBtn.className = "secondary";
      addPlanBtn.textContent = "Add to Management / Advice";
      addPlanBtn.onclick = () => {
        appendToField("planText", d.formattedNote || "");
        addPlanBtn.disabled = true;
      };
      row.append(copyBtn, addPlanBtn);
      card.appendChild(row);
    }

    addDisclaimer(card, d.disclaimer);
    out.appendChild(card);
  }

  function mount() {
    const examField = $("examText");
    // The current clinical workspace uses .field-grid, not .clinical-grid.
    // Mount the Gemini panel immediately before the examination findings fields.
    const examFields = examField?.closest(".field-grid");
    if (!examFields || $("maiGeminiShell")) return;

    addStyles();

    examFields.insertAdjacentHTML(
      "beforebegin",
      `
      <div class="mai-ai-shell" id="maiGeminiShell">
        <div class="mai-ai-head">
          <h3>Gemini Clinical Decision Support</h3>
          <span class="mai-ai-badge">Google Gemini · Doctor Review Required</span>
        </div>
        <div class="btnrow">
          <button type="button" id="aiDx" class="secondary">AI differential diagnosis</button>
          <button type="button" id="aiMg" class="secondary">AI management suggestions</button>
          <button type="button" id="aiInstQuick" class="secondary">EN + Urdu patient instructions</button>
        </div>
        <div class="mai-ai-tabs" id="aiToolTabs" role="tablist" aria-label="Additional Gemini clinical tools">
          <button type="button" class="secondary" data-ai-tool="qa">Medical Q&amp;A</button>
          <button type="button" class="secondary" data-ai-tool="report">Report Summary</button>
          <button type="button" class="secondary" data-ai-tool="drug">Drug Info</button>
          <button type="button" class="secondary" data-ai-tool="doc">Clinical Note Draft</button>
        </div>
        <div id="aiToolPanel" style="display:none"></div>
        <div class="btnrow" style="margin-top:6px"><span class="hint" id="aiSt" role="status"></span></div>
        <div id="aiOut"></div>
        <p class="hint" style="margin-bottom:0">AI output is advisory support for the licensed treating doctor based on de-identified data (never sends patient name, address, phone, CNIC, or doctor profile).</p>
      </div>
      `
    );

    let activeTool = null;

    async function run(kind, target, extraContext) {
      $("aiSt").textContent = "Analyzing with Gemini…";
      $("aiOut").innerHTML = "";
      try {
        const data = await postJsonEndpoint("clinical-support", {
          kind,
          context: ctx(extraContext)
        });
        renderResult(kind, data, target);
        $("aiSt").textContent = "Review Gemini suggestions carefully before accepting into the medical record.";
      } catch (e) {
        $("aiSt").textContent = "AI unavailable: " + e.message;
      }
    }

    function openTool(tool) {
      const panel = $("aiToolPanel");
      const tabs = [...document.querySelectorAll("#aiToolTabs button")];
      if (activeTool === tool) {
        activeTool = null;
        panel.style.display = "none";
        panel.innerHTML = "";
        tabs.forEach((b) => b.classList.remove("active"));
        return;
      }
      activeTool = tool;
      tabs.forEach((b) => b.classList.toggle("active", b.dataset.aiTool === tool));
      panel.style.display = "block";

      if (tool === "qa") {
        panel.innerHTML = `
          <div class="mai-ai-tool">
            <label for="aiQaInput">Clinical / Medical Question (uses de-identified case context automatically)</label>
            <textarea id="aiQaInput" placeholder="e.g. First-line empirical antibiotic considerations for uncomplicated cystitis in non-pregnant adults?"></textarea>
            <div class="btnrow"><button type="button" id="aiQaRun">Ask Gemini</button></div>
          </div>`;
        $("aiQaRun").onclick = () => run("qa", "planText", { question: v("aiQaInput") });
      } else if (tool === "report") {
        panel.innerHTML = `
          <div class="mai-ai-tool">
            <label for="aiRepInput">Paste Medical / Lab / Imaging Report Text (omit patient identifiers)</label>
            <textarea id="aiRepInput" placeholder="Paste CBC, LFT, RFT, HbA1c, imaging report, or discharge summary..."></textarea>
            <div class="btnrow">
              <button type="button" class="secondary" id="aiRepPull">Load from Investigation fields</button>
              <button type="button" id="aiRepRun">Summarize report</button>
            </div>
          </div>`;
        $("aiRepPull").onclick = () => {
          const pulled = [
            v("resultName") ? `Test: ${v("resultName")}` : "",
            v("resultValue") ? `Result: ${v("resultValue")} ${v("resultUnits")}`.trim() : "",
            v("resultRange") ? `Reference: ${v("resultRange")}` : "",
            v("resultStatus") && v("resultStatus") !== "Not classified" ? `Status: ${v("resultStatus")}` : "",
            v("ixText") ? `Investigations/Plan:\n${v("ixText")}` : ""
          ].filter(Boolean).join("\n");
          if (pulled) $("aiRepInput").value = pulled;
        };
        $("aiRepRun").onclick = () => run("report_summary", "ixText", { reportText: v("aiRepInput") });
      } else if (tool === "drug") {
        const currentMeds = typeof window.medicineData === "function"
          ? [...new Set(window.medicineData().map((m) => m.name).filter(Boolean))]
          : [];
        panel.innerHTML = `
          <div class="mai-ai-tool">
            <label for="aiDrugInput">Medicine / Generic Name for Pharmacology Lookup</label>
            <input id="aiDrugInput" list="medList" placeholder="Type medicine name e.g. Amoxicillin, Metformin, Losartan">
            <div class="mai-ai-chips" id="aiDrugChips"></div>
            <div class="btnrow"><button type="button" id="aiDrugRun">Get Drug Information</button></div>
          </div>`;
        const chips = $("aiDrugChips");
        currentMeds.forEach((name) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "secondary";
          b.textContent = name;
          b.onclick = () => { $("aiDrugInput").value = name; };
          chips.appendChild(b);
        });
        $("aiDrugRun").onclick = () => run("drug_info", "planText", { medicineQuery: v("aiDrugInput") });
      } else if (tool === "doc") {
        panel.innerHTML = `
          <div class="mai-ai-tool">
            <label for="aiDocStyle">Clinical Document Format (de-identified draft from entered fields)</label>
            <select id="aiDocStyle">
              <option value="soap">SOAP Note (Subjective, Objective, Assessment, Plan)</option>
              <option value="consultation">Consultation Summary</option>
              <option value="referral">Specialist Referral Letter Draft</option>
            </select>
            <div class="btnrow" style="margin-top:8px"><button type="button" id="aiDocRun">Draft Clinical Document</button></div>
          </div>`;
        $("aiDocRun").onclick = () => run("documentation", "planText", { noteStyle: v("aiDocStyle") });
      }
    }

    $("aiDx").onclick = () => run("differential", "ddxText");
    $("aiMg").onclick = () => run("management", "planText");
    $("aiInstQuick").onclick = () => run("patient_instructions", "adviceInput");
    document.querySelectorAll("#aiToolTabs button").forEach((b) => {
      b.onclick = () => openTool(b.dataset.aiTool);
    });

    // Also update the static placeholder notes inside Panel 5 (#diagnosisResultsPanel)
    const diagPanel = $("diagnosisResultsPanel");
    if (diagPanel) {
      diagPanel.querySelectorAll(".clinical-card p.muted").forEach((p) => {
        if (/Use the configured AI clinical analysis service/i.test(p.textContent || "")) {
          p.textContent = "Connected to Google Gemini clinical decision support in Step 4 above. All suggestions require manual review by the treating doctor.";
        }
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }
})();
