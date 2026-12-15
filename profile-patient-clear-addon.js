/* MediAssist AI — Per-browser doctor profile + patient/section clear controls */
(() => {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const doctorIds = [
    "dName", "dDegree", "dDeg", "dReg", "dPhone", "dClinic",
    "dHosp", "dSpecialty", "dTimings", "dAddr", "dSpecialties"
  ];
  const patientIds = [
    "pName", "pAge", "pDate", "pSex", "pWeight", "pBP", "pHR",
    "pSpO2", "pTemp", "pAddress", "pAllergies", "pPhone", "pPregnancy",
    "pHistory", "symptomInput", "hpi", "examText", "ddxText", "ixEntry",
    "ixText", "planText", "finalDiagnosisInput", "resultName", "resultDate",
    "resultLab", "resultValue", "resultUnits", "resultRange", "resultStatus",
    "resultInterpretation", "resultFile", "followup", "advice",
    "safetyDiagnosis", "safetyEgfr", "safetyAllergies", "safetyHomeMeds",
    "safetyPregnancy", "safetyTrimester", "safetyLactation", "safetyLiver",
    "safetyLiverSeverity", "safetyKidney", "safetyHeart"
  ];

  function fire(el) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function clearElement(el) {
    if (!el || el.disabled || el.type === "button" || el.type === "submit") return;
    if (el.type === "file") {
      el.value = "";
    } else if (el.tagName === "SELECT") {
      if (el.multiple) [...el.options].forEach(o => o.selected = false);
      else el.selectedIndex = 0;
    } else if (el.type === "checkbox" || el.type === "radio") {
      el.checked = false;
    } else {
      el.value = "";
    }
    fire(el);
  }

  function clearDoctorProfile() {
    if (!confirm("Remove all doctor profile details saved in this browser? This cannot be undone.")) return;
    doctorIds.forEach(id => clearElement(document.getElementById(id)));
    try { localStorage.removeItem("clinicalDeskDoctor"); } catch (_) {}
    const msg = $("#profileMsg");
    if (msg) msg.textContent = "Doctor profile cleared. Enter your own details and select Save profile.";
    if (typeof window.render === "function") window.render();
    $("#refreshPreview")?.click();
  }

  function clearCurrentPatientForm() {
    const newCase = $("#newCase");
    if (newCase) {
      newCase.click();
      patientIds.forEach(id => clearElement(document.getElementById(id)));
    } else {
      patientIds.forEach(id => clearElement(document.getElementById(id)));
      const meds = $("#medicines");
      if (meds) meds.innerHTML = "";
    }
    try {
      localStorage.removeItem("mediassistPatients");
      localStorage.removeItem("mediassistInvestigationResults");
    } catch (_) {}
    $("#patientSearch") && ($("#patientSearch").value = "");
    $("#patientSearchResults") && ($("#patientSearchResults").textContent = "Saved patient records have been cleared from this browser.");
    $("#savedInvestigationResults") && ($("#savedInvestigationResults").textContent = "Saved investigation results have been cleared from this browser.");
    alert("Current patient/encounter details and locally saved patient and investigation records have been cleared from this browser. Doctor profile was not changed.");
  }

  function clearPanel(panel) {
    const heading = $("h2", panel)?.textContent?.trim() || "this section";
    if (!confirm(`Clear the entered details in ${heading}?`)) return;

    $$('[data-remove]', panel).forEach(button => button.click());
    $$('[data-remove-dx]', panel).forEach(button => button.click());
    $$('input, textarea, select', panel).forEach(clearElement);

    if ($("#symptomChips", panel)) $("#symptomChips", panel).innerHTML = "";
    if ($("#finalDiagnosisList", panel)) $("#finalDiagnosisList", panel).textContent = "No final diagnoses selected.";
    if ($("#safetyResults", panel)) $("#safetyResults", panel).innerHTML = "";
    if ($("#safetyStatus", panel)) $("#safetyStatus", panel).textContent = "No check has been run.";
    if ($("#patientSearchResults", panel)) $("#patientSearchResults", panel).textContent = "";
    if ($("#savedInvestigationResults", panel)) $("#savedInvestigationResults", panel).innerHTML = "";

    if ($("#medicines", panel)) {
      $("#medicines", panel).innerHTML = "";
      $("#addMedicine")?.click();
    }
    if (typeof window.updateClinical === "function") window.updateClinical();
    if (typeof window.renderFinalDiagnoses === "function") window.renderFinalDiagnoses();
    $("#refreshPreview")?.click();
    document.body.dispatchEvent(new Event("input", { bubbles: true }));
  }

  function addButton(parent, label, className, handler) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = className;
    b.textContent = label;
    b.addEventListener("click", handler);
    parent.append(b);
    return b;
  }

  function setup() {
    const panels = $$(".workspace > .panel");
    if (!panels.length) return;

    const savedProfile = (() => {
      try { return localStorage.getItem("clinicalDeskDoctor"); } catch (_) { return null; }
    })();
    if (!savedProfile) {
      doctorIds.forEach(id => clearElement(document.getElementById(id)));
      const msg = $("#profileMsg");
      if (msg) msg.textContent = "Enter your own doctor details and select Save profile. Details are stored only in this browser.";
    }

    const doctorPanel = panels[0];
    if (doctorPanel && !$("#clearDoctorProfile")) {
      const head = $(".panel-head", doctorPanel);
      if (head) {
        const clear = addButton(head, "Clear doctor profile", "danger", clearDoctorProfile);
        clear.id = "clearDoctorProfile";
      }
    }

    const patientPanel = panels.find(p => /Patient details/i.test($("h2", p)?.textContent || ""));
    if (patientPanel && !$("#clearAllPatientData")) {
      const head = $(".panel-head", patientPanel);
      if (head) {
        const clear = addButton(head, "Clear all patient data", "danger", clearCurrentPatientForm);
        clear.id = "clearAllPatientData";
      }
    }

    panels.slice(1).forEach(panel => {
      if ($(".mai-clear-section", panel)) return;
      const actions = document.createElement("div");
      actions.className = "mai-clear-actions";
      const btn = addButton(actions, "Clear this section", "danger mai-clear-section", () => clearPanel(panel));
      btn.setAttribute("aria-label", `Clear ${$("h2", panel)?.textContent?.trim() || "section"}`);
      panel.append(actions);
    });
  }

  function styles() {
    if ($("#maiClearControlsStyle")) return;
    const s = document.createElement("style");
    s.id = "maiClearControlsStyle";
    s.textContent = `
      #clearDoctorProfile,#clearAllPatientData{margin-left:8px}
      .mai-clear-actions{display:flex;justify-content:flex-end;margin-top:14px;padding-top:10px;border-top:1px solid #e5eceb}
      .mai-clear-section{font-size:13px}
      @media(max-width:600px){
        #clearDoctorProfile,#clearAllPatientData{margin:7px 0 0;width:100%}
        .panel-head{flex-wrap:wrap;align-items:flex-start}
        .mai-clear-actions .mai-clear-section{width:100%}
      }
    `;
    document.head.appendChild(s);
  }

  function init() {
    styles();
    setup();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
