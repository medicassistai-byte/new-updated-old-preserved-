/* MediAssist AI — Header developer credit + combined Urdu medicine instructions */
(() => {
  "use strict";

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const urduDigits = value => String(value).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

  const frequencyMap = {
    "od": "دن میں ایک بار", "once daily": "دن میں ایک بار", "daily": "روزانہ ایک بار",
    "bd": "دن میں دو بار", "bid": "دن میں دو بار", "twice daily": "دن میں دو بار",
    "tds": "دن میں تین بار", "tid": "دن میں تین بار", "three times daily": "دن میں تین بار",
    "qds": "دن میں چار بار", "qid": "دن میں چار بار", "four times daily": "دن میں چار بار",
    "hs": "رات سونے سے پہلے", "at bedtime": "رات سونے سے پہلے",
    "prn": "ضرورت کے وقت", "as needed": "ضرورت کے وقت",
    "stat": "فوراً ایک بار", "once": "ایک بار",
    "every 4 hours": "ہر ۴ گھنٹے بعد", "every 6 hours": "ہر ۶ گھنٹے بعد",
    "every 8 hours": "ہر ۸ گھنٹے بعد", "every 12 hours": "ہر ۱۲ گھنٹے بعد",
    "weekly": "ہفتے میں ایک بار", "once weekly": "ہفتے میں ایک بار"
  };

  const mealMap = {
    "before meals": "کھانے سے پہلے",
    "after meals": "کھانے کے بعد",
    "with meals": "کھانے کے ساتھ",
    "at bedtime": "رات سونے سے پہلے",
    "on an empty stomach": "خالی پیٹ",
    "as needed": "ضرورت کے وقت"
  };

  function translateDuration(raw) {
    const value = String(raw || "").trim();
    if (!value) return "";
    if (/continuous|continuously|ongoing|long[\s-]?term|indefinite/i.test(value)) {
      return "مدت: مسلسل جاری رکھیں";
    }
    const match = value.match(/(\d+(?:\.\d+)?)\s*(day|days|d|week|weeks|wk|wks|month|months|mo|mos)?/i);
    if (!match) return "";
    const n = urduDigits(match[1]);
    const unit = (match[2] || "days").toLowerCase();
    if (/^(day|days|d)$/.test(unit)) return `مدت: ${n} دن تک`;
    if (/^(week|weeks|wk|wks)$/.test(unit)) return `مدت: ${n} ہفتے تک`;
    return `مدت: ${n} ماہ تک`;
  }

  function ensureHeaderCredit() {
    const header = $(".topbar");
    const brand = $(".topbar .brand");
    if (!header || !brand || $("#maiDeveloperCredit")) return;

    const credit = document.createElement("div");
    credit.id = "maiDeveloperCredit";
    credit.innerHTML = `
      <div class="mai-credit-name">Developed by Dr Usama Muslim (MBBS)</div>
      <div class="mai-credit-contact">
        <span>WhatsApp: 03409345980</span>
        <span class="mai-credit-separator">|</span>
        <a href="mailto:usamamuslim2000@gmail.com">usamamuslim2000@gmail.com</a>
      </div>`;

    const actions = $(".top-actions", header);
    if (actions) header.insertBefore(credit, actions);
    else header.appendChild(credit);
  }

  function addStyles() {
    if ($("#maiHeaderUrduAddonStyles")) return;
    const style = document.createElement("style");
    style.id = "maiHeaderUrduAddonStyles";
    style.textContent = `
      .topbar{column-gap:18px}
      #maiDeveloperCredit{margin-left:auto;margin-right:8px;min-width:230px;
        color:#eaf5f3;text-align:right;line-height:1.55}
      #maiDeveloperCredit .mai-credit-name{font-size:13px;font-weight:800}
      #maiDeveloperCredit .mai-credit-contact{font-size:11px;color:#c9ddda}
      #maiDeveloperCredit a{color:#d9f3ed;text-decoration:none}
      #maiDeveloperCredit a:hover{text-decoration:underline}
      #maiDeveloperCredit .mai-credit-separator{padding:0 5px;opacity:.65}
      .mai-duration-urdu{display:none!important}
      .m-urdu{display:block;width:100%;direction:rtl;text-align:right;
        unicode-bidi:plaintext;white-space:normal}
      @media(max-width:700px){
        #maiDeveloperCredit{order:3;flex:1 1 100%;margin:4px 0 0;text-align:left}
        #maiDeveloperCredit .mai-credit-contact{display:flex;flex-wrap:wrap;gap:3px 8px}
        #maiDeveloperCredit .mai-credit-separator{display:none}
        .topbar{align-items:flex-start}
      }
    `;
    document.head.appendChild(style);
  }

  function refreshUrdu(card, shouldRefreshPreview = true) {
    const frequencyInput = $(".m-frequency", card);
    const durationInput = $(".m-duration", card);
    const mealInput = $(".m-meal", card);
    const output = $(".m-urdu", card);
    if (!output) return;

    const frequencyRaw = (frequencyInput?.value || "").trim();
    const durationRaw = (durationInput?.value || "").trim();
    const mealRaw = (mealInput?.value || "").trim();

    const frequency = frequencyMap[frequencyRaw.toLowerCase()] || "";
    const duration = translateDuration(durationRaw);
    const meal = mealMap[mealRaw.toLowerCase()] || "";
    const parts = [frequency, duration, meal].filter(Boolean);

    output.textContent = parts.length
      ? `(${parts.join("، ")}۔)`
      : "اردو ہدایات یہاں ظاہر ہوں گی۔";

    if (shouldRefreshPreview) {
      const harmlessField = $("#hpi");
      if (harmlessField) harmlessField.dispatchEvent(new Event("input", { bubbles: true }));
    }
  }

  function attachMedicineCard(card) {
    if (card.dataset.maiUrduCombined === "1") return;
    if (!$(".m-urdu", card)) return;
    card.dataset.maiUrduCombined = "1";

    const controls = [
      ".m-frequency", ".m-duration", ".m-meal",
      ".mai-duration-number", ".mai-duration-unit"
    ];
    controls.forEach(selector => {
      $$(selector, card).forEach(control => {
        control.addEventListener("input", () => refreshUrdu(card));
        control.addEventListener("change", () => refreshUrdu(card));
      });
    });

    $$(".mai-duration-urdu", card).forEach(el => { el.style.display = "none"; });
    refreshUrdu(card, false);
  }

  function scanMedicineCards(root = document) {
    if (root.matches?.(".medcard")) attachMedicineCard(root);
    $$(".medcard", root).forEach(attachMedicineCard);
  }

  function init() {
    addStyles();
    ensureHeaderCredit();
    scanMedicineCards();

    const observer = new MutationObserver(records => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.nodeType === 1) {
            if (node.matches?.(".medcard,.topbar")) {
              if (node.matches(".medcard")) attachMedicineCard(node);
              if (node.matches(".topbar")) ensureHeaderCredit();
            }
            scanMedicineCards(node);
          }
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    setTimeout(() => {
      ensureHeaderCredit();
      scanMedicineCards();
    }, 300);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
