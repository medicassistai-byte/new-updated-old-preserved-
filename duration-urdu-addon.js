/* MediAssist AI — Duration unit + Urdu translation add-on
 * Keeps the existing .m-duration field as the saved/printed value.
 */
(() => {
  "use strict";

  const DURATION_SELECTOR = ".m-duration";

  const urduDigits = value => String(value).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);
  const unitUrdu = {
    days: "دن",
    weeks: "ہفتے",
    months: "مہینے"
  };

  function toUrdu(value, unit, continuous) {
    if (continuous) return "مسلسل جاری رکھیں";
    const n = Number(value);
    if (!Number.isFinite(n) || n <= 0) return "مدت درج کریں";
    const safeNumber = urduDigits(n);
    return `${safeNumber} ${unitUrdu[unit] || "دن"}`;
  }

  function addStyles() {
    if (document.getElementById("mai-duration-urdu-style")) return;
    const style = document.createElement("style");
    style.id = "mai-duration-urdu-style";
    style.textContent = `
      .mai-duration-control{display:flex;gap:9px;align-items:stretch;width:100%}
      .mai-duration-control .mai-duration-number{flex:1 1 55%;min-width:0}
      .mai-duration-control .mai-duration-unit{flex:0 0 42%;min-width:125px}
      .mai-duration-urdu{margin-top:7px;padding:8px 11px;border:1px solid #d8e7e8;
        border-radius:8px;background:#f3faf9;color:#174f50;font-size:14px;
        direction:rtl;text-align:right;line-height:1.7}
      .mai-duration-urdu small{display:block;direction:ltr;text-align:left;color:#64748b;font-size:10px}
      @media(max-width:520px){.mai-duration-control{flex-direction:column}
        .mai-duration-control .mai-duration-unit{flex-basis:auto;width:100%}}
    `;
    document.head.appendChild(style);
  }

  function setupDuration(input) {
    if (input.dataset.maiDurationReady === "1") return;
    input.dataset.maiDurationReady = "1";
    addStyles();

    const original = (input.value || "").trim();
    let initialValue = "", initialUnit = "days", initialContinuous = false;
    if (/continuous|ongoing|indefinite/i.test(original)) {
      initialContinuous = true;
    } else {
      const match = original.match(/(\d+(?:\.\d+)?)\s*(day|days|d|week|weeks|wk|wks|month|months|mo|mos)?/i);
      if (match) {
        initialValue = match[1];
        const u = (match[2] || "days").toLowerCase();
        if (/week|wk/.test(u)) initialUnit = "weeks";
        else if (/month|^mo/.test(u)) initialUnit = "months";
      }
    }

    const wrapper = document.createElement("div");
    wrapper.className = "mai-duration-control";

    const number = document.createElement("input");
    number.type = "number";
    number.min = "1";
    number.step = "1";
    number.inputMode = "numeric";
    number.className = "mai-duration-number";
    number.placeholder = "e.g. 7";
    number.setAttribute("aria-label", "Duration number");
    number.value = initialValue;

    const unit = document.createElement("select");
    unit.className = "mai-duration-unit";
    unit.setAttribute("aria-label", "Duration unit");
    unit.innerHTML = `
      <option value="days">Days</option>
      <option value="weeks">Weeks</option>
      <option value="months">Months</option>
      <option value="continuous">Continuous</option>`;
    unit.value = initialContinuous ? "continuous" : initialUnit;

    const urdu = document.createElement("div");
    urdu.className = "mai-duration-urdu";
    urdu.setAttribute("dir", "rtl");
    urdu.setAttribute("aria-live", "polite");
    urdu.innerHTML = `<small>Urdu duration</small><span></span>`;

    input.type = "text";
    input.readOnly = true;
    input.tabIndex = -1;
    input.setAttribute("aria-hidden", "true");
    input.style.cssText = "position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip:rect(0,0,0,0)!important;white-space:nowrap!important;border:0!important;";
    input.insertAdjacentElement("afterend", wrapper);
    wrapper.append(number, unit);
    wrapper.insertAdjacentElement("afterend", urdu);

    function update() {
      const continuous = unit.value === "continuous";
      number.disabled = continuous;
      number.required = !continuous;
      input.value = continuous
        ? "Continuous"
        : (number.value && Number(number.value) > 0
          ? `${number.value} ${unit.value}`
          : "");
      const translated = toUrdu(number.value, unit.value, continuous);
      urdu.querySelector("span").textContent = translated;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.dispatchEvent(new Event("change", { bubbles: true }));
    }

    number.addEventListener("input", update);
    unit.addEventListener("change", update);
    update();
  }

  function scan(root = document) {
    if (root.matches?.(DURATION_SELECTOR)) setupDuration(root);
    root.querySelectorAll?.(DURATION_SELECTOR).forEach(setupDuration);
  }

  function init() {
    scan();
    const observer = new MutationObserver(records => {
      records.forEach(record => record.addedNodes.forEach(node => {
        if (node.nodeType === 1) scan(node);
      }));
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();
