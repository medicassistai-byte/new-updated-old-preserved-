(function () {
      "use strict";

      const $ = id => document.getElementById(id);

      /* ========================================================================
         1. SAFE SANDBOXED STORAGE (localStorage with In-Memory Fallback)
         ======================================================================== */
      const memoryStore = {};
      const safeStore = {
        mode: "localStorage",
        get(key, fallback = null) {
          try {
            const val = window.localStorage.getItem(key);
            return val !== null ? val : (key in memoryStore ? memoryStore[key] : fallback);
          } catch (err) {
            this.mode = "in-memory (sandboxed)";
            return key in memoryStore ? memoryStore[key] : fallback;
          }
        },
        set(key, val) {
          memoryStore[key] = val;
          try {
            window.localStorage.setItem(key, val);
          } catch (err) {
            this.mode = "in-memory (sandboxed)";
          }
        },
        remove(key) {
          delete memoryStore[key];
          try {
            window.localStorage.removeItem(key);
          } catch (err) {
            this.mode = "in-memory (sandboxed)";
          }
        }
      };

      const STORAGE_KEYS = {
        doctor: "mediassest_doctor_v2",
        patients: "mediassest_patients_v2",
        appointments: "mediassest_appointments_v2",
        prescriptions: "mediassest_prescriptions_v2",
        labs: "mediassest_labs_v2",
        billing: "mediassest_billing_v2",
        expenses: "mediassest_expenses_v2",
        activity: "mediassest_activity_v2"
      };

      function readJSON(key, fallback) {
        try {
          const raw = safeStore.get(key, null);
          return raw ? JSON.parse(raw) : fallback;
        } catch (e) {
          return fallback;
        }
      }

      function writeJSON(key, data) {
        safeStore.set(key, JSON.stringify(data));
      }

      /* ========================================================================
         2. HELPERS, TOAST & ACTIVITY LOG
         ======================================================================== */
      function escapeHTML(str) {
        return String(str ?? "").replace(/[&<>"']/g, ch => ({
          "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
        }[ch]));
      }

      function val(id) {
        const el = $(id);
        return el ? el.value.trim() : "";
      }

      function todayISO() {
        return new Date().toISOString().slice(0, 10);
      }

      let toastTimer = null;
      function toast(msg) {
        const el = $("toast");
        if (!el) return;
        el.textContent = msg;
        el.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove("show"), 3000);
      }

      function addActivity(message) {
        const logs = readJSON(STORAGE_KEYS.activity, []);
        logs.unshift({
          id: Date.now(),
          time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          date: todayISO(),
          message
        });
        if (logs.length > 50) logs.length = 50;
        writeJSON(STORAGE_KEYS.activity, logs);
        renderActivity();
      }

      /* ========================================================================
         3. WINGED MEDICAL CADUCEUS EMBLEM & CLINICAL KNOWLEDGE BASES
         ======================================================================== */
      const CADUCEUS_SVG = `<img src="medical-caduceus.png" alt="MediAssist medical caduceus" style="width:100%;height:100%;object-fit:contain">`

      const SYMPTOM_DB = [
        {
          key: "fever", label: "Fever", terms: ["fever", "pyrexia", "febrile", "chills"],
          exam: ["Temperature, general appearance & hydration status", "Pulse, BP, respiratory rate & SpO₂", "Skin rash, petechiae, jaundice or pallor", "Throat, chest & abdominal examination (hepatosplenomegaly)"],
          ddx: ["Viral syndrome / URTI", "Dengue fever (epidemiology dependent)", "Malaria", "Enteric fever", "Urinary tract infection", "Pneumonia"],
          ix: ["CBC with differential & platelets", "Malaria RDT / MP smear", "Dengue NS1 / IgM (day-dependent)", "Urine R/E ± culture", "Blood culture before antibiotics if sepsis/enteric suspected"],
          mg: ["Assess hydration, perfusion & sepsis red flags", "Antipyretic dosed by weight/age after checking liver status", "Avoid NSAIDs/aspirin if dengue or bleeding risk suspected", "Avoid empiric antibiotics without clear bacterial focus"]
        },
        {
          key: "cough", label: "Cough", terms: ["cough", "coughing", "sputum", "phlegm"],
          exam: ["Respiratory rate, SpO₂ & work of breathing", "Chest inspection, percussion & auscultation (wheeze/crackles)", "ENT & pharynx inspection", "Assess duration, night sweats, weight loss & TB contact"],
          ddx: ["Acute viral bronchitis / URTI", "Community-acquired pneumonia", "Asthma / COPD exacerbation", "Pulmonary tuberculosis (if ≥ 2 weeks)", "GERD / post-nasal drip"],
          ix: ["Pulse oximetry (SpO₂)", "Chest X-ray PA view", "CBC & CRP if bacterial pneumonia suspected", "Sputum AFB / GeneXpert if persistent cough"],
          mg: ["Maintain hydration & steam/saline soothing measures", "Bronchodilator therapy if wheeze/bronchospasm present", "Targeted antibiotic only when bacterial pneumonia established", "Screen persistent cough (>2 weeks) for TB"]
        },
        {
          key: "sob", label: "Shortness of breath", terms: ["sob", "shortness of breath", "dyspnea", "breathlessness"],
          exam: ["Airway patency, respiratory effort & ability to speak sentences", "Continuous SpO₂, respiratory rate, pulse & BP", "Chest auscultation for crackles, wheeze or silent chest", "JVP, peripheral oedema & calf tenderness"],
          ddx: ["Acute asthma / COPD exacerbation", "Pneumonia", "Acute decompensated heart failure", "Pulmonary embolism", "Severe anaemia"],
          ix: ["Pulse oximetry & 12-lead ECG", "Chest X-ray", "CBC, RFTs & serum electrolytes", "Troponin / BNP / D-dimer based on clinical probability"],
          mg: ["Stabilize ABCs; administer supplemental oxygen if hypoxaemic", "Urgent nebulization if acute bronchospasm", "Immediate hospital referral for severe distress, cyanosis or shock"]
        },
        {
          key: "chest", label: "Chest pain", terms: ["chest pain", "cp", "chest tightness", "angina"],
          exam: ["Vital signs, bilateral BP & SpO₂", "Cardiovascular & peripheral pulse examination", "Respiratory auscultation", "Chest wall palpation for localized tenderness"],
          ddx: ["Acute coronary syndrome (ACS)", "Pulmonary embolism", "Aortic dissection", "Pneumothorax", "GERD / oesophagitis", "Musculoskeletal costochondritis"],
          ix: ["Immediate 12-lead ECG (repeat in 15–30 min if ongoing pain)", "High-sensitivity Troponin", "Chest X-ray"],
          mg: ["Rule out life-threatening cardiac/vascular causes first", "Emergency transfer for ischaemic ECG changes or haemodynamic instability", "Document onset, radiation, character & diaphoresis"]
        },
        {
          key: "abd", label: "Abdominal pain", terms: ["abdominal pain", "abd pain", "stomach pain", "epigastric pain"],
          exam: ["Vitals, hydration & perfusion", "Abdominal inspection, bowel sounds & gentle palpation", "Assess guarding, rebound tenderness & Murphy/McBurney signs", "Renal angle tenderness"],
          ddx: ["Acute gastritis / peptic ulcer disease", "Acute gastroenteritis", "Acute appendicitis", "Biliary colic / cholecystitis", "Renal colic / UTI"],
          ix: ["Urine R/E & pregnancy test (in women of childbearing age)", "CBC & CRP", "LFTs & serum amylase/lipase", "Ultrasound abdomen & pelvis"],
          mg: ["Screen for surgical acute abdomen & peritonism", "Targeted analgesia & antispasmodic after assessment", "Urgent surgical consult if rebound tenderness or guarding present"]
        },
        {
          key: "head", label: "Headache", terms: ["headache", "migraine", "cephalalgia"],
          exam: ["BP, temperature & pulse", "Full cranial nerve & neurological exam", "Neck stiffness / meningeal signs", "Sinus & temporal artery tenderness"],
          ddx: ["Migraine", "Tension-type headache", "Acute sinusitis", "Hypertensive headache", "Meningitis / intracranial pathology"],
          ix: ["No routine neuroimaging if typical primary headache & normal neuro exam", "Urgent CT brain if thunderclap onset, fever/neck stiffness or focal deficit"],
          mg: ["Screen for red flags (SNOOP4 criteria)", "Targeted acute analgesia; counsel against medication overuse", "Urgent referral for neurological deficits or meningism"]
        },
        {
          key: "diarrhoea", label: "Diarrhoea / Vomiting", terms: ["diarrhea", "diarrhoea", "loose motion", "vomiting", "gastroenteritis"],
          exam: ["Skin turgor, mucous membranes, capillary refill & BP", "Abdominal tenderness & bowel sounds", "Check stool character (watery vs bloody/mucoid)"],
          ddx: ["Acute viral gastroenteritis", "Bacterial enterocolitis / dysentery", "Food poisoning", "Medication-induced diarrhoea"],
          ix: ["Serum electrolytes & RFTs if moderate-to-severe dehydration", "Stool R/E & culture if bloody stool or persistent > 5 days"],
          mg: ["Low-osmolarity ORS after every loose stool", "Antiemetic if persistent vomiting impairs oral rehydration", "Zinc supplementation in paediatric cases; antibiotics only if dysentery"]
        },
        {
          key: "uti", label: "Dysuria / UTI", terms: ["dysuria", "burning micturition", "uti", "urinary frequency"],
          exam: ["Temperature & vitals", "Suprapubic tenderness", "Costovertebral angle (flank) tenderness"],
          ddx: ["Uncomplicated acute cystitis", "Acute pyelonephritis", "Urolithiasis", "Urethritis / vaginitis"],
          ix: ["Urine dipstick & microscopy (R/E)", "Urine culture & sensitivity before antibiotics", "Ultrasound KUB if recurrent or flank pain"],
          mg: ["Increase oral fluid intake", "Select antibiotic guided by pregnancy status, eGFR & local susceptibility", "Escalate if high fever, rigors or flank pain suggests pyelonephritis"]
        },
        {
          key: "rash", label: "Skin rash", terms: ["rash", "itching", "urticaria", "pruritus", "allergy"],
          exam: ["Lesion morphology, distribution & blanching", "Check oral/ocular mucosa & airway", "Review all new medications & exposures"],
          ddx: ["Acute urticaria", "Allergic contact dermatitis", "Viral exanthem", "Fungal / scabies infestation", "Drug hypersensitivity reaction"],
          ix: ["Clinical diagnosis in uncomplicated cases", "CBC with eosinophils if systemic features"],
          mg: ["Discontinue suspected offending drug immediately", "Non-sedating antihistamine for pruritus/urticaria", "Emergency care if angioedema, mucosal blistering or wheeze"]
        },
        {
          key: "fatigue", label: "Fatigue / Weakness", terms: ["fatigue", "weakness", "lethargy", "tiredness"],
          exam: ["General appearance, pallor, jaundice & BMI", "Pulse, BP & thyroid palpation", "Cardiopulmonary & neurological screening"],
          ddx: ["Iron / B12 deficiency anaemia", "Hypothyroidism", "Uncontrolled diabetes mellitus", "Post-viral fatigue / sleep disorder"],
          ix: ["CBC & peripheral smear", "Fasting blood glucose / HbA1c", "Serum TSH", "Serum ferritin / B12 as indicated"],
          mg: ["Address identified nutritional or endocrine deficiency", "Sleep hygiene, balanced nutrition & graded activity"]
        }
      ];

      const MEDICINE_CATALOG = [
        { name: "Paracetamol", strength: "500 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Paracetamol", strength: "120 mg/5 mL", form: "Syrup", route: "Oral (PO)" },
        { name: "Ibuprofen", strength: "400 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Diclofenac Sodium", strength: "50 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Amoxicillin", strength: "500 mg", form: "Capsule", route: "Oral (PO)" },
        { name: "Co-amoxiclav", strength: "625 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Co-amoxiclav", strength: "1 g", form: "Tablet", route: "Oral (PO)" },
        { name: "Azithromycin", strength: "500 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Cefixime", strength: "400 mg", form: "Capsule", route: "Oral (PO)" },
        { name: "Ciprofloxacin", strength: "500 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Metronidazole", strength: "400 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Nitrofurantoin", strength: "100 mg", form: "Capsule", route: "Oral (PO)" },
        { name: "Doxycycline", strength: "100 mg", form: "Capsule", route: "Oral (PO)" },
        { name: "Omeprazole", strength: "20 mg", form: "Capsule", route: "Oral (PO)" },
        { name: "Omeprazole", strength: "40 mg", form: "Capsule", route: "Oral (PO)" },
        { name: "Esomeprazole", strength: "40 mg", form: "Capsule", route: "Oral (PO)" },
        { name: "Pantoprazole", strength: "40 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Cetirizine", strength: "10 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Loratadine", strength: "10 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Montelukast", strength: "10 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Salbutamol", strength: "100 mcg/puff", form: "Inhaler", route: "Inhalational" },
        { name: "Ondansetron", strength: "4 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Domperidone", strength: "10 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "ORS (Oral Rehydration Salts)", strength: "1 Sachet", form: "Powder", route: "Oral (PO)" },
        { name: "Metformin", strength: "500 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Amlodipine", strength: "5 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Losartan", strength: "50 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Atorvastatin", strength: "20 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Prednisolone", strength: "5 mg", form: "Tablet", route: "Oral (PO)" },
        { name: "Vitamin D3", strength: "200,000 IU", form: "Capsule", route: "Oral (PO)" }
      ];

      // Extend the new-design medicine autocomplete with the complete original local MediAssist database.
      setTimeout(() => fetch("/medications.json").then(r => r.ok ? r.json() : []).then(records => {
        if (!Array.isArray(records)) return;
        const seen = new Set(MEDICINE_CATALOG.map(m => String(m.name).toLowerCase() + "|" + String(m.strength).toLowerCase()));
        records.forEach(item => {
          const name = item && (item.genericName || item.name || item.brandName);
          if (!name) return;
          const strengths = Array.isArray(item.strengths) && item.strengths.length ? item.strengths : [""];
          const forms = Array.isArray(item.forms) && item.forms.length ? item.forms : [""];
          strengths.forEach(strength => forms.forEach(form => {
            const key = String(name).toLowerCase() + "|" + String(strength).toLowerCase();
            if (seen.has(key)) return;
            seen.add(key);
            MEDICINE_CATALOG.push({ name: String(name), strength: String(strength || ""), form: String(form || ""), route: "Oral (PO)" });
          }));
        });
      }).catch(() => {}), 3000);

      const IX_CATALOG = [
        "CBC with ESR", "CRP", "Urine R/E", "Urine Culture & Sensitivity", "Blood Culture",
        "Fasting Blood Sugar (FBS)", "Random Blood Sugar (RBS)", "HbA1c", "Liver Function Tests (LFTs)",
        "Renal Function Tests (RFTs)", "Serum Electrolytes", "Lipid Profile", "Thyroid Profile (TSH, Free T4)",
        "12-Lead ECG", "Chest X-Ray PA View", "Ultrasound Abdomen & Pelvis", "Dengue NS1 & IgM",
        "Malaria Parasite / RDT", "Sputum AFB / GeneXpert", "High-Sensitivity Troponin"
      ];

      const TEMPLATES = [
        ["Classic Navy & Green", "#0a2540", "#2bb673", "#ffffff", "#e8f6ef", "bar", 0, 1],
        ["Navy & Gold", "#14213d", "#d4a937", "#ffffff", "#f6efd9", "band", 1, 1],
        ["Emerald Clinical", "#0b5a46", "#2ebd85", "#ffffff", "#e8f6ef", "left", 1, 0],
        ["Burgundy Heritage", "#5c1a2b", "#b8935a", "#fbf6ea", "#f6efe0", "frame", 0, 1],
        ["Teal Minimal", "#124b5a", "#2aa58f", "#ffffff", "#e6f4f2", "left", 0, 0],
        ["Charcoal & Coral", "#2b2d42", "#e06d6b", "#ffffff", "#fdeaea", "band", 1, 0],
        ["Royal Indigo", "#2e1f6b", "#7c5cc4", "#ffffff", "#f1ecfa", "frame", 0, 1],
        ["Sky Blue Clinic", "#0b3c6f", "#3aa3e8", "#f7fbff", "#e4f1fb", "bar", 1, 1],
        ["Obsidian & Gold", "#111827", "#c9a227", "#ffffff", "#f7f2e4", "band", 0, 1],
        ["Forest & Bronze", "#1f4e2e", "#b07d2e", "#f5f1e2", "#ece6d3", "frame", 0, 0]
      ];

      const VIEWS = [
        { id: "dashboard", title: "Dashboard", subtitle: "Clinic overview, metrics, and quick clinical shortcuts" },
        { id: "doctor-profile", title: "Doctor Profile", subtitle: "Configure doctor details & qualifications for A4 prescription letterheads" },
        { id: "appointments", title: "Appointments", subtitle: "Manage patient schedules and start consultations" },
        { id: "prescriptions", title: "Prescriptions", subtitle: "Patients, Clinical Workspace, Medicines & Safety, and Prescription & Print" },
        { id: "laboratory", title: "Laboratory", subtitle: "Record and review pathology & imaging investigation results" },
        { id: "billing", title: "Billing", subtitle: "Manage consultation invoices, fees, and payment status" },
        { id: "expenses", title: "Expenses", subtitle: "Track clinic operating expenses and net cash flow" },
        { id: "reports", title: "Reports", subtitle: "Clinical analytics, saved prescription archive & CSV export" },
        { id: "daily-summary", title: "Daily Summary", subtitle: "End-of-day shift report and handover summary" },
        { id: "subscription", title: "Subscription", subtitle: "Manage clinic edition plan and multi-doctor options" },
        { id: "activity-log", title: "Activity Log", subtitle: "Chronological audit trail of clinic actions" },
        { id: "settings", title: "Settings", subtitle: "Account, preferences and PDF backup" },
        { id: "support-access", title: "Support Access", subtitle: "Clinical governance, workflow tips, and diagnostics" }
      ];

      /* ========================================================================
         4. APPLICATION STATE & VIEW / SUB-TAB NAVIGATION
         ======================================================================== */
      let activeViewId = "dashboard";
      let activeRxTab = "patients";
      let activeDesignIndex = 0;
      let medRowCounter = 0;
      let unreadNotifications = 2;
      const selectedSymptoms = new Set();
      const confirmedDiagnoses = [];

      function openDrawer() {
        $("sidebar").classList.add("is-open");
        $("scrim").classList.add("is-open");
      }

      function closeDrawer() {
        $("sidebar").classList.remove("is-open");
        $("scrim").classList.remove("is-open");
      }

      $("burgerBtn").addEventListener("click", () => {
        if ($("sidebar").classList.contains("is-open")) closeDrawer();
        else openDrawer();
      });
      $("scrim").addEventListener("click", closeDrawer);

      function switchView(viewId, rxSubTab = null) {
        const view = VIEWS.find(v => v.id === viewId) || VIEWS[0];
        activeViewId = view.id;

        document.querySelectorAll(".view-panel").forEach(panel => {
          panel.classList.toggle("is-active", panel.dataset.view === view.id);
        });
        document.querySelectorAll("#navList .nav-btn").forEach(btn => {
          btn.classList.toggle("is-active", btn.dataset.view === view.id);
        });
        document.querySelectorAll("#mobileBottomNav [data-mobile-view]").forEach(btn => {
          btn.classList.toggle("is-active", btn.dataset.mobileView === view.id);
        });

        $("activeViewTitle").textContent = view.title;
        $("activeViewSubtitle").textContent = view.subtitle;

        if (view.id === "prescriptions" && rxSubTab) {
          switchRxTab(rxSubTab);
        }

        closeDrawer();
        if ($("contentScroll")) $("contentScroll").scrollTo({ top: 0, behavior: "smooth" });
        refreshAllViews();
        if (view.id === "prescriptions") fitRxPreview();
      }

      function switchRxTab(tabName) {
        activeRxTab = tabName;
        document.querySelectorAll(".rx-tab-btn").forEach(btn => {
          btn.classList.toggle("is-active", btn.dataset.rxTab === tabName);
        });
        document.querySelectorAll(".rx-subpane").forEach(pane => {
          pane.classList.toggle("is-active", pane.id === `rx-pane-${tabName}`);
        });
        if ($("contentScroll")) $("contentScroll").scrollTo({ top: 0, behavior: "smooth" });
        if (tabName === "print") {
          renderRx();
          setTimeout(fitRxPreview, 20);
        }
      }

      $("navList").addEventListener("click", e => {
        const btn = e.target.closest(".nav-btn[data-view]");
        if (btn) switchView(btn.dataset.view);
      });
      const mobileBottomNav = $("mobileBottomNav");
      if (mobileBottomNav) mobileBottomNav.addEventListener("click", e => {
        const btn = e.target.closest(".mobile-nav-btn");
        if (!btn) return;
        if (btn.dataset.mobileMore) { openDrawer(); return; }
        const viewId = btn.dataset.mobileView;
        if (viewId) switchView(viewId);
      });

      $("brandHomeBtn").addEventListener("click", () => switchView("dashboard"));

      document.addEventListener("click", e => {
        const jumpBtn = e.target.closest("[data-jump]");
        if (jumpBtn) {
          switchView(jumpBtn.dataset.jump);
          return;
        }
        const rxJumpBtn = e.target.closest("[data-rx-jump]");
        if (rxJumpBtn) {
          switchView("prescriptions", rxJumpBtn.dataset.rxJump);
          return;
        }
        const rxTabBtn = e.target.closest(".rx-tab-btn[data-rx-tab]");
        if (rxTabBtn) {
          switchRxTab(rxTabBtn.dataset.rxTab);
        }
      });

      /* ========================================================================
         5. TOPBAR CONTROLS: NOTIFICATIONS, LANGUAGE, ADMIN, INSTALL, LOG OUT
         ======================================================================== */
      const NOTIFS = [
        { title: "Welcome to MediAssist AI", desc: "Enter your credentials in Doctor Profile to personalize all 20 A4 prescription templates." },
        { title: "Clinical Safety Engine Active", desc: "Automatic allergy, pregnancy, renal eGFR, and interaction checks are enabled." }
      ];

      function renderNotifications() {
        $("notifCountBadge").style.display = unreadNotifications > 0 ? "grid" : "none";
        $("notifCountBadge").textContent = String(unreadNotifications);
        $("notifListWrap").innerHTML = NOTIFS.map(n => `
          <div style="padding:8px 0;border-bottom:1px solid #F1F5F9">
            <strong style="display:block;color:var(--navy-900)">${escapeHTML(n.title)}</strong>
            <span>${escapeHTML(n.desc)}</span>
          </div>`).join("");
      }

      $("notifToggleBtn").addEventListener("click", e => {
        e.stopPropagation();
        $("langMenu").classList.remove("open");
        $("notifMenu").classList.toggle("open");
      });

      $("markNotifsReadBtn").addEventListener("click", () => {
        unreadNotifications = 0;
        renderNotifications();
        $("notifMenu").classList.remove("open");
        toast("All notifications marked as read.");
      });

      const UI_TRANSLATIONS = {
        en: {
          dir: "ltr", code: "EN",
          nav_dashboard: "Dashboard", nav_doctor: "Doctor Profile", nav_appointments: "Appointments",
          nav_prescriptions: "Prescriptions", nav_laboratory: "Laboratory", nav_billing: "Billing",
          nav_expenses: "Expenses", nav_reports: "Reports", nav_daily: "Daily Summary",
          nav_subscription: "Subscription", nav_activity: "Activity Log", nav_settings: "Settings",
          nav_support: "Support Access"
        },
        ur: {
          dir: "ltr", code: "UR",
          nav_dashboard: "ڈیش بورڈ (Dashboard)", nav_doctor: "ڈاکٹر پروفائل", nav_appointments: "ملاقاتیں (Appointments)",
          nav_prescriptions: "نسخہ جات (Prescriptions)", nav_laboratory: "لیبارٹری (Laboratory)", nav_billing: "بلنگ (Billing)",
          nav_expenses: "اخراجات (Expenses)", nav_reports: "رپورٹس (Reports)", nav_daily: "یومیہ خلاصہ",
          nav_subscription: "سبسکرپشن", nav_activity: "سرگرمی لاگ", nav_settings: "ترتیبات (Settings)",
          nav_support: "سپورٹ رسائی"
        },
        ar: {
          dir: "ltr", code: "AR",
          nav_dashboard: "لوحة التحكم", nav_doctor: "ملف الطبيب", nav_appointments: "المواعيد",
          nav_prescriptions: "الوصفات الطبية", nav_laboratory: "المختبر", nav_billing: "الفواتير",
          nav_expenses: "المصروفات", nav_reports: "التقارير", nav_daily: "الملخص اليومي",
          nav_subscription: "الاشتراك", nav_activity: "سجل النشاط", nav_settings: "الإعدادات",
          nav_support: "الدعم الفني"
        }
      };

      $("langToggleBtn").addEventListener("click", e => {
        e.stopPropagation();
        $("notifMenu").classList.remove("open");
        $("langMenu").classList.toggle("open");
      });

      $("langMenu").addEventListener("click", e => {
        const opt = e.target.closest(".lang-option[data-lang]");
        if (!opt) return;
        const lang = opt.dataset.lang;
        const dict = UI_TRANSLATIONS[lang] || UI_TRANSLATIONS.en;
        $("currentLangCode").textContent = dict.code;
        document.querySelectorAll(".lang-option").forEach(b => b.classList.toggle("is-selected", b === opt));
        document.querySelectorAll("[data-i18n]").forEach(el => {
          const key = el.dataset.i18n;
          if (dict[key]) el.textContent = dict[key];
        });
        $("langMenu").classList.remove("open");
        toast(`Language switched to ${dict.code}.`);
      });

      document.addEventListener("click", e => {
        if (!e.target.closest(".top-icon-wrap")) {
          $("notifMenu").classList.remove("open");
          $("langMenu").classList.remove("open");
        }
      });

      /* Admin Modal */
      $("adminOpenBtn").addEventListener("click", () => {
        const docName = val("dName") || "Clinician (Not configured yet)";
        const clinic = val("dClinic") || "Primary Clinic Workspace";
        const patients = readJSON(STORAGE_KEYS.patients, []);
        const archive = readJSON(STORAGE_KEYS.prescriptions, []);
        $("adminModalSummary").textContent = `Logged in as ${docName}`;
        $("adminModalDetails").innerHTML = `
          <div><strong>Clinic:</strong> ${escapeHTML(clinic)}</div>
          <div><strong>Storage Engine:</strong> ${escapeHTML(safeStore.mode)}</div>
          <div><strong>Directory Size:</strong> ${patients.length} patients · ${archive.length} saved prescriptions</div>
        `;
        $("adminModal").classList.add("open");
      });

      $("closeAdminModalBtn").addEventListener("click", () => $("adminModal").classList.remove("open"));
      $("adminEditProfileBtn").addEventListener("click", () => {
        $("adminModal").classList.remove("open");
        switchView("doctor-profile");
      });

      /* Install App Prompt / Modal */
      let deferredInstallPrompt = null;
      window.addEventListener("beforeinstallprompt", e => {
        e.preventDefault();
        deferredInstallPrompt = e;
      });

      $("installAppBtn").addEventListener("click", async () => {
        if (deferredInstallPrompt) {
          deferredInstallPrompt.prompt();
          await deferredInstallPrompt.userChoice;
          deferredInstallPrompt = null;
        } else {
          $("installModal").classList.add("open");
        }
      });
      $("closeInstallModalBtn").addEventListener("click", () => $("installModal").classList.remove("open"));

      /* Log Out / Lock Screen */
      $("logoutBtn").addEventListener("click", () => {
        const auth = window.MediAssistAuth;
        if (auth && auth.logout) {
          if (window.__logoutTimer) return;
          toast("Logging out...");
          const hard = () => {
            try { auth.client.auth.signOut({ scope: "local" }); } catch (e) {}
            Object.keys(localStorage).filter(k => /^sb-.+-auth-token$/.test(k)).forEach(k => localStorage.removeItem(k));
            location.reload();
          };
          window.__logoutTimer = setTimeout(hard, 8000);
          Promise.resolve().then(() => auth.logout()).then(r => {
            if (r === false) { clearTimeout(window.__logoutTimer); window.__logoutTimer = null; }
          }).catch(() => { clearTimeout(window.__logoutTimer); hard(); });
          return;
        }
        $("lockScreen").classList.add("open");
        addActivity("Clinician locked session");
      });
      $("unlockSessionBtn").addEventListener("click", () => {
        $("lockScreen").classList.remove("open");
        toast("Welcome back to MediAssist AI.");
      });

      /* ========================================================================
         6. DOCTOR PROFILE (BLANK BY DEFAULT -> POPULATES PRESCRIPTIONS)
         ======================================================================== */
      const DOCTOR_FIELDS = ["dName", "dDegree", "dDeg", "dReg", "dPhone", "dWhatsapp", "dClinic", "dHosp", "dSpecialty", "dTimings", "dAddr"];

      function updateAdminBadge() {
        const name = val("dName");
        $("adminTopLabel").textContent = name || "Admin";
        const tn = $("topbarDocName"); if (tn) tn.textContent = name || "Doctor name not set";
        const initials = name
          ? name.replace(/^dr\.?\s*/i, "").split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase()
          : "DR";
        $("adminInitials").textContent = initials || "DR";
      }

      function saveDoctorProfile() {
        const data = {};
        DOCTOR_FIELDS.forEach(k => { data[k] = val(k); });
        data.multiSpecialties = [...document.querySelectorAll("#doctorMultiSpecialties input:checked")].map(cb => cb.value);
        writeJSON(STORAGE_KEYS.doctor, data);
        updateAdminBadge();
        renderRx();
        refreshAllViews();
        addActivity(`Saved Doctor Profile (${data.dName || "updated"})`);
        toast("Doctor Profile saved and applied to prescriptions.");
      }

      function loadDoctorProfile() {
        const saved = readJSON(STORAGE_KEYS.doctor, {});
        DOCTOR_FIELDS.forEach(k => {
          if ($(k)) $(k).value = typeof saved[k] === "string" ? saved[k] : "";
        });
        const specs = Array.isArray(saved.multiSpecialties) ? saved.multiSpecialties : [];
        document.querySelectorAll("#doctorMultiSpecialties input").forEach(cb => {
          cb.checked = specs.includes(cb.value);
        });
        updateAdminBadge();
      }

      $("saveProfileBtn").addEventListener("click", saveDoctorProfile);
      $("saveProfileBottomBtn").addEventListener("click", saveDoctorProfile);

      $("clearProfileBtn").addEventListener("click", () => {
        DOCTOR_FIELDS.forEach(k => { if ($(k)) $(k).value = ""; });
        document.querySelectorAll("#doctorMultiSpecialties input").forEach(cb => cb.checked = false);
        safeStore.remove(STORAGE_KEYS.doctor);
        updateAdminBadge();
        renderRx();
        refreshAllViews();
        addActivity("Cleared Doctor Profile fields");
        toast("Doctor Profile cleared.");
      });

      /* ========================================================================
         7. PATIENTS DIRECTORY & ACTIVE PATIENT VITALS
         ======================================================================== */
      const PATIENT_FORM_IDS = ["pName", "pAge", "pSex", "pDate", "pPhone", "pWeight", "pBP", "pHR", "pSpO2", "pTemp", "pAllergies", "pPregnancy", "pAddress", "pHistory", "pBlood"];

      $("savePatientBtn").addEventListener("click", () => {
        const name = val("pName");
        if (!name) {
          toast("Please enter the patient's full name.");
          $("pName").focus();
          return;
        }
        const patients = readJSON(STORAGE_KEYS.patients, []);
        const record = { id: Date.now(), updatedAt: todayISO() };
        PATIENT_FORM_IDS.forEach(id => { record[id] = val(id); });

        const existingIdx = patients.findIndex(p =>
          (record.pPhone && p.pPhone === record.pPhone) ||
          p.pName.toLowerCase() === name.toLowerCase()
        );
        if (existingIdx >= 0) {
          record.id = patients[existingIdx].id;
          patients[existingIdx] = record;
        } else {
          patients.unshift(record);
        }

        writeJSON(STORAGE_KEYS.patients, patients);
        addActivity(`Saved patient record: ${name}`);
        refreshAllViews();
        renderRx();
        toast(`Saved patient record: ${name}`);
      });

      $("clearPatientFormBtn").addEventListener("click", () => {
        PATIENT_FORM_IDS.forEach(id => { if ($(id)) $(id).value = ""; });
        $("pDate").value = todayISO();
        renderRx();
        toast("Patient form cleared.");
      });

      $("patientSearchInput").addEventListener("input", renderPatientsDirectory);

      function loadPatientIntoWorkspace(patient) {
        if (!patient) return;
        PATIENT_FORM_IDS.forEach(id => {
          if ($(id)) $(id).value = patient[id] || "";
        });
        if (!$("pDate").value) $("pDate").value = todayISO();
        renderRx();
        runAutoSafetyCheck();
        toast(`Loaded ${patient.pName} into active prescription.`);
      }

      function renderPatientsDirectory() {
        const patients = readJSON(STORAGE_KEYS.patients, []);
        const q = val("patientSearchInput").toLowerCase();
        const filtered = patients.filter(p =>
          !q || `${p.pName} ${p.pPhone} ${p.pAddress}`.toLowerCase().includes(q)
        );

        $("savedPatientNamesList").innerHTML = patients.map(p => `<option value="${escapeHTML(p.pName)}">`).join("");

        const wrap = $("patientDirectoryWrap");
        if (!filtered.length) {
          wrap.innerHTML = `<div class="empty-box">No saved patients yet. Fill the Patient Registration form above and click <strong>Save Patient Record</strong>.</div>`;
          return;
        }

        wrap.innerHTML = `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Patient</th><th>Age / Sex</th><th>Phone</th><th>Allergies</th><th>Actions</th></tr></thead>
          <tbody>${filtered.map(p => `
            <tr>
              <td><strong>${escapeHTML(p.pName)}</strong><br><small class="hint">${escapeHTML(p.pAddress || "")}</small></td>
              <td>${escapeHTML([p.pAge, p.pSex].filter(Boolean).join(" · ") || "—")}</td>
              <td>${escapeHTML(p.pPhone || "—")}</td>
              <td>${p.pAllergies ? `<span class="badge danger">${escapeHTML(p.pAllergies)}</span>` : "None"}</td>
              <td style="white-space:nowrap">
                <button type="button" class="secondary" data-load-pt="${p.id}" style="padding:4px 9px">Load &amp; Clinical</button>
                <button type="button" class="danger" data-del-pt="${p.id}" style="padding:4px 9px">Delete</button>
              </td>
            </tr>`).join("")}
          </tbody>
        </table></div>`;
      }

      $("patientDirectoryWrap").addEventListener("click", e => {
        const loadBtn = e.target.closest("[data-load-pt]");
        if (loadBtn) {
          const patients = readJSON(STORAGE_KEYS.patients, []);
          const pt = patients.find(p => String(p.id) === loadBtn.dataset.loadPt);
          if (pt) {
            loadPatientIntoWorkspace(pt);
            switchRxTab("clinical");
          }
          return;
        }
        const delBtn = e.target.closest("[data-del-pt]");
        if (delBtn) {
          let patients = readJSON(STORAGE_KEYS.patients, []);
          const target = patients.find(p => String(p.id) === delBtn.dataset.delPt);
          patients = patients.filter(p => String(p.id) !== delBtn.dataset.delPt);
          writeJSON(STORAGE_KEYS.patients, patients);
          addActivity(`Removed patient: ${target ? target.pName : "record"}`);
          refreshAllViews();
          toast("Patient record deleted.");
        }
      });

      /* ========================================================================
         8. APPOINTMENTS SCHEDULER
         ======================================================================== */
      $("addApptBtn").addEventListener("click", () => {
        const patient = val("apptPatient");
        if (!patient) {
          toast("Enter patient name to book an appointment.");
          $("apptPatient").focus();
          return;
        }
        const appts = readJSON(STORAGE_KEYS.appointments, []);
        appts.unshift({
          id: Date.now(),
          patient,
          phone: val("apptPhone"),
          date: val("apptDate") || todayISO(),
          time: val("apptTime") || "10:00",
          type: val("apptType") || "New Consultation",
          status: val("apptStatus") || "Scheduled"
        });
        writeJSON(STORAGE_KEYS.appointments, appts);
        $("apptPatient").value = "";
        $("apptPhone").value = "";
        addActivity(`Booked appointment for ${patient}`);
        refreshAllViews();
        toast(`Appointment booked for ${patient}.`);
      });

      $("apptStatusFilter").addEventListener("change", renderAppointmentsTable);
      $("apptSearchInput").addEventListener("input", renderAppointmentsTable);

      function renderAppointmentsTable() {
        const appts = readJSON(STORAGE_KEYS.appointments, []);
        const statusFilter = val("apptStatusFilter") || "ALL";
        const q = val("apptSearchInput").toLowerCase();

        const filtered = appts.filter(a => {
          const matchStatus = statusFilter === "ALL" || a.status === statusFilter;
          const matchQuery = !q || `${a.patient} ${a.phone} ${a.type}`.toLowerCase().includes(q);
          return matchStatus && matchQuery;
        });

        const wrap = $("appointmentsTableWrap");
        if (!filtered.length) {
          wrap.innerHTML = `<div class="empty-box">No appointments scheduled. Use the form above to book a patient visit.</div>`;
          return;
        }

        wrap.innerHTML = `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Patient</th><th>Date &amp; Time</th><th>Visit Type</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>${filtered.map(a => {
            const badgeCls = a.status === "Completed" ? "ok" : (a.status === "Cancelled" ? "danger" : "warn");
            return `<tr>
              <td><strong>${escapeHTML(a.patient)}</strong><br><small class="hint">${escapeHTML(a.phone || "")}</small></td>
              <td>${escapeHTML(a.date)} · ${escapeHTML(a.time || "")}</td>
              <td>${escapeHTML(a.type)}</td>
              <td><span class="badge ${badgeCls}">${escapeHTML(a.status)}</span></td>
              <td style="white-space:nowrap">
                <button type="button" class="teal" data-start-rx="${a.id}" style="padding:4px 9px">Start Rx</button>
                ${a.status !== "Completed" ? `<button type="button" class="ok" data-done-appt="${a.id}" style="padding:4px 9px">Complete</button>` : ""}
                <button type="button" class="danger" data-del-appt="${a.id}" style="padding:4px 9px">Delete</button>
              </td>
            </tr>`;
          }).join("")}</tbody>
        </table></div>`;
      }

      $("appointmentsTableWrap").addEventListener("click", e => {
        const appts = readJSON(STORAGE_KEYS.appointments, []);
        const startBtn = e.target.closest("[data-start-rx]");
        if (startBtn) {
          const appt = appts.find(a => String(a.id) === startBtn.dataset.startRx);
          if (appt) {
            $("pName").value = appt.patient;
            if (appt.phone) $("pPhone").value = appt.phone;
            $("pDate").value = appt.date || todayISO();
            renderRx();
            switchView("prescriptions", "patients");
            toast(`Started consultation for ${appt.patient}`);
          }
          return;
        }
        const doneBtn = e.target.closest("[data-done-appt]");
        if (doneBtn) {
          const appt = appts.find(a => String(a.id) === doneBtn.dataset.doneAppt);
          if (appt) {
            appt.status = "Completed";
            writeJSON(STORAGE_KEYS.appointments, appts);
            addActivity(`Completed appointment: ${appt.patient}`);
            refreshAllViews();
            toast("Appointment marked completed.");
          }
          return;
        }
        const delBtn = e.target.closest("[data-del-appt]");
        if (delBtn) {
          const updated = appts.filter(a => String(a.id) !== delBtn.dataset.delAppt);
          writeJSON(STORAGE_KEYS.appointments, updated);
          refreshAllViews();
          toast("Appointment removed.");
        }
      });

      /* ========================================================================
         9. CLINICAL WORKSPACE: SYMPTOMS, 4-CARD PATHWAY, FINAL DX & IX LOGGER
         ======================================================================== */
      function renderSymptomChipsAndPathway() {
        const chipsWrap = $("activeSymptomChips");
        chipsWrap.innerHTML = [...selectedSymptoms].map(key => {
          const item = SYMPTOM_DB.find(s => s.key === key);
          return item ? `<button type="button" class="chip active" data-remove-sym="${key}">${escapeHTML(item.label)} ×</button>` : "";
        }).join("");

        const collect = field => SYMPTOM_DB
          .filter(s => selectedSymptoms.has(s.key))
          .flatMap(s => s[field])
          .filter((v, i, arr) => arr.indexOf(v) === i);

        const buildCheckList = (containerId, items, group) => {
          const el = $(containerId);
          if (!items.length) {
            el.innerHTML = `<span class="hint">Select symptoms above to view prompts.</span>`;
            return;
          }
          el.innerHTML = items.map(text => `
            <label style="display:flex;gap:7px;align-items:flex-start;font-weight:500;margin:6px 0;cursor:pointer">
              <input type="checkbox" data-pathway-group="${group}" value="${escapeHTML(text)}" style="width:auto;margin-top:3px">
              <span>${escapeHTML(text)}</span>
            </label>`).join("");
        };

        buildCheckList("pathwayExamList", collect("exam"), "exam");
        buildCheckList("pathwayDdxList", collect("ddx"), "ddx");
        buildCheckList("pathwayIxList", collect("ix"), "ix");
        buildCheckList("pathwayMgList", collect("mg"), "mg");
      }

      function addSymptomKey(key) {
        if (!SYMPTOM_DB.some(s => s.key === key)) return;
        selectedSymptoms.add(key);
        renderSymptomChipsAndPathway();
        renderRx();
      }

      /* Bridge used by symptoms-signs-addon.js: turns the symptom terms chosen there
         (e.g. "cough with sputum", "shortness of breath") into SYMPTOM_DB keys so the
         4-card pathway (O/E, DDx, Ix, Plan) fills again. */
      function symptomKeysFromTerms(terms) {
        const esc = t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const keys = new Set();
        (terms || []).forEach(raw => {
          const text = String(raw || "").toLowerCase();
          if (!text) return;
          SYMPTOM_DB.forEach(s => {
            const names = [s.label.toLowerCase(), ...(s.terms || [])];
            if (names.some(n => new RegExp("(^|[^a-z])" + esc(n.toLowerCase()) + "([^a-z]|$)").test(text))) keys.add(s.key);
          });
        });
        return [...keys];
      }
      window.MAI_PATHWAY = {
        setFromTerms(terms) {
          selectedSymptoms.clear();
          symptomKeysFromTerms(terms).forEach(k => selectedSymptoms.add(k));
          renderSymptomChipsAndPathway();
          renderRx();
          return [...selectedSymptoms];
        }
      };

      document.querySelectorAll("[data-sym]").forEach(btn => {
        btn.addEventListener("click", () => addSymptomKey(btn.dataset.sym));
      });

      $("activeSymptomChips").addEventListener("click", e => {
        const btn = e.target.closest("[data-remove-sym]");
        if (!btn) return;
        selectedSymptoms.delete(btn.dataset.removeSym);
        renderSymptomChipsAndPathway();
        renderRx();
      });

      $("symptomSearch").addEventListener("input", () => {
        const q = val("symptomSearch").toLowerCase();
        const menu = $("symptomMenu");
        if (!q) {
          menu.style.display = "none";
          return;
        }
        const matches = SYMPTOM_DB.filter(s =>
          s.label.toLowerCase().includes(q) || s.terms.some(t => t.includes(q))
        );
        menu.innerHTML = matches.length
          ? matches.map(m => `<button type="button" data-choose-sym="${m.key}">${escapeHTML(m.label)} (${m.terms.slice(0, 3).join(", ")})</button>`).join("")
          : `<div class="suggest-note">No preset match — type details directly in HPI below.</div>`;
        menu.style.display = "block";
      });

      $("symptomMenu").addEventListener("click", e => {
        const btn = e.target.closest("[data-choose-sym]");
        if (!btn) return;
        addSymptomKey(btn.dataset.chooseSym);
        $("symptomSearch").value = "";
        $("symptomMenu").style.display = "none";
      });

      document.addEventListener("click", e => {
        if (!e.target.closest(".suggest-dropdown")) {
          $("symptomMenu").style.display = "none";
        }
      });

      function appendCheckedPrompts(group, targetTextareaId) {
        const checked = [...document.querySelectorAll(`[data-pathway-group="${group}"]:checked`)].map(cb => cb.value);
        if (!checked.length) {
          toast("Select at least one checkbox prompt first.");
          return;
        }
        const ta = $(targetTextareaId);
        const existing = ta.value.split("\n").map(l => l.trim()).filter(Boolean);
        checked.forEach(item => {
          if (!existing.includes(item)) existing.push(item);
        });
        ta.value = existing.join("\n");
        renderRx();
        toast("Added selected prompts to clinical notes.");
      }

      $("appendExamBtn").addEventListener("click", () => appendCheckedPrompts("exam", "examText"));
      $("appendDdxBtn").addEventListener("click", () => appendCheckedPrompts("ddx", "ddxText"));
      $("appendIxBtn").addEventListener("click", () => appendCheckedPrompts("ix", "ixText"));
      $("appendMgBtn").addEventListener("click", () => appendCheckedPrompts("mg", "planText"));

      /* Restored Gemini AI + local clinical fallback assistant */
      async function callClinicalAI(taskType) {
        const symptoms = [...selectedSymptoms].map(k => SYMPTOM_DB.find(item => item.key === k)?.label).filter(Boolean);
        const payload = {
          task: taskType,
          patient: {
            age: val("pAge"), sex: val("pSex"), weight: val("pWeight"),
            bp: val("pBP"), hr: val("pHR"), spo2: val("pSpO2"), temp: val("pTemp"),
            allergies: val("pAllergies") || val("safetyAllergies"),
            pregnancy: val("safePregnancy"), history: val("pHistory")
          },
          symptoms, hpi: val("hpiInput"), exam: val("examText"), ddx: val("ddxText")
        };

        let aiError = "The AI script did not load.";
        if (window.MediAssistAI) {
          try {
            const d = await window.MediAssistAI.postJsonEndpoint("clinical-support", { kind: taskType, context: payload });
            const lines = (d.items || []).map((it, i) => `${i + 1}. ${it.name}${it.likelihood ? ` (${it.likelihood})` : ""}: ${it.reason || it.detail || ""}`);
            if (d.redFlags && d.redFlags.length) lines.push("", "Red flags:", ...d.redFlags.map(x => `• ${x}`));
            if (d.missingInfo && d.missingInfo.length) lines.push("", "Missing information:", ...d.missingInfo.map(x => `• ${x}`));
            if (lines.length) return lines.join("\n");
            aiError = "The AI returned an empty reply.";
          } catch (error) { aiError = error.message; }
        }
        const notice = `AI unavailable: ${aiError}\nShowing the built-in checklist only (not AI).\n\n`;

        const matched = SYMPTOM_DB.filter(item => selectedSymptoms.has(item.key));
        if (taskType === "differential") {
          const items = [...new Set(matched.flatMap(item => item.ddx || []))];
          if (!items.length && !val("hpiInput")) return notice + "Select presenting symptoms or enter HPI notes above so MediAssist AI can prepare a clinical synthesis.";
          return notice + [
            `Prioritized Clinical Differentials (${symptoms.join(", ") || "HPI-based"}):`,
            ...(items.length ? items.map((item, index) => `${index + 1}. ${item}`) : ["1. Acute viral / inflammatory syndrome — assess against history and examination.", "2. Bacterial or focal infection — correlate with examination and investigations."]),
            "", "Red Flags to Exclude:", "Haemodynamic instability, hypoxia, sepsis, altered mental status, or acute organ compromise."
          ].join("\n");
        }
        const investigations = [...new Set(matched.flatMap(item => item.ix || []))];
        const management = [...new Set(matched.flatMap(item => item.mg || []))];
        if (!investigations.length && !management.length && !val("hpiInput")) return notice + "Select presenting symptoms or enter HPI notes above to generate targeted workup and supportive care considerations.";
        return notice + [
          "Suggested Diagnostic Workup:",
          ...(investigations.length ? investigations.slice(0, 6).map(item => `• ${item}`) : ["• Consider appropriate baseline and symptom-directed investigations after clinical assessment."]),
          "", "Management & Safety Considerations:",
          ...(management.length ? management.slice(0, 6).map(item => `• ${item}`) : ["• Consider supportive care, monitoring, and clear return precautions based on clinical findings."])
        ].join("\n");
      }

      $("aiDiffDxBtn").addEventListener("click", async () => {
        const output = $("aiDiffDxOutput");
        output.textContent = "Analyzing clinical presentation with Gemini AI…";
        const result = await callClinicalAI("differential");
        output.textContent = result;
        addActivity("Generated AI Differential Diagnosis");
      });
      $("aiMgmtBtn").addEventListener("click", async () => {
        const output = $("aiMgmtOutput");
        output.textContent = "Generating management and workup considerations…";
        const result = await callClinicalAI("management");
        output.textContent = result;
        addActivity("Generated AI Management Plan");
      });
      $("applyAiDdxBtn").addEventListener("click", () => {
        const output = $("aiDiffDxOutput").textContent.trim();
        if (!output || output.startsWith("Select presenting symptoms")) return;
        const field = $("ddxText"); field.value = field.value ? `${field.value}\n${output}` : output;
        field.dispatchEvent(new Event("input", { bubbles: true })); renderRx(); toast("Copied AI differentials into DDx notes.");
      });
      $("applyAiMgmtBtn").addEventListener("click", () => {
        const output = $("aiMgmtOutput").textContent.trim();
        if (!output || output.startsWith("Click Generate")) return;
        const field = $("planText"); field.value = field.value ? `${field.value}\n${output}` : output;
        field.dispatchEvent(new Event("input", { bubbles: true })); renderRx(); toast("Copied AI plan into Management notes.");
      });



      $("addIxQuickBtn").addEventListener("click", () => {
        const ix = val("ixQuickInput");
        if (!ix) return;
        const ta = $("ixText");
        const lines = ta.value.split("\n").map(l => l.trim()).filter(Boolean);
        if (!lines.includes(ix)) lines.push(ix);
        ta.value = lines.join("\n");
        $("ixQuickInput").value = "";
        renderRx();
      });

      $("ixQuickInput").addEventListener("keydown", e => {
        if (e.key === "Enter") {
          e.preventDefault();
          $("addIxQuickBtn").click();
        }
      });

      function renderFinalDiagnoses() {
        const box = $("finalDxList");
        if (!confirmedDiagnoses.length) {
          box.innerHTML = "No confirmed diagnoses added yet.";
          return;
        }
        box.innerHTML = confirmedDiagnoses.map((dx, i) => `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 10px;background:#F8FAFC;border:1px solid #E2E8F0;border-radius:8px;margin-top:6px">
            <strong>${escapeHTML(dx)}</strong>
            <button type="button" class="danger" data-del-dx="${i}" style="padding:3px 8px;font-size:11.5px">Remove</button>
          </div>`).join("");
      }

      $("addFinalDxBtn").addEventListener("click", () => {
        const dx = val("finalDxInput");
        if (!dx) return;
        if (!confirmedDiagnoses.includes(dx)) confirmedDiagnoses.push(dx);
        $("finalDxInput").value = "";
        renderFinalDiagnoses();
        runAutoSafetyCheck();
        renderRx();
      });

      $("finalDxInput").addEventListener("keydown", e => {
        if (e.key === "Enter") {
          e.preventDefault();
          $("addFinalDxBtn").click();
        }
      });

      $("finalDxList").addEventListener("click", e => {
        const btn = e.target.closest("[data-del-dx]");
        if (!btn) return;
        confirmedDiagnoses.splice(Number(btn.dataset.delDx), 1);
        renderFinalDiagnoses();
        runAutoSafetyCheck();
        renderRx();
      });

      $("quickLogLabBtn").addEventListener("click", () => {
        const testName = val("quickLabName");
        const value = val("quickLabVal");
        if (!testName || !value) {
          toast("Enter test name and result first.");
          return;
        }
        const labs = readJSON(STORAGE_KEYS.labs, []);
        labs.unshift({
          id: Date.now(),
          patient: val("pName") || "Active Patient",
          testName,
          date: val("pDate") || todayISO(),
          center: "",
          value,
          units: "",
          range: "",
          status: /high|low|abnormal|positive|critical/i.test(value) ? "Abnormal" : "Normal",
          notes: "Logged from Clinical Workspace"
        });
        writeJSON(STORAGE_KEYS.labs, labs);

        const ta = $("ixText");
        const line = `${testName}: ${value}`;
        ta.value = ta.value ? `${ta.value}\n${line}` : line;

        $("quickLabName").value = "";
        $("quickLabVal").value = "";
        addActivity(`Logged investigation result: ${testName}`);
        refreshAllViews();
        renderRx();
        toast("Investigation logged to Ix & Laboratory.");
      });

      /* ========================================================================
         10. MEDICINES BUILDER & AUTOMATIC URDU TRANSLATION
         ======================================================================== */
      function translateFrequencyUrdu(freq) {
        const f = (freq || "").trim().toLowerCase();
        const map = {
          "od": "دن میں ایک بار",
          "once daily": "دن میں ایک بار",
          "daily": "روزانہ ایک بار",
          "bd": "دن میں دو بار",
          "bid": "دن میں دو بار",
          "twice daily": "دن میں دو بار",
          "tds": "دن میں تین بار",
          "tid": "دن میں تین بار",
          "three times daily": "دن میں تین بار",
          "qds": "دن میں چار بار",
          "qid": "دن میں چار بار",
          "four times daily": "دن میں چار بار",
          "hs": "رات سونے سے پہلے",
          "at bedtime": "رات سونے سے پہلے",
          "prn": "ضرورت کے وقت",
          "as needed": "ضرورت کے وقت",
          "stat": "فوراً ایک بار"
        };
        return map[f] || (freq ? `خوراک: ${freq}` : "");
      }

      function translateDurationUrdu(dur) {
        if (/continu/i.test(dur || "")) return "مسلسل جاری رکھیں";
        const m = (dur || "").match(/(\d+)\s*(day|days|d|week|weeks|wk|month|months)/i);
        if (!m) return dur ? `مدت: ${dur}` : "";
        const num = Number(m[1]);
        const unit = m[2].toLowerCase();
        if (unit.startsWith("d")) return `${num} دن تک`;
        if (unit.startsWith("w")) return num === 1 ? "1 ہفتہ تک" : `${num} ہفتے تک`;
        return num === 1 ? "1 مہینہ تک" : `${num} مہینے تک`;
      }

      function translateMealUrdu(meal) {
        const map = {
          "Before meals": "کھانے سے پہلے",
          "After meals": "کھانے کے بعد",
          "With meals": "کھانے کے ساتھ",
          "At bedtime": "رات سونے سے پہلے",
          "On an empty stomach": "نہار منہ / خالی پیٹ",
          "As needed": "ضرورت کے وقت"
        };
        return map[meal] || "";
      }

      function updateMedicineUrdu(card) {
        const freq = card.querySelector(".m-freq").value;
        const dur = card.querySelector(".m-dur").value;
        const meal = card.querySelector(".m-meal").value;
        const parts = [
          translateFrequencyUrdu(freq),
          translateDurationUrdu(dur),
          translateMealUrdu(meal)
        ].filter(Boolean);
        card.querySelector(".m-urdu").textContent = parts.length
          ? `(${parts.join("، ")} استعمال کریں۔)`
          : "اردو ہدایات یہاں خودکار طور پر ظاہر ہوں گی۔";
      }

      function addMedicineRow(prefill = null) {
        const idx = ++medRowCounter;
        const card = document.createElement("div");
        card.className = "med-card";
        card.innerHTML = `
          <div class="med-card-head">
            <strong>Medicine #${idx}</strong>
            <button type="button" class="danger remove-med-btn" style="padding:4px 9px;font-size:12px">Remove</button>
          </div>
          <div class="field-grid-3">
            <div class="field full suggest-dropdown">
              <label>Medicine Name (Generic or Brand)</label>
              <input class="m-name" autocomplete="off" placeholder="Start typing e.g. Paracetamol, Co-amoxiclav, Omeprazole...">
              <div class="suggest-menu m-menu"></div>
            </div>
            <div class="field"><label>Strength</label><input class="m-strength" placeholder="e.g. 500 mg"></div>
            <div class="field"><label>Dosage Form</label>
              <select class="m-form">
                <option value="">Select form</option>
                <option>Tablet</option><option>Capsule</option><option>Syrup</option><option>Suspension</option>
                <option>Oral drops</option><option>Injection</option><option>Infusion</option><option>Inhaler</option>
                <option>Cream</option><option>Ointment</option><option>Eye drops</option><option>Powder</option>
              </select>
            </div>
            <div class="field"><label>Route</label>
              <select class="m-route">
                <option value="Oral (PO)">Oral (PO)</option>
                <option>Intravenous (IV)</option><option>Intramuscular (IM)</option>
                <option>Topical</option><option>Inhalational</option><option>Ophthalmic</option>
              </select>
            </div>
            <div class="field"><label>Dose</label><input class="m-dose" placeholder="e.g. 1 tab / 5 mL"></div>
            <div class="field"><label>Frequency</label><input class="m-freq" list="freqCatalogList" placeholder="OD / BD / TDS / QDS / HS"></div>
            <div class="field"><label>Duration</label>
              <div style="display:flex;gap:8px">
                <input class="m-dur-num" type="number" min="1" inputmode="numeric" placeholder="e.g. 5" aria-label="Duration number" style="flex:1;min-width:0">
                <select class="m-dur-unit" aria-label="Duration unit" style="flex:1;min-width:0">
                  <option value="days">Days</option><option value="weeks">Weeks</option><option value="months">Months</option><option value="continue">Continue</option>
                </select>
              </div>
              <input class="m-dur" type="hidden">
            </div>
            <div class="field"><label>Meal Instruction</label>
              <select class="m-meal">
                <option value="">Select if applicable</option>
                <option>Before meals</option><option>After meals</option><option>With meals</option>
                <option>At bedtime</option><option>On an empty stomach</option><option>As needed</option>
              </select>
            </div>
            <div class="field" style="grid-column:span 2"><label>Extra Instructions</label><input class="m-extra" placeholder="e.g. Take with full glass of water"></div>
          </div>
          <div class="urdu-box m-urdu">اردو ہدایات یہاں خودکار طور پر ظاہر ہوں گی۔</div>
        `;

        const durNum = card.querySelector(".m-dur-num");
        const durUnit = card.querySelector(".m-dur-unit");
        const syncDuration = () => {
          const unit = durUnit.value, n = durNum.value.trim();
          durNum.disabled = unit === "continue";
          card.querySelector(".m-dur").value = unit === "continue" ? "Continue" : n ? `${n} ${n === "1" ? unit.slice(0, -1) : unit}` : "";
        };
        [durNum, durUnit].forEach(el => ["input", "change"].forEach(t => el.addEventListener(t, syncDuration)));

        const nameInput = card.querySelector(".m-name");
        const menu = card.querySelector(".m-menu");

        nameInput.addEventListener("input", () => {
          const q = nameInput.value.trim().toLowerCase();
          if (!q) {
            menu.style.display = "none";
            return;
          }
          const matches = MEDICINE_CATALOG.filter(m => m.name.toLowerCase().includes(q)).slice(0, 12);
          menu.innerHTML = matches.length
            ? matches.map(m => `<button type="button" data-cat-idx="${MEDICINE_CATALOG.indexOf(m)}"><strong>${escapeHTML(m.name)}</strong> · ${escapeHTML(m.strength)} (${escapeHTML(m.form)})</button>`).join("")
            : `<div class="suggest-note">Manual entry — enter strength, form &amp; dose below.</div>`;
          menu.style.display = "block";
        });

        menu.addEventListener("click", e => {
          const btn = e.target.closest("[data-cat-idx]");
          if (!btn) return;
          const item = MEDICINE_CATALOG[Number(btn.dataset.catIdx)];
          if (item) {
            nameInput.value = item.name;
            card.querySelector(".m-strength").value = item.strength;
            card.querySelector(".m-form").value = item.form;
            card.querySelector(".m-route").value = item.route;
          }
          menu.style.display = "none";
          updateMedicineUrdu(card);
          runAutoSafetyCheck();
          renderRx();
        });

        card.querySelector(".remove-med-btn").addEventListener("click", () => {
          card.remove();
          runAutoSafetyCheck();
          renderRx();
        });

        card.querySelectorAll("input, select").forEach(el => {
          el.addEventListener("input", () => {
            updateMedicineUrdu(card);
            runAutoSafetyCheck();
            renderRx();
          });
          el.addEventListener("change", () => {
            updateMedicineUrdu(card);
            runAutoSafetyCheck();
            renderRx();
          });
        });

        if (prefill) {
          nameInput.value = prefill.name || "";
          card.querySelector(".m-strength").value = prefill.strength || "";
          card.querySelector(".m-form").value = prefill.form || "";
          card.querySelector(".m-route").value = prefill.route || "Oral (PO)";
          card.querySelector(".m-dose").value = prefill.dose || "";
          card.querySelector(".m-freq").value = prefill.frequency || "";
          const saved = prefill.duration || "";
          card.querySelector(".m-dur").value = saved;
          const found = saved.match(/(\d+)\s*(d|w|m)/i);
          if (found) {
            durNum.value = found[1];
            durUnit.value = { d: "days", w: "weeks", m: "months" }[found[2].toLowerCase()];
          } else if (/continu/i.test(saved)) {
            durUnit.value = "continue";
            durNum.disabled = true;
          }
          card.querySelector(".m-meal").value = prefill.meal || "";
          card.querySelector(".m-extra").value = prefill.extra || "";
        }

        $("medicinesContainer").appendChild(card);
        updateMedicineUrdu(card);
        renderRx();
      }

      $("addMedicineBtn").addEventListener("click", () => {
        addMedicineRow();
        const newest = document.querySelector("#medicinesContainer .med-card:last-child");
        if (newest) newest.scrollIntoView({ behavior: "smooth", block: "start" });
      });

      function getMedicinesList() {
        return [...document.querySelectorAll("#medicinesContainer .med-card")].map(card => ({
          name: card.querySelector(".m-name").value.trim(),
          strength: card.querySelector(".m-strength").value.trim(),
          form: card.querySelector(".m-form").value,
          route: card.querySelector(".m-route").value,
          dose: card.querySelector(".m-dose").value.trim(),
          frequency: card.querySelector(".m-freq").value.trim(),
          duration: card.querySelector(".m-dur").value.trim(),
          meal: card.querySelector(".m-meal").value,
          extra: card.querySelector(".m-extra").value.trim(),
          urdu: card.querySelector(".m-urdu").textContent
        })).filter(m => m.name);
      }

      /* ========================================================================
         11. CLINICAL DRUG SAFETY & INTERACTION CHECKER
         ======================================================================== */
      function evaluateDrugSafety() {
        const meds = getMedicinesList();
        const homeRaw = val("safeHomeMeds");
        const homeMeds = homeRaw.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
        const allNames = [...meds.map(m => m.name.toLowerCase()), ...homeMeds.map(h => h.toLowerCase())];

        const allergies = val("pAllergies").toLowerCase();
        const isPregnant = val("safePregnancy") === "pregnant" || val("pPregnancy") === "Pregnant";
        const trimester = val("safeTrimester");
        const isLactating = val("safeLactation") === "yes" || val("pPregnancy") === "Breastfeeding";
        const renal = val("safeKidney") === "yes";
        const liver = val("safeLiver") === "yes";
        const egfr = Number(val("safeEgfr") || 0);
        const conds = [...document.querySelectorAll(".safe-cond:checked")].map(c => c.value);

        const alerts = [];
        const addAlert = (severity, title, detail) => alerts.push({ severity, title, detail });

        meds.forEach(m => {
          const n = m.name.toLowerCase();
          if (!m.strength || !m.dose || !m.frequency) {
            addAlert("moderate", `Incomplete dosing fields: ${m.name}`, "Specify strength, dose, and frequency before printing.");
          }
          if (allergies && allergies.includes(n.split(" ")[0]) && n.split(" ")[0].length > 3) {
            addAlert("high", `Allergy conflict: ${m.name}`, `Matches recorded patient allergy (${val("pAllergies")}).`);
          }
          if (/amoxicillin|co-amoxiclav/.test(n) && /penicillin/.test(allergies)) {
            addAlert("high", `Penicillin cross-reactivity: ${m.name}`, "Patient has documented Penicillin allergy.");
          }
          if (/ibuprofen|diclofenac|naproxen|mefenamic|ketorolac/.test(n)) {
            if (renal || (egfr > 0 && egfr < 60) || conds.includes("peptic_ulcer") || conds.includes("heart_disease") || conds.includes("bleeding_risk") || isPregnant) {
              addAlert("high", `NSAID contraindication / high risk: ${m.name}`, `Avoid NSAIDs in renal impairment, peptic ulcer, heart disease, bleeding risk, or pregnancy${trimester ? ` (${trimester} trimester)` : ""}.`);
            }
          }
          if (/ciprofloxacin|levofloxacin|doxycycline/.test(n) && (isPregnant || isLactating)) {
            addAlert("high", `Pregnancy / Lactation warning: ${m.name}`, "Fluoroquinolones and tetracyclines are contraindicated in pregnancy and breastfeeding.");
          }
          if (/losartan|enalapril|lisinopril/.test(n) && isPregnant) {
            addAlert("high", `Teratogenic risk: ${m.name}`, "ACE inhibitors and ARBs are strictly contraindicated during pregnancy.");
          }
          if (/metformin/.test(n) && egfr > 0 && egfr < 30) {
            addAlert("high", "Metformin contraindicated (eGFR < 30)", "Risk of lactic acidosis in severe renal impairment.");
          }
          if (/nitrofurantoin/.test(n) && egfr > 0 && egfr < 30) {
            addAlert("high", "Nitrofurantoin contraindicated (eGFR < 30)", "Ineffective urinary concentration and increased toxicity risk.");
          }
          if (/paracetamol/.test(n) && liver) {
            addAlert("moderate", "Hepatic caution: Paracetamol", "Reduce maximum daily dose in hepatic impairment.");
          }
        });

        const hasAny = rx => allNames.some(n => rx.test(n));
        if (hasAny(/ibuprofen|diclofenac|naproxen|aspirin/) && hasAny(/warfarin|rivaroxaban|apixaban|clopidogrel/)) {
          addAlert("high", "Major Bleeding Interaction: NSAID/Antiplatelet + Anticoagulant", "Concurrent use significantly elevates gastrointestinal and systemic haemorrhage risk.");
        }
        if (hasAny(/azithromycin|ciprofloxacin|ondansetron|domperidone/) &&
          (conds.includes("arrhythmia") || allNames.filter(n => /azithromycin|ciprofloxacin|ondansetron|domperidone/.test(n)).length > 1)) {
          addAlert("high", "Additive QT Prolongation Risk", "Multiple QT-prolonging medications or underlying arrhythmia risk detected.");
        }

        const counts = {};
        meds.forEach(m => {
          const k = m.name.toLowerCase();
          counts[k] = (counts[k] || 0) + 1;
        });
        Object.entries(counts).forEach(([name, count]) => {
          if (count > 1) addAlert("moderate", `Duplicate medicine: ${name}`, "Listed more than once on this prescription.");
        });

        return alerts;
      }

      function runAutoSafetyCheck() {
        const box = $("autoSafetyBox");
        if (!box) return;
        const alerts = evaluateDrugSafety();
        if (!alerts.length) {
          box.innerHTML = `<div class="safety-alert low"><h4>Automated Safety Screen: Clear</h4><p>No local contraindication or interaction rules triggered for current entries.</p></div>`;
          return;
        }
        box.innerHTML = alerts.map(a => `
          <div class="safety-alert ${a.severity}">
            <h4>${a.severity.toUpperCase()} · ${escapeHTML(a.title)}</h4>
            <p>${escapeHTML(a.detail)}</p>
          </div>`).join("");
      }

      $("runSafetyCheckBtn").addEventListener("click", () => {
        runAutoSafetyCheck();
        const alerts = evaluateDrugSafety();
        $("manualSafetyResults").innerHTML = alerts.length
          ? alerts.map(a => `<div class="safety-alert ${a.severity}"><h4>${escapeHTML(a.title)}</h4><p>${escapeHTML(a.detail)}</p></div>`).join("")
          : `<div class="safety-alert low"><h4>All clear</h4><p>Checked prescribed and home medicines against clinical safety rules with 0 conflicts.</p></div>`;
        addActivity(`Ran drug safety audit (${alerts.length} alert(s))`);
        toast(`Safety audit complete: ${alerts.length} finding(s).`);
      });

      /* ========================================================================
         12. LABORATORY, BILLING, EXPENSES, REPORTS & ARCHIVE
         ======================================================================== */
      $("saveLabBtn").addEventListener("click", () => {
        const testName = val("labTestName");
        const value = val("labValue");
        if (!testName || !value) {
          toast("Enter test name and observed value.");
          return;
        }
        const labs = readJSON(STORAGE_KEYS.labs, []);
        labs.unshift({
          id: Date.now(),
          patient: val("labPatient") || val("pName") || "Walk-in Patient",
          testName,
          date: val("labDate") || todayISO(),
          center: val("labCenter"),
          value,
          units: val("labUnits"),
          range: val("labRange"),
          status: val("labStatus") || "Normal",
          notes: val("labNotes")
        });
        writeJSON(STORAGE_KEYS.labs, labs);
        ["labTestName", "labValue", "labUnits", "labRange", "labNotes"].forEach(id => $(id).value = "");
        addActivity(`Saved lab result: ${testName}`);
        refreshAllViews();
        toast("Investigation result saved.");
      });

      $("labSearchInput").addEventListener("input", renderLabResults);

      function renderLabResults() {
        const labs = readJSON(STORAGE_KEYS.labs, []);
        const q = val("labSearchInput").toLowerCase();
        const filtered = labs.filter(l => !q || `${l.patient} ${l.testName} ${l.status}`.toLowerCase().includes(q));
        const wrap = $("labResultsWrap");

        if (!filtered.length) {
          wrap.innerHTML = `<div class="empty-box">No laboratory or imaging results saved yet.</div>`;
          return;
        }

        wrap.innerHTML = `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Patient</th><th>Test</th><th>Result</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>${filtered.map(l => {
            const cls = l.status === "Critical" ? "danger" : (l.status === "Abnormal" ? "warn" : "ok");
            return `<tr>
              <td><strong>${escapeHTML(l.patient)}</strong><br><small class="hint">${escapeHTML(l.date)}</small></td>
              <td>${escapeHTML(l.testName)}</td>
              <td><strong>${escapeHTML(l.value)}</strong> ${escapeHTML(l.units)}</td>
              <td><span class="badge ${cls}">${escapeHTML(l.status)}</span></td>
              <td style="white-space:nowrap">
                <button type="button" class="secondary" data-copy-lab="${l.id}" style="padding:4px 9px">Add to Rx</button>
                <button type="button" class="danger" data-del-lab="${l.id}" style="padding:4px 9px">Delete</button>
              </td>
            </tr>`;
          }).join("")}</tbody>
        </table></div>`;
      }

      $("labResultsWrap").addEventListener("click", e => {
        const labs = readJSON(STORAGE_KEYS.labs, []);
        const copyBtn = e.target.closest("[data-copy-lab]");
        if (copyBtn) {
          const lab = labs.find(l => String(l.id) === copyBtn.dataset.copyLab);
          if (lab) {
            const line = `${lab.testName}: ${lab.value} ${lab.units} (${lab.status})`;
            const ta = $("ixText");
            ta.value = ta.value ? `${ta.value}\n${line}` : line;
            renderRx();
            switchView("prescriptions", "clinical");
            toast("Copied lab result to active prescription.");
          }
          return;
        }
        const delBtn = e.target.closest("[data-del-lab]");
        if (delBtn) {
          writeJSON(STORAGE_KEYS.labs, labs.filter(l => String(l.id) !== delBtn.dataset.delLab));
          refreshAllViews();
          toast("Lab result deleted.");
        }
      });

      $("addInvoiceBtn").addEventListener("click", () => {
        const patient = val("billPatient") || val("pName");
        const cFee = Number(val("billConsultFee") || 0);
        const pFee = Number(val("billProcedureFee") || 0);
        const disc = Number(val("billDiscount") || 0);
        const total = Math.max(0, cFee + pFee - disc);

        if (!patient || total <= 0) {
          toast("Enter patient name and a valid fee amount.");
          return;
        }

        const bills = readJSON(STORAGE_KEYS.billing, []);
        bills.unshift({
          id: Date.now(),
          patient,
          service: val("billService") || "Consultation",
          total,
          currency: val("billCurrency") || "PKR",
          status: val("billStatus") || "Paid",
          date: val("billDate") || todayISO()
        });
        writeJSON(STORAGE_KEYS.billing, bills);
        ["billService", "billConsultFee", "billProcedureFee", "billDiscount"].forEach(id => $(id).value = "");
        addActivity(`Created invoice for ${patient} (${total})`);
        refreshAllViews();
        toast("Invoice added to ledger.");
      });

      function renderBillingTable() {
        const bills = readJSON(STORAGE_KEYS.billing, []);
        const paid = bills.filter(b => b.status === "Paid").reduce((s, b) => s + Number(b.total || 0), 0);
        const pending = bills.filter(b => b.status !== "Paid").reduce((s, b) => s + Number(b.total || 0), 0);
        $("billingTotalsBadge").textContent = `Paid: ${paid.toLocaleString()} · Pending: ${pending.toLocaleString()}`;

        const wrap = $("billingTableWrap");
        if (!bills.length) {
          wrap.innerHTML = `<div class="empty-box">No invoices recorded yet.</div>`;
          return;
        }

        wrap.innerHTML = `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Patient</th><th>Service</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>${bills.map(b => `
            <tr>
              <td><strong>${escapeHTML(b.patient)}</strong><br><small class="hint">${escapeHTML(b.date)}</small></td>
              <td>${escapeHTML(b.service)}</td>
              <td><strong>${escapeHTML(b.currency)} ${Number(b.total).toLocaleString()}</strong></td>
              <td><span class="badge ${b.status === "Paid" ? "ok" : "warn"}">${escapeHTML(b.status)}</span></td>
              <td style="white-space:nowrap">
                ${b.status !== "Paid" ? `<button type="button" class="ok" data-pay-bill="${b.id}" style="padding:4px 9px">Mark Paid</button>` : ""}
                <button type="button" class="danger" data-del-bill="${b.id}" style="padding:4px 9px">Delete</button>
              </td>
            </tr>`).join("")}
          </tbody>
        </table></div>`;
      }

      $("billingTableWrap").addEventListener("click", e => {
        const bills = readJSON(STORAGE_KEYS.billing, []);
        const payBtn = e.target.closest("[data-pay-bill]");
        if (payBtn) {
          const bill = bills.find(b => String(b.id) === payBtn.dataset.payBill);
          if (bill) {
            bill.status = "Paid";
            writeJSON(STORAGE_KEYS.billing, bills);
            addActivity(`Marked invoice paid: ${bill.patient}`);
            refreshAllViews();
            toast("Invoice marked as Paid.");
          }
          return;
        }
        const delBtn = e.target.closest("[data-del-bill]");
        if (delBtn) {
          writeJSON(STORAGE_KEYS.billing, bills.filter(b => String(b.id) !== delBtn.dataset.delBill));
          refreshAllViews();
          toast("Invoice deleted.");
        }
      });

      $("addExpenseBtn").addEventListener("click", () => {
        const title = val("expTitle");
        const amount = Number(val("expAmount") || 0);
        if (!title || amount <= 0) {
          toast("Enter expense description and amount.");
          return;
        }
        const expenses = readJSON(STORAGE_KEYS.expenses, []);
        expenses.unshift({
          id: Date.now(),
          title,
          category: val("expCategory") || "Medical Supplies",
          amount,
          date: val("expDate") || todayISO(),
          notes: val("expNotes")
        });
        writeJSON(STORAGE_KEYS.expenses, expenses);
        ["expTitle", "expAmount", "expNotes"].forEach(id => $(id).value = "");
        addActivity(`Logged expense: ${title} (${amount})`);
        refreshAllViews();
        toast("Expense logged.");
      });

      function renderExpensesTable() {
        const expenses = readJSON(STORAGE_KEYS.expenses, []);
        const bills = readJSON(STORAGE_KEYS.billing, []);
        const paid = bills.filter(b => b.status === "Paid").reduce((s, b) => s + Number(b.total || 0), 0);
        const totalExp = expenses.reduce((s, x) => s + Number(x.amount || 0), 0);
        $("expenseNetBadge").textContent = `Expenses: ${totalExp.toLocaleString()} · Net Balance: ${(paid - totalExp).toLocaleString()}`;

        const wrap = $("expenseTableWrap");
        if (!expenses.length) {
          wrap.innerHTML = `<div class="empty-box">No clinic expenses logged yet.</div>`;
          return;
        }

        wrap.innerHTML = `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Description</th><th>Category</th><th>Date</th><th>Amount</th><th></th></tr></thead>
          <tbody>${expenses.map(x => `
            <tr>
              <td><strong>${escapeHTML(x.title)}</strong>${x.notes ? `<br><small class="hint">${escapeHTML(x.notes)}</small>` : ""}</td>
              <td>${escapeHTML(x.category)}</td>
              <td>${escapeHTML(x.date)}</td>
              <td><strong>${Number(x.amount).toLocaleString()}</strong></td>
              <td><button type="button" class="danger" data-del-exp="${x.id}" style="padding:4px 9px">Delete</button></td>
            </tr>`).join("")}
          </tbody>
        </table></div>`;
      }

      $("expenseTableWrap").addEventListener("click", e => {
        const delBtn = e.target.closest("[data-del-exp]");
        if (!delBtn) return;
        const expenses = readJSON(STORAGE_KEYS.expenses, []);
        writeJSON(STORAGE_KEYS.expenses, expenses.filter(x => String(x.id) !== delBtn.dataset.delExp));
        refreshAllViews();
        toast("Expense removed.");
      });

      /* Prescription History Save / Load / Render */
      function saveCurrentPrescriptionToHistory() {
        const meds = getMedicinesList();
        const patient = val("pName") || "Unnamed Patient";
        if (!meds.length && !val("ddxText") && !confirmedDiagnoses.length) {
          toast("Add at least one medicine or diagnosis before saving.");
          return;
        }

        const archive = readJSON(STORAGE_KEYS.prescriptions, []);
        const snapshot = {
          id: Date.now(),
          savedAt: new Date().toLocaleString(),
          date: val("pDate") || todayISO(),
          patient: {
            pName: patient,
            pAge: val("pAge"),
            pSex: val("pSex"),
            pPhone: val("pPhone"),
            pWeight: val("pWeight"),
            pBP: val("pBP"),
            pHR: val("pHR"),
            pSpO2: val("pSpO2"),
            pTemp: val("pTemp"),
            pAllergies: val("pAllergies"),
            pAddress: val("pAddress"),
            pHistory: val("pHistory"),
            pBlood: val("pBlood"),
            pPregnancy: val("pPregnancy")
          },
          symptoms: [...selectedSymptoms],
          hpi: val("hpiInput"),
          examText: val("examText"),
          ddxText: val("ddxText"),
          ixText: val("ixText"),
          planText: val("planText"),
          diagnoses: [...confirmedDiagnoses],
          medicines: meds,
          followup: val("followupInput"),
          advice: val("adviceInput"),
          designIndex: activeDesignIndex
        };

        archive.unshift(snapshot);
        writeJSON(STORAGE_KEYS.prescriptions, archive);
        addActivity(`Saved prescription for ${patient} (${meds.length} medicine(s))`);
        refreshAllViews();
        toast(`Prescription saved to history for ${patient}.`);
      }

      $("saveRxHistoryBtn").addEventListener("click", saveCurrentPrescriptionToHistory);
      $("rxHistorySearch").addEventListener("input", renderRxHistoryTable);

      function renderRxHistoryTable() {
        const archive = readJSON(STORAGE_KEYS.prescriptions, []);
        const q = val("rxHistorySearch").toLowerCase();
        const filtered = archive.filter(r =>
          !q || `${r.patient?.pName} ${r.ddxText} ${(r.diagnoses || []).join(" ")}`.toLowerCase().includes(q)
        );
        const wrap = $("rxHistoryTableWrap");

        if (!filtered.length) {
          wrap.innerHTML = `<div class="empty-box">No prescriptions saved in history yet. Go to <strong>Prescriptions → Prescription &amp; Print</strong> and click <strong>Save Prescription to History</strong>.</div>`;
          return;
        }

        wrap.innerHTML = `<div class="table-wrap"><table class="data-table">
          <thead><tr><th>Patient</th><th>Diagnosis</th><th>Medicines</th><th>Saved</th><th>Actions</th></tr></thead>
          <tbody>${filtered.map(r => `
            <tr>
              <td><strong>${escapeHTML(r.patient?.pName || "Unnamed")}</strong><br><small class="hint">${escapeHTML(r.patient?.pPhone || "")}</small></td>
              <td>${escapeHTML((r.diagnoses && r.diagnoses.length ? r.diagnoses.join(", ") : r.ddxText) || "—")}</td>
              <td>${(r.medicines || []).length} item(s)</td>
              <td><small class="hint">${escapeHTML(r.savedAt || r.date)}</small></td>
              <td style="white-space:nowrap">
                <button type="button" class="secondary" data-load-rx="${r.id}" style="padding:4px 9px">Load</button>
                <button type="button" class="teal" data-print-rx="${r.id}" style="padding:4px 9px">Print A4</button>
                <button type="button" class="danger" data-del-rx="${r.id}" style="padding:4px 9px">Delete</button>
              </td>
            </tr>`).join("")}
          </tbody>
        </table></div>`;
      }

      function loadArchivedPrescription(item) {
        if (!item) return;
        const pt = item.patient || {};
        Object.entries(pt).forEach(([k, v]) => { if ($(k)) $(k).value = v || ""; });

        if ($("aiDiffDxOutput")) $("aiDiffDxOutput").innerHTML = "Select symptoms or enter HPI above, then click <strong>Generate AI Differential Diagnosis</strong>.";
        if ($("aiMgmtOutput")) $("aiMgmtOutput").innerHTML = "Click <strong>Generate AI Management Plan</strong> for structured investigation and supportive care guidance.";
        selectedSymptoms.clear();
        (item.symptoms || []).forEach(s => selectedSymptoms.add(s));
        renderSymptomChipsAndPathway();

        $("hpiInput").value = item.hpi || "";
        $("examText").value = item.examText || "";
        $("ddxText").value = item.ddxText || "";
        $("ixText").value = item.ixText || "";
        $("planText").value = item.planText || "";
        $("followupInput").value = item.followup || "";
        $("adviceInput").value = item.advice || "";

        confirmedDiagnoses.length = 0;
        (item.diagnoses || []).forEach(d => confirmedDiagnoses.push(d));
        renderFinalDiagnoses();

        $("medicinesContainer").innerHTML = "";
        medRowCounter = 0;
        (item.medicines || []).forEach(m => addMedicineRow(m));
        if (!(item.medicines || []).length) addMedicineRow();

        if (typeof item.designIndex === "number") selectDesign(item.designIndex);
        runAutoSafetyCheck();
        renderRx();
      }

      $("rxHistoryTableWrap").addEventListener("click", e => {
        const archive = readJSON(STORAGE_KEYS.prescriptions, []);
        const loadBtn = e.target.closest("[data-load-rx]");
        if (loadBtn) {
          const item = archive.find(r => String(r.id) === loadBtn.dataset.loadRx);
          if (item) {
            loadArchivedPrescription(item);
            switchView("prescriptions", "print");
            toast(`Loaded prescription for ${item.patient?.pName || "patient"}.`);
          }
          return;
        }
        const printBtn = e.target.closest("[data-print-rx]");
        if (printBtn) {
          const item = archive.find(r => String(r.id) === printBtn.dataset.printRx);
          if (item) {
            loadArchivedPrescription(item);
            switchView("prescriptions", "print");
            setTimeout(() => openNativePrint("MediAssist Prescription").catch(showPrintError), 120);
          }
          return;
        }
        const delBtn = e.target.closest("[data-del-rx]");
        if (delBtn) {
          writeJSON(STORAGE_KEYS.prescriptions, archive.filter(r => String(r.id) !== delBtn.dataset.delRx));
          refreshAllViews();
          toast("Prescription removed from archive.");
        }
      });

      function renderReportsAndDailySummary() {
        const patients = readJSON(STORAGE_KEYS.patients, []);
        const appts = readJSON(STORAGE_KEYS.appointments, []);
        const archive = readJSON(STORAGE_KEYS.prescriptions, []);
        const bills = readJSON(STORAGE_KEYS.billing, []);
        const expenses = readJSON(STORAGE_KEYS.expenses, []);

        const paid = bills.filter(b => b.status === "Paid").reduce((s, b) => s + Number(b.total || 0), 0);
        const pending = bills.filter(b => b.status !== "Paid").reduce((s, b) => s + Number(b.total || 0), 0);
        const expTotal = expenses.reduce((s, x) => s + Number(x.amount || 0), 0);

        $("reportsAnalyticsGrid").innerHTML = `
          <div class="clinical-box">
            <h3>Patient &amp; Consultation Volume</h3>
            <p class="hint">Registered Patients: <strong>${patients.length}</strong></p>
            <p class="hint">Total Appointments: <strong>${appts.length}</strong> (Completed: ${appts.filter(a => a.status === "Completed").length})</p>
            <p class="hint">Saved Prescriptions: <strong>${archive.length}</strong></p>
          </div>
          <div class="clinical-box">
            <h3>Financial Performance</h3>
            <p class="hint">Collected Revenue: <strong>${paid.toLocaleString()}</strong></p>
            <p class="hint">Pending Receivables: <strong>${pending.toLocaleString()}</strong></p>
            <p class="hint">Operating Expenses: <strong>${expTotal.toLocaleString()}</strong></p>
            <p class="hint">Net Clinic Surplus: <strong>${(paid - expTotal).toLocaleString()}</strong></p>
          </div>
        `;

        const targetDate = val("summaryDateInput") || todayISO();
        const dayAppts = appts.filter(a => a.date === targetDate);
        const dayBills = bills.filter(b => b.date === targetDate);
        const dayExp = expenses.filter(x => x.date === targetDate);
        const dayPaid = dayBills.filter(b => b.status === "Paid").reduce((s, b) => s + Number(b.total || 0), 0);
        const dayExpSum = dayExp.reduce((s, x) => s + Number(x.amount || 0), 0);

        $("dailySummaryCards").innerHTML = `
          <div class="clinical-box">
            <h3>Clinical Activity (${escapeHTML(targetDate)})</h3>
            <p class="hint">Appointments on date: <strong>${dayAppts.length}</strong></p>
            <p class="hint">Active Rx medicines: <strong>${getMedicinesList().length}</strong></p>
          </div>
          <div class="clinical-box">
            <h3>Daily Cash Summary (${escapeHTML(targetDate)})</h3>
            <p class="hint">Collected fees: <strong>${dayPaid.toLocaleString()}</strong></p>
            <p class="hint">Daily expenses: <strong>${dayExpSum.toLocaleString()}</strong> · Net: <strong>${(dayPaid - dayExpSum).toLocaleString()}</strong></p>
          </div>
        `;

        $("dailySummaryText").value = [
          `MEDIASSEST AI — DAILY CLINIC SUMMARY (${targetDate})`,
          `Clinician: ${val("dName") || "Not specified"}`,
          `--------------------------------------------------`,
          `Appointments (${targetDate}): ${dayAppts.length}`,
          `Total Registered Patients: ${patients.length}`,
          `Total Saved Prescriptions: ${archive.length}`,
          `Fees Collected (${targetDate}): ${dayPaid.toLocaleString()}`,
          `Expenses (${targetDate}): ${dayExpSum.toLocaleString()}`,
          `Net Balance (${targetDate}): ${(dayPaid - dayExpSum).toLocaleString()}`
        ].join("\n");
      }

      $("refreshReportsBtn").addEventListener("click", () => {
        renderReportsAndDailySummary();
        toast("Analytics refreshed.");
      });
      $("summaryDateInput").addEventListener("change", renderReportsAndDailySummary);

      $("copyDailySummaryBtn").addEventListener("click", () => {
        const ta = $("dailySummaryText");
        ta.select();
        try { document.execCommand("copy"); } catch (e) {}
        toast("Daily summary copied to clipboard.");
      });

      $("exportCsvBtn").addEventListener("click", () => {
        const bills = readJSON(STORAGE_KEYS.billing, []);
        const rows = [["Date", "Patient", "Service", "Currency", "Total", "Status"], ...bills.map(b => [b.date, b.patient, b.service, b.currency, b.total, b.status])];
        const csv = rows.map(r => r.map(v => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `mediassest-ai-report-${todayISO()}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        toast("CSV report downloaded.");
      });

      function renderActivity() {
        const logs = readJSON(STORAGE_KEYS.activity, []);
        const feedHtml = logs.length
          ? logs.slice(0, 5).map(l => `<div style="padding:7px 0;border-bottom:1px solid #E2E8F0;font-size:12.5px"><strong>${escapeHTML(l.time)}</strong> · ${escapeHTML(l.message)}</div>`).join("")
          : `<div class="empty-box">No activity recorded yet.</div>`;

        if ($("dashActivityFeed")) $("dashActivityFeed").innerHTML = feedHtml;

        if ($("activityLogWrap")) {
          $("activityLogWrap").innerHTML = logs.length
            ? logs.map(l => `<div style="padding:8px 0;border-bottom:1px solid #E2E8F0;font-size:13px"><span class="badge">${escapeHTML(l.date)} ${escapeHTML(l.time)}</span> &nbsp;${escapeHTML(l.message)}</div>`).join("")
            : `<div class="empty-box">Activity log is empty.</div>`;
        }
      }

      $("clearActivityLogBtn").addEventListener("click", () => {
        writeJSON(STORAGE_KEYS.activity, []);
        renderActivity();
        toast("Activity log cleared.");
      });

      /* PDF downloads */
      const pdfText = v => String(v ?? "").replace(/[–—]/g, "-").replace(/[^\x09\x0A\x20-\xFF]/g, "?");
      function newPdf(title, landscape) {
        if (!window.jspdf) { if (window.__loadPdfLibs) window.__loadPdfLibs(); toast("PDF tool is still loading. Wait a few seconds and tap again."); return null; }
        const doc = new window.jspdf.jsPDF({ orientation: landscape ? "landscape" : "portrait" });
        if (!doc.autoTable) { if (window.__loadPdfLibs) window.__loadPdfLibs(); toast("PDF tool is still loading. Wait a few seconds and tap again."); return null; }
        doc.setFontSize(15); doc.text(pdfText(title), 14, 16);
        doc.setFontSize(9); doc.text(pdfText(`${val("dName") || "MediAssist AI"} | Generated ${new Date().toLocaleString()}`), 14, 22);
        return doc;
      }
      async function tablePdf(title, head, rows, file, foot) {
        if (!rows.length) { toast("No records to download."); return; }
        const nativeApp = Boolean(window.Capacitor &&
          typeof window.Capacitor.isNativePlatform === "function" &&
          window.Capacitor.isNativePlatform());

        // Keep the existing jsPDF download on browsers where its library is available.
        if (!nativeApp && window.jspdf && window.jspdf.jsPDF) {
          const doc = newPdf(title, true);
          if (!doc) return;
          doc.autoTable({ startY: 27, head: [head], body: rows.map(r => r.map(pdfText)), styles: { fontSize: 9, overflow: "linebreak" } });
          if (foot) doc.autoTable({ body: foot.map(r => r.map(pdfText)), theme: "plain", styles: { fontStyle: "bold" } });
          doc.save(`${file}-${todayISO()}.pdf`);
          return;
        }

        // Native Android and browsers without jsPDF use the built-in print-to-PDF path.
        const esc = value => String(value ?? "").replace(/[&<>"]/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;" }[ch]));
        let area = $("maiPdfPrintArea");
        if (!area) {
          area = document.createElement("section");
          area.id = "maiPdfPrintArea";
          area.style.display = "none";
          document.body.appendChild(area);
        }
        area.innerHTML = `
          <h1 style="font-size:20pt;margin:0 0 6mm">${esc(title)}</h1>
          <p style="font-size:9pt;margin:0 0 7mm">${esc(val("dName") || "MediAssist AI")} · ${esc(new Date().toLocaleString())}</p>
          <table><thead><tr>${head.map(x => `<th>${esc(x)}</th>`).join("")}</tr></thead>
          <tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${esc(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table>
          ${foot?.length ? `<table style="margin-top:7mm"><tbody>${foot.map(row => `<tr>${row.map(cell => `<td><strong>${esc(cell)}</strong></td>`).join("")}</tr>`).join("")}</tbody></table>` : ""}
        `;
        document.body.classList.add("mai-pdf-printing");
        try {
          await openNativePrint(title);
        } catch (error) {
          showPrintError(error);
        } finally {
          setTimeout(() => {
            document.body.classList.remove("mai-pdf-printing");
            area.remove();
          }, 1200);
        }
      }
      const sums = (list, key) => {
        const t = {};
        list.forEach(x => { const c = x.currency || ""; t[c] = (t[c] || 0) + Number(x[key] || 0); });
        return Object.entries(t).map(([c, n]) => `${c} ${n.toLocaleString()}`.trim()).join(", ") || "0";
      };

      $("billingPdfBtn").addEventListener("click", () => {
        const b = readJSON(STORAGE_KEYS.billing, []);
        tablePdf("Billing Ledger", ["Date", "Patient", "Service", "Amount", "Status"],
          b.map(x => [x.date, x.patient, x.service, `${x.currency} ${Number(x.total).toLocaleString()}`, x.status]), "billing",
          [["Paid", sums(b.filter(x => x.status === "Paid"), "total")], ["Pending", sums(b.filter(x => x.status !== "Paid"), "total")]]);
      });
      $("expensePdfBtn").addEventListener("click", () => {
        const e = readJSON(STORAGE_KEYS.expenses, []);
        tablePdf("Clinic Expenses", ["Date", "Description", "Category", "Notes", "Amount"],
          e.map(x => [x.date, x.title, x.category, x.notes, Number(x.amount).toLocaleString()]), "expenses",
          [["Total expenses", sums(e, "amount")]]);
      });
      $("summaryPdfBtn").addEventListener("click", () => {
        renderReportsAndDailySummary();
        const doc = newPdf("Daily Summary"); if (!doc) return;
        doc.setFontSize(11);
        doc.text(doc.splitTextToSize(pdfText(val("dailySummaryText")), 180), 14, 32);
        doc.save(`daily-summary-${val("summaryDateInput") || todayISO()}.pdf`);
      });

      const isoDay = d => d.toISOString().slice(0, 10);
      $("apptFrom").value = $("apptTo").value = todayISO();
      $("apptPeriod").addEventListener("change", e => { $("apptTo").hidden = e.target.value !== "custom"; });
      $("apptPdfBtn").addEventListener("click", () => {
        const period = val("apptPeriod");
        let from = val("apptFrom") || todayISO(), to = from;
        const d = new Date(from + "T00:00:00Z");
        if (period === "week") {
          d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
          from = isoDay(d); d.setUTCDate(d.getUTCDate() + 6); to = isoDay(d);
        } else if (period === "month") {
          from = from.slice(0, 7) + "-01";
          to = isoDay(new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)));
        } else if (period === "custom") {
          to = val("apptTo") || from;
          if (to < from) { toast("End date is before start date."); return; }
        }
        const list = readJSON(STORAGE_KEYS.appointments, []).filter(a => a.date >= from && a.date <= to)
          .sort((x, y) => `${x.date} ${x.time}`.localeCompare(`${y.date} ${y.time}`));
        tablePdf(`Appointments: ${from}${to !== from ? " to " + to : ""}`, ["Date", "Time", "Patient", "Phone", "Visit type", "Status"],
          list.map(a => [a.date, a.time, a.patient, a.phone, a.type, a.status]), "appointments");
      });

      const flat = v => Array.isArray(v) ? v.map(flat).filter(Boolean).join("; ")
        : v && typeof v === "object" ? Object.entries(v).map(([k, x]) => `${k}: ${flat(x)}`).join(", ")
        : String(v ?? "").startsWith("data:") ? "[image]" : String(v ?? "");
      $("exportBackupBtn").addEventListener("click", () => {
        const doc = newPdf("Clinic Data Backup"); if (!doc) return;
        let y = 27;
        Object.entries(STORAGE_KEYS).forEach(([name, key]) => {
          if (/key|token|pass|secret/i.test(name)) return;
          const data = readJSON(key, null);
          if (!data || (typeof data === "object" && !Object.keys(data).length)) return;
          (Array.isArray(data) ? data : [data]).forEach((rec, i) => {
            const rows = rec && typeof rec === "object"
              ? Object.entries(rec).map(([k, v]) => [k, flat(v)]).filter(r => r[1]) : [[name, flat(rec)]];
            doc.autoTable({ startY: y, head: [[{ content: `${name} ${i + 1}`, colSpan: 2 }]], body: rows.map(r => r.map(pdfText)),
              styles: { fontSize: 8, overflow: "linebreak" }, columnStyles: { 0: { cellWidth: 40 } } });
            y = doc.lastAutoTable.finalY + 4;
          });
        });
        doc.save(`mediassist-backup-${todayISO()}.pdf`);
        toast("PDF backup downloaded.");
      });

      /* Account: change email / password */
      async function authClient() {
        const api = window.MediAssistAuth || {};
        const list = [window.supabaseClient, window.sb, window.supabase, ...Object.values(api)];
        try { list.push(supabaseClient); } catch (e) {}
        try { if (api.getClient) list.push(await api.getClient()); } catch (e) {}
        Object.keys(window).forEach(k => { try { list.push(window[k]); } catch (e) {} });
        return list.find(c => c && c.auth && typeof c.auth.updateUser === "function");
      }
      async function updateAccount(btn, currentPassword, changes, message, fields) {
        btn.disabled = true;
        try {
          const client = await authClient();
          if (!client) throw new Error("Login system not found on this page.");
          const { data, error } = await client.auth.getUser();
          if (error || !data.user) throw new Error("Please log in again.");
          const check = await client.auth.signInWithPassword({ email: data.user.email, password: currentPassword });
          if (check.error) throw new Error("Current password is incorrect.");
          const result = await client.auth.updateUser(changes, changes.email ? { emailRedirectTo: location.origin + "/app.html" } : undefined);
          if (result.error) throw result.error;
          fields.forEach(id => { $(id).value = ""; });
          toast(message);
        } catch (e) { toast(e.message || "Could not update the account."); }
        btn.disabled = false;
      }
      $("changeEmailBtn").addEventListener("click", e => {
        const email = val("newEmail").trim(), pass = $("emailCurPass").value;
        if (!/^\S+@\S+\.\S+$/.test(email) || !pass) { toast("Enter a valid new email and your current password."); return; }
        updateAccount(e.currentTarget, pass, { email }, "Check BOTH your old and new inboxes and tap the confirmation link in each. The email changes only after both are confirmed.", ["newEmail", "emailCurPass"]);
      });
      $("changePassBtn").addEventListener("click", e => {
        const cur = $("curPass").value, p = $("newPass").value;
        if (!cur || p.length < 8) { toast("Enter current password and a new one of 8+ characters."); return; }
        if (p !== $("newPass2").value) { toast("New passwords do not match."); return; }
        updateAccount(e.currentTarget, cur, { password: p }, "Password changed.", ["curPass", "newPass", "newPass2"]);
      });

      /* ========================================================================
         13. DASHBOARD KPIs & CARDS REFRESH
         ======================================================================== */
      function refreshAllViews() {
        const patients = readJSON(STORAGE_KEYS.patients, []);
        const appts = readJSON(STORAGE_KEYS.appointments, []);
        const archive = readJSON(STORAGE_KEYS.prescriptions, []);
        const bills = readJSON(STORAGE_KEYS.billing, []);

        const today = todayISO();
        const todayAppts = appts.filter(a => a.date === today);
        const paid = bills.filter(b => b.status === "Paid").reduce((s, b) => s + Number(b.total || 0), 0);
        const pending = bills.filter(b => b.status !== "Paid").reduce((s, b) => s + Number(b.total || 0), 0);

        $("kpiRegistered").textContent = String(patients.length);
        $("kpiTodayTotal").textContent = `${todayAppts.length} / ${appts.length}`;
        $("kpiSavedRx").textContent = String(archive.length);
        $("kpiPaidPending").textContent = `${paid.toLocaleString()} / ${pending.toLocaleString()}`;

        $("badgeAppts").textContent = String(appts.length);
        $("badgeHistory").textContent = String(archive.length);
        $("storageBadge").textContent = safeStore.mode === "localStorage" ? "Saved Locally" : "Session Mode";

        $("dashApptList").innerHTML = appts.length
          ? appts.slice(0, 4).map(a => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #E2E8F0">
                <div><strong>${escapeHTML(a.patient)}</strong><br><small class="hint">${escapeHTML(a.date)} · ${escapeHTML(a.time || "")} (${escapeHTML(a.type)})</small></div>
                <span class="badge ${a.status === "Completed" ? "ok" : "warn"}">${escapeHTML(a.status)}</span>
              </div>`).join("")
          : `<div class="empty-box">No upcoming appointments. Click <strong>+ Book appointment</strong> to schedule one.</div>`;

        $("dashPatientList").innerHTML = patients.length
          ? patients.slice(0, 4).map(p => `
              <div style="display:flex;justify-content:space-between;align-items:center;padding:8px 0;border-bottom:1px solid #E2E8F0">
                <div><strong>${escapeHTML(p.pName)}</strong><br><small class="hint">${escapeHTML([p.pAge, p.pSex, p.pPhone].filter(Boolean).join(" · "))}</small></div>
                <button type="button" class="secondary" data-dash-load-pt="${p.id}" style="padding:4px 9px;font-size:12px">Load Rx</button>
              </div>`).join("")
          : `<div class="empty-box">No patients registered yet. Click <strong>+ Add Patient</strong> to register your first patient.</div>`;

        $("diagStorageInfo").textContent = `Storage engine: ${safeStore.mode}`;
        $("diagCountsInfo").textContent = `Records: ${patients.length} patients, ${appts.length} appointments, ${archive.length} saved prescriptions, ${bills.length} invoices.`;
        $("diagDoctorInfo").textContent = val("dName")
          ? `Doctor letterhead: ${val("dName")} (${val("dWhatsapp") || val("dPhone") || "No phone"})`
          : "Doctor letterhead: Blank (configure in Doctor Profile)";

        renderPatientsDirectory();
        renderAppointmentsTable();
        renderLabResults();
        renderBillingTable();
        renderExpensesTable();
        renderRxHistoryTable();
        renderReportsAndDailySummary();
        renderActivity();
      }

      $("dashPatientList").addEventListener("click", e => {
        const btn = e.target.closest("[data-dash-load-pt]");
        if (!btn) return;
        const patients = readJSON(STORAGE_KEYS.patients, []);
        const pt = patients.find(p => String(p.id) === btn.dataset.dashLoadPt);
        if (pt) {
          loadPatientIntoWorkspace(pt);
          switchView("prescriptions", "clinical");
        }
      });

      /* ========================================================================
         14. LIVE A4 PRESCRIPTION RENDERER (20 TEMPLATES + MEDICAL CADUCEUS LOGO)
         ======================================================================== */
      const fieldLine = (label, valueStr, unit = "") =>
        `<div class="f"><b>${label}</b><i>${escapeHTML(valueStr)}</i>${unit ? `<s>${unit}</s>` : ""}</div>`;

      const parseDoseSlots = freq => {
        const f = (freq || "").toLowerCase();
        if (/tds|tid|three|qds|qid|four|1-1-1|q8/.test(f)) return [1, 1, 1];
        if (/bd|bid|twice|1-0-1|q12/.test(f)) return [1, 0, 1];
        if (/hs|bedtime|night/.test(f)) return [0, 0, 1];
        if (/od|once|daily|qd/.test(f)) return [1, 0, 0];
        return [0, 0, 0];
      };

      function renderRx() {
        const tpl = TEMPLATES[activeDesignIndex % 10];
        const isTableLayout = activeDesignIndex >= 10;

        const ccLines = [
          ...[...selectedSymptoms].map(k => SYMPTOM_DB.find(s => s.key === k)?.label).filter(Boolean),
          val("hpiInput")
        ].filter(Boolean).join("\n");

        const meds = getMedicinesList();
        const dxLine = [
          val("ddxText"),
          confirmedDiagnoses.length ? `Confirmed: ${confirmedDiagnoses.join("; ")}` : ""
        ].filter(Boolean).join(" | ");

        const adviceLines = [
          val("planText"),
          val("adviceInput"),
          val("followupInput") ? `Follow-up: ${val("followupInput")}` : ""
        ].filter(Boolean).join("\n");

        const multiSpecs = [...document.querySelectorAll("#doctorMultiSpecialties input:checked")].map(cb => cb.value);
        const specialtyLine = [val("dSpecialty"), ...multiSpecs].filter((v, i, a) => v && a.indexOf(v) === i).join(", ");

        const contactItems = [
          val("dPhone") ? `Tel: ${escapeHTML(val("dPhone"))}` : "",
          val("dReg") ? `PMDC: ${escapeHTML(val("dReg"))}` : "",
          val("dTimings") ? escapeHTML(val("dTimings")) : ""
        ].filter(Boolean).join(" | ");

        const headerHtml = `
          <div class="hd">
            <div class="lg">${CADUCEUS_SVG}</div>
            <div class="hc">
              <h1 class="nm">${escapeHTML(val("dName"))}</h1>
              <div class="dg">${escapeHTML([val("dDegree"), val("dDeg")].filter(Boolean).join(" · "))}</div>
              <div class="sb">${escapeHTML([val("dClinic"), val("dHosp"), specialtyLine].filter(Boolean).join(" · "))}</div>
              <div class="sb"><b>${contactItems}</b></div>
            </div>
          </div>`;

        const visitDateStr = (val("pDate") ? new Date(val("pDate") + "T00:00:00") : new Date()).toLocaleDateString("en-GB");
        const patientHtml = isTableLayout
          ? `<div class="pt" style="display:block">
              <div class="rw">${fieldLine("Name:", val("pName"))}${fieldLine("Age:", val("pAge"))}${fieldLine("Sex:", val("pSex"))}${fieldLine("Date:", visitDateStr)}</div>
              <div class="rw" style="margin-top:7px">${fieldLine("Address / Phone:", [val("pAddress"), val("pPhone")].filter(Boolean).join(" · "))}${fieldLine("Allergies:", val("pAllergies"))}</div>
              <div class="chips">${fieldLine("BP", val("pBP"), "mmHg")}${fieldLine("HR", val("pHR"), "/min")}${fieldLine("SpO₂", val("pSpO2"), "%")}${fieldLine("Temp", val("pTemp"), "°F")}${fieldLine("Weight", val("pWeight"), "kg")}</div>
            </div>`
          : `<div class="pt">
              <div class="pl">
                <div class="rw">${fieldLine("Name:", val("pName"))}<div class="f" style="flex:0 0 33%"><b>Sex:</b><i>${escapeHTML(val("pSex"))}</i></div></div>
                <div class="rw">${fieldLine("Address:", [val("pAddress"), val("pPhone")].filter(Boolean).join(" · "))}</div>
                <div class="rw">${fieldLine("Age:", val("pAge"))}${fieldLine("Weight:", val("pWeight") ? val("pWeight") + " kg" : "")}${fieldLine("Date:", visitDateStr)}</div>
              </div>
              <div class="vt">${fieldLine("BP:", val("pBP"), "mmHg")}${fieldLine("HR:", val("pHR"), "/min")}${fieldLine("SpO₂:", val("pSpO2"), "%")}${fieldLine("Temp:", val("pTemp"), "°F")}</div>
            </div>`;

        const leftColHtml = `
          <div class="lf">
            <div class="sec"><h5>C/C:</h5><pre>${escapeHTML(ccLines)}</pre></div>
            <div class="sec"><h5>O/E:</h5><pre>${escapeHTML(val("examText"))}</pre></div>
            <div class="sec"><h5>Investigations:</h5><pre>${escapeHTML(val("ixText"))}</pre></div>
          </div>`;

        const historyText = val("pHistory");
        const allergyText = isTableLayout ? "" : val("pAllergies");
        const bloodText = val("pBlood");
        const historyHtml = historyText || allergyText || bloodText
          ? `<div class="dxl hist" style="margin-top:auto;padding:6px 0;white-space:pre-wrap;overflow-wrap:anywhere">${[
              allergyText ? `<b>Allergies:</b> ${escapeHTML(allergyText)}` : "",
              bloodText ? `<b>Blood Group:</b> ${escapeHTML(bloodText)}` : "",
              historyText ? `<b>Chronic Medical / Surgical History / Medications History / Family History:</b> ${escapeHTML(historyText)}` : ""
            ].filter(Boolean).join("<br>")}</div>`
          : "";

        const footerHtml = `<div class="ft">${fieldLine("Follow Up:", val("followupInput"))}<div class="sg">Doctor Signature &amp; Stamp</div></div>`;

        let rightColHtml = "";
        if (!isTableLayout) {
          rightColHtml = `
            <div class="rt">
              <div class="wm">${CADUCEUS_SVG}</div>
              <div class="tx">Rx:</div>
              <div class="md">
                ${dxLine ? `<div class="dxl"><b>Dx:</b> ${escapeHTML(dxLine.replace(/\n/g, ", "))}</div>` : ""}
                ${meds.map((m, i) => `
                  <div class="m">
                    <b>${i + 1}. ${escapeHTML(m.name)}</b><br>
                    ${[m.strength, m.form, m.route, m.dose, m.frequency, m.duration ? (/^\d/.test(m.duration) ? `for ${m.duration}` : m.duration) : "", m.meal, m.extra].filter(Boolean).map(escapeHTML).join(" · ")}
                    <div class="u">${escapeHTML(m.urdu)}</div>
                  </div>`).join("")}
                ${adviceLines ? `<div class="dxl advx" style="margin-top:10px"><b>Advice:</b><br>${escapeHTML(adviceLines)}</div>` : ""}
              </div>
              ${historyHtml}
              ${footerHtml}
            </div>`;
        } else {
          let rowsHtml = "";
          for (let i = 0; i < Math.max(10, meds.length); i++) {
            const m = meds[i];
            const s = m ? parseDoseSlots(m.frequency) : [0, 0, 0];
            const beforeMeal = m && /before|empty/i.test(m.meal);
            const afterMeal = m && /after|with/i.test(m.meal);
            const circle = on => `<div class="c"><span class="o${on ? " on" : ""}"></span></div>`;
            rowsHtml += `
              <div class="tr">
                <div class="c" style="color:#94A3B8">${i + 1}</div>
                <div>${m ? `<b>${escapeHTML(m.name)}</b> ${escapeHTML(m.strength)}${m.extra ? `<br>${escapeHTML(m.extra)}` : ""}<div class="u">${escapeHTML(m.urdu)}</div>` : ""}</div>
                <div>${m ? escapeHTML(m.dose) : ""}</div>
                ${circle(s[0])}${circle(s[1])}${circle(s[2])}${circle(beforeMeal)}${circle(afterMeal)}
                <div>${m ? escapeHTML(m.duration) : ""}</div>
              </div>`;
          }
          rightColHtml = `
            <div class="rt">
              <div class="wm">${CADUCEUS_SVG}</div>
              <div class="rxh"><em>Rx</em><div class="f"><b>Diagnosis:</b><i>${escapeHTML(dxLine.replace(/\n/g, ", "))}</i></div></div>
              <div class="tb">
                <div class="tr th">
                  <div class="c">#</div><div>MEDICINE &amp; STRENGTH</div><div>DOSE</div>
                  <div class="c">MORN</div><div class="c">NOON</div><div class="c">NIGHT</div>
                  <div class="c">BEFORE</div><div class="c">AFTER</div><div>DAYS</div>
                </div>
                ${rowsHtml}
              </div>
              <div class="adv">Advice / Instructions:<div class="al">${escapeHTML(adviceLines)}</div></div>
              <div style="flex:1"></div>
              ${historyHtml}
              ${footerHtml}
            </div>`;
        }

        const sheet = $("rxSheet");
        sheet.className = [tpl[5], tpl[6] ? "bxs" : "", tpl[7] ? "sf" : ""].filter(Boolean).join(" ");
        sheet.style.setProperty("--p", tpl[1]);
        sheet.style.setProperty("--a", tpl[2]);
        sheet.style.setProperty("--pa", tpl[3]);
        sheet.style.setProperty("--t", tpl[4]);
        sheet.innerHTML = `<div class="fit">${headerHtml}${patientHtml}<div class="bd">${leftColHtml}${rightColHtml}</div></div><div class="tf">${[val("dAddr") ? `Clinic Address: ${escapeHTML(val("dAddr"))}` : "", val("dWhatsapp") ? `WhatsApp: ${escapeHTML(val("dWhatsapp"))}` : ""].filter(Boolean).join(" | ")}</div>`;
        buildSecondPage(sheet, meds.length, isTableLayout);
        fitRxContent(sheet);
        const second = $("rxSheet2");
        if (second) fitRxContent(second);
        fitRxPreview();
        if (document.fonts) document.fonts.ready.then(() => [sheet, $("rxSheet2")].forEach(x => x && x.isConnected && fitRxContent(x)));
      }

      // Shrinks a long prescription so everything stays on one page above the clinic address.
      function fitRxContent(sheet) {
        const fit = sheet.querySelector(".fit");
        const foot = sheet.querySelector(".tf");
        if (!fit || !foot) return;
        fit.style.cssText = "";
        // Measure on an off-screen copy, so this also works while the preview tab is hidden.
        const probe = sheet.cloneNode(true);
        probe.style.cssText += ";position:fixed;left:-10000px;top:0;transform:none;display:flex;";
        document.body.appendChild(probe);
        const inner = probe.querySelector(".fit");
        const room = probe.querySelector(".tf").offsetTop - inner.offsetTop - 6;
        const width = inner.offsetWidth;
        let scale = 1;
        inner.style.flex = "none";
        for (let n = 0; n < 8; n++) {
          inner.style.width = `${width / scale}px`;
          const need = inner.scrollHeight;
          if (need * scale <= room) break;
          scale = Math.max(0.45, Math.min(scale - 0.02, room / need));
        }
        probe.remove();
        fit.style.cssText = scale === 1
          ? `height:${room}px;flex:none`
          : `width:${width / scale}px;height:${room / scale}px;flex:none;transform:scale(${scale});transform-origin:0 0`;
      }

      // Doctor's choice: print one page, or split the medicines over two larger-print pages.
      let splitRx = false;

      function buildSecondPage(sheet, count, isTable) {
        const old = $("rxSheet2");
        if (old) old.remove();
        document.documentElement.classList.toggle("rx-split", splitRx);
        sheet.classList.toggle("split", splitRx);
        if (!splitRx) return;
        const second = sheet.cloneNode(true);
        second.id = "rxSheet2";
        const half = Math.ceil(count / 2);
        const itemSelector = isTable ? ".tb .tr:not(.th)" : ".md .m";
        sheet.querySelectorAll(itemSelector).forEach((el, i) => { if (i >= half) el.remove(); });
        second.querySelectorAll(itemSelector).forEach((el, i) => { if (i < half || i >= count) el.remove(); });
        // Advice and history go on page 2; C/C, O/E and Investigations stay on page 1.
        sheet.querySelectorAll(".advx, .adv, .hist").forEach(el => el.remove());
        second.querySelectorAll(".lf").forEach(el => el.remove());
        [sheet, second].forEach((pageSheet, i) => {
          const foot = pageSheet.querySelector(".tf");
          foot.append(`${foot.textContent ? " | " : ""}Page ${i + 1} of 2`);
        });
        sheet.after(second);
      }

      $("splitRxBtn").addEventListener("click", () => {
        splitRx = !splitRx;
        const btn = $("splitRxBtn");
        btn.textContent = `Split into 2 Pages: ${splitRx ? "ON" : "OFF"}`;
        btn.setAttribute("aria-pressed", String(splitRx));
        renderRx();
      });

      function fitRxPreview() {
        const box = $("rxBox");
        const sheet = $("rxSheet");
        if (!box || !sheet) return;
        const w = box.clientWidth;
        if (!w) return;
        const scale = w / 794;
        sheet.style.transform = `scale(${scale})`;
        let height = 1123 * scale;
        const second = $("rxSheet2");
        if (second) {
          second.style.transform = `scale(${scale})`;
          second.style.marginTop = `${12 - 1123 * (1 - scale)}px`;
          height += 1123 * scale + 12;
        }
        box.style.height = `${Math.round(height)}px`;
      }

      function selectDesign(index) {
        activeDesignIndex = index;
        document.querySelectorAll("#designGrid .design-btn").forEach((btn, i) => {
          btn.classList.toggle("selected", i === index);
        });
        $("designLabel").textContent = `Design ${index + 1} of 20`;
        renderRx();
      }

      const designGrid = $("designGrid");
      designGrid.innerHTML =
        `<div class="group-label">Plain clinical letterheads (1–10)</div>` +
        TEMPLATES.map((t, i) => `<button type="button" class="design-btn" data-tpl="${i}">${i + 1}. ${t[0]}<small>Plain</small></button>`).join("") +
        `<div class="group-label">Structured medicine-table layouts (11–20)</div>` +
        TEMPLATES.map((t, i) => `<button type="button" class="design-btn" data-tpl="${i + 10}">${i + 11}. ${t[0]}<small>Table</small></button>`).join("");

      designGrid.addEventListener("click", e => {
        const btn = e.target.closest("[data-tpl]");
        if (btn) selectDesign(Number(btn.dataset.tpl));
      });

      $("previewRefreshBtn").addEventListener("click", () => {
        renderRx();
        toast("A4 prescription preview refreshed.");
      });

      /* ========================================================================
         15. NEW PRESCRIPTION MODAL & SINGLE-PAGE A4 PRINT
         ======================================================================== */
      const newRxModal = $("newRxModal");
      $("newRxBtn").addEventListener("click", () => newRxModal.classList.add("open"));
      $("cancelNewRxBtn").addEventListener("click", () => newRxModal.classList.remove("open"));
      newRxModal.addEventListener("click", e => {
        if (e.target === newRxModal) newRxModal.classList.remove("open");
      });

      function resetPrescriptionForm() {
        PATIENT_FORM_IDS.forEach(id => { if ($(id)) $(id).value = ""; });
        $("pDate").value = todayISO();
        ["symptomSearch", "hpiInput", "examText", "ddxText", "ixQuickInput", "ixText", "planText", "finalDxInput", "followupInput", "adviceInput", "safeEgfr", "safeHomeMeds"].forEach(id => {
          if ($(id)) $(id).value = "";
        });
        ["safePregnancy", "safeTrimester", "safeLactation", "safeKidney", "safeLiver"].forEach(id => {
          if ($(id)) $(id).selectedIndex = 0;
        });
        document.querySelectorAll(".safe-cond").forEach(cb => cb.checked = false);
        $("manualSafetyResults").innerHTML = "";

        selectedSymptoms.clear();
        confirmedDiagnoses.length = 0;
        renderSymptomChipsAndPathway();
        renderFinalDiagnoses();

        $("medicinesContainer").innerHTML = "";
        medRowCounter = 0;
        addMedicineRow();
        runAutoSafetyCheck();
        renderRx();
        addActivity("Started a new prescription");
      }

      $("confirmNewRxBtn").addEventListener("click", () => {
        newRxModal.classList.remove("open");
        resetPrescriptionForm();
        toast("Started a fresh prescription.");
      });

      $("dashNewRxJumpBtn").addEventListener("click", () => {
        resetPrescriptionForm();
        switchView("prescriptions", "patients");
        toast("Ready for new prescription — enter patient details.");
      });

      async function openNativePrint(jobName) {
        if (typeof window.__maiPrintWebView === "function") {
          await window.__maiPrintWebView(jobName || "MediAssist Prescription");
          return;
        }
        const cap = window.Capacitor;
        if (cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform()) {
          throw new Error("MediAssist native print bridge is missing.");
        }
        window.print();
      }
      function showPrintError(error) {
        console.error("MediAssist print failed", error);
        toast("Could not open printing. Please try again.");
      }

      $("printRxBtn").addEventListener("click", () => {
        renderRx();
        setTimeout(() => openNativePrint("MediAssist Prescription").catch(showPrintError), 80);
      });

      /* ========================================================================
         16. LIVE INPUT LISTENERS & INITIALIZATION
         ======================================================================== */
      document.addEventListener("input", e => {
        if (e.target.closest(".med-card")) return;
        renderRx();
        if (["pAllergies", "pPregnancy", "safeEgfr", "safeHomeMeds"].includes(e.target.id)) {
          runAutoSafetyCheck();
        }
      });

      document.addEventListener("change", e => {
        if (e.target.closest("#drugSafetyPanel") || ["pAllergies", "pPregnancy"].includes(e.target.id) || e.target.closest("#doctorMultiSpecialties")) {
          runAutoSafetyCheck();
          renderRx();
        }
      });

      if (typeof ResizeObserver !== "undefined") {
        new ResizeObserver(fitRxPreview).observe($("rxBox"));
      }
      window.addEventListener("resize", fitRxPreview);

      $("ixCatalogList").innerHTML = IX_CATALOG.map(x => `<option value="${escapeHTML(x)}">`).join("");
      const today = todayISO();
      ["pDate", "apptDate", "labDate", "billDate", "expDate", "summaryDateInput"].forEach(id => {
        if ($(id)) $(id).value = today;
      });

      renderNotifications();
      loadDoctorProfile();
      addMedicineRow();
      runAutoSafetyCheck();
      refreshAllViews();
      selectDesign(0);
      switchView("dashboard");
    })();
