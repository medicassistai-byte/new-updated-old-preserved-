try {
(function(){
    const btn=document.getElementById('runGeminiDrugSafetyBtn');
    if(!btn) return;
    btn.addEventListener('click', async function(){
      const out=document.getElementById('geminiDrugSafetyResult');
      const meds=[...document.querySelectorAll('#medicinesContainer .med-card')].map(card=>({
        name:card.querySelector('.m-name')?.value?.trim()||'',
        strength:card.querySelector('.m-strength')?.value?.trim()||'',
        form:card.querySelector('.m-form')?.value||'',
        route:card.querySelector('.m-route')?.value||'',
        dose:card.querySelector('.m-dose')?.value?.trim()||'',
        frequency:card.querySelector('.m-freq')?.value?.trim()||'',
        duration:card.querySelector('.m-dur')?.value?.trim()||''
      })).filter(m=>m.name);
      const home=(document.getElementById('safeHomeMeds')?.value||'').split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean);
      if(!meds.length&&!home.length){out.textContent='Add at least one prescribed or current medicine first.';return;}
      btn.disabled=true; out.textContent='Sending de-identified medicine details for Gemini review…';
      try{
        const headers=window.MediAssistAuth?await window.MediAssistAuth.headers({'Content-Type':'application/json'}):{'Content-Type':'application/json'};
        const apiOrigin='https://getmediassist.online';
        const res=await fetch(apiOrigin+'/api/drug-safety-check',{method:'POST',headers,body:JSON.stringify({
          medicines:meds,home_medicines:home,allergies:document.getElementById('pAllergies')?.value||'',
          age:document.getElementById('pAge')?.value||'',sex:document.getElementById('pSex')?.value||'',
          pregnancy_status:document.getElementById('safePregnancy')?.value||'unknown',trimester:document.getElementById('safeTrimester')?.value||'',
          lactation:document.getElementById('safeLactation')?.value||'unknown',egfr:document.getElementById('safeEgfr')?.value||'',
          renal_impairment:document.getElementById('safeKidney')?.value||'no',hepatic_impairment:document.getElementById('safeLiver')?.value||'no',
          comorbidities:[...document.querySelectorAll('.safe-cond:checked')].map(x=>x.value)
        })});
        const raw=await res.text();
        let data;
        try { data=JSON.parse(raw); }
        catch (_) {
          throw new Error('The drug-safety API returned a webpage instead of JSON (HTTP '+res.status+'). Check the deployed /api/drug-safety-check route on getmediassist.online.');
        }
        if(!res.ok) throw new Error(data.error||('HTTP '+res.status));
      
        // Compact Gemini AI Drug Safety Report
        out.replaceChildren();

        let report = data;

        if (typeof report === 'string') {
          try { report = JSON.parse(report); }
          catch { report = { assessment: report }; }
        }

        const wrapper = document.createElement('div');
        Object.assign(wrapper.style, {
          display: 'grid',
          gap: '10px',
          width: '100%'
        });

        const add = (parent, tag, value, styles = {}) => {
          const el = document.createElement(tag);
          el.textContent = String(value);
          Object.assign(el.style, styles);
          parent.appendChild(el);
          return el;
        };

        add(wrapper, 'h3', 'Drug Safety Summary', {
          margin: '4px 0',
          fontSize: '17px',
          color: '#172554'
        });

        const findings = [];

        const walk = (obj, path = '') => {
          if (obj === null || obj === undefined) return;

          if (Array.isArray(obj)) {
            obj.forEach(item => walk(item, path));
            return;
          }

          if (typeof obj !== 'object') return;

          const keys = Object.keys(obj).map(k => k.toLowerCase());

          const isFinding =
            (keys.some(k => /severity|risk_level/.test(k)) &&
             keys.some(k => /medicine|drug|interaction|contraindication|condition/.test(k))) ||
            keys.some(k => /interaction_details|contraindication_details/.test(k));

          if (isFinding) {
            findings.push({ ...obj, _path: path });
            return;
          }

          Object.entries(obj).forEach(([key, value]) => {
            if (!['success', 'status', 'message', 'error'].includes(key.toLowerCase())) {
              walk(value, path ? path + ' ' + key : key);
            }
          });
        };

        walk(report);

        const getValue = (obj, patterns) => {
          for (const [key, value] of Object.entries(obj)) {
            if (patterns.some(p => p.test(key)) &&
                value !== null && value !== undefined && value !== '') {
              return Array.isArray(value)
                ? value.map(x => typeof x === 'object' ? JSON.stringify(x) : x).join(', ')
                : typeof value === 'object' ? JSON.stringify(value) : String(value);
            }
          }
          return '';
        };

        const renderGroup = (heading, items, color) => {
          if (!items.length) return;

          const section = document.createElement('section');
          Object.assign(section.style, {
            padding: '12px',
            border: '1px solid #e2e8f0',
            borderLeft: '4px solid ' + color,
            borderRadius: '10px',
            background: '#fff'
          });

          add(section, 'h4', heading, {
            margin: '0 0 8px',
            fontSize: '14px',
            color: '#1e293b'
          });

          items.forEach(item => {
            const medicines = getValue(item, [/medicine/, /drug/]);
            const severity = getValue(item, [/severity/, /risk_level/]);
            const reason = getValue(item, [/explanation/, /description/, /reason/, /risk/]);
            const condition = getValue(item, [/condition/, /comorbid/, /patient_factor/]);
            const recommendation = getValue(item, [/recommendation/, /action/, /management/]);

            const line = [
              medicines,
              condition ? 'Patient condition: ' + condition : '',
              reason,
              recommendation ? 'Action: ' + recommendation : ''
            ].filter(Boolean).join(' — ');

            const row = document.createElement('div');
            row.style.marginTop = '8px';

            if (severity) {
              add(row, 'span', severity.toUpperCase(), {
                display: 'inline-block',
                padding: '3px 8px',
                marginBottom: '5px',
                borderRadius: '20px',
                background: /contraindicated|critical|major|high/i.test(severity)
                  ? '#fee2e2' : /moderate/i.test(severity)
                  ? '#ffedd5' : '#dcfce7',
                color: /contraindicated|critical|major|high/i.test(severity)
                  ? '#991b1b' : /moderate/i.test(severity)
                  ? '#9a3412' : '#166534',
                fontSize: '11px',
                fontWeight: '700'
              });
            }

            add(row, 'p', line || 'Finding requires clinical review.', {
              margin: '0',
              fontSize: '13px',
              lineHeight: '1.5',
              color: '#334155',
              overflowWrap: 'anywhere'
            });

            section.appendChild(row);
          });

          wrapper.appendChild(section);
        };

        const interactions = findings.filter(item =>
          /interaction|drug interaction/i.test(
            JSON.stringify(item) + ' ' + item._path
          ) &&
          !/contraindication/i.test(JSON.stringify(item))
        );

        const contraindications = findings.filter(item =>
          /contraindication|contraindicated/i.test(
            JSON.stringify(item) + ' ' + item._path
          )
        );

        const other = findings.filter(item =>
          !interactions.includes(item) && !contraindications.includes(item)
        );

        renderGroup('Drug Interactions', interactions, '#dc2626');
        renderGroup('Patient Contraindications', contraindications, '#d97706');
        renderGroup('Other Safety Findings', other, '#64748b');

        if (!findings.length) {
          const text = typeof report === 'string'
            ? report
            : JSON.stringify(report, null, 2);

          add(wrapper, 'p', text || 'No readable findings were returned. Please review the API response.', {
            margin: '0',
            fontSize: '13px',
            lineHeight: '1.5',
            whiteSpace: 'pre-wrap',
            overflowWrap: 'anywhere'
          });
        }

        add(wrapper, 'p',
          'Clinical decision support only. Verify findings before prescribing.',
          {
            margin: '0',
            padding: '9px',
            background: '#f8fafc',
            borderRadius: '8px',
            color: '#64748b',
            fontSize: '11px'
          }
        );

        out.appendChild(wrapper);

        
      }catch(e){out.textContent='AI safety review unavailable: '+e.message;}
      finally{btn.disabled=false;}
    });
  })();
} catch (e) { console.error(e); }

try {
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
      window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js", {scope:"/"})
        .catch(error => console.warn("MediAssist offline support could not be registered:", error)));
    }
    window.addEventListener("appinstalled", () => {
      const b=document.getElementById("installAppBtn"); if(b) b.textContent="App Installed";
    });
} catch (e) { console.error(e); }

try {
(function () {
    function place(buttonText, blockId) {
      const block = document.getElementById(blockId);
      if (!block) return;
      const btn = [...document.querySelectorAll("button")].find(b => b.id !== "appendExamBtn" && b.textContent.replace(/\s+/g, " ").trim().toLowerCase() === buttonText);
      if (!btn) return;
      let box = btn.parentElement;
      while (box.parentElement && !box.querySelector("input:not([type=checkbox])")) box = box.parentElement;
      if (box.id === "rx-pane-clinical" || box === document.body || box.contains(block)) box = btn.parentElement;
      if (box.nextElementSibling !== block && !block.dataset.placed) { block.dataset.placed = "1"; box.after(block); }
    }
    function run() {
      place("add selected to hpi", "hpiBlock");
      place("add selected to o/e", "examBlock");
      // The AI panel (from ai-support.js) goes just below the O/E box.
      const ai = document.getElementById("maiGeminiShell");
      const grid = document.getElementById("examGrid");
      if (ai && grid && grid.nextElementSibling !== ai) grid.after(ai);
    }
    new MutationObserver(run).observe(document.body, { childList: true, subtree: true });
    window.addEventListener("load", run);
    run();
  })();
} catch (e) { console.error(e); }

try {
(function () {
    var di = null, busy = false;
    window.addEventListener("beforeinstallprompt", function (e) { e.preventDefault(); di = e; window.__installPrompt = e; });
    function say(m) { var t = document.getElementById("netToast"); if (!t) { t = document.createElement("div"); t.id = "netToast"; document.body.appendChild(t); } t.textContent = m; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(function () { t.hidden = true; }, 3000); }
    function modalOpen() {
      var a = document.getElementById("adminPanel");
      return !!document.querySelector(".modal.open,.lock-screen.open,#authOverlay") || (a && getComputedStyle(a).display !== "none");
    }
    function which(e) {
      var ids = ["logoutBtn", "adminBtn", "installAppBtn"];
      for (var i = 0; i < ids.length; i++) {
        var b = document.getElementById(ids[i]); if (!b) continue;
        if (b.contains(e.target)) return ids[i];
        var r = b.getBoundingClientRect();
        if (!modalOpen() && r.width && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) return ids[i]; // something invisible is covering the button
      }
      return null;
    }
    window.addEventListener("click", function (e) {
      var id = which(e), A = window.MediAssistAuth || {};
      if (!id) return;
      if (id === "logoutBtn") {
        if (!A.logout) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (busy) return; busy = true; say("Logging out...");
        var hard = function () {
          try { A.client.auth.signOut({ scope: "local" }); } catch (x) {}
          Object.keys(localStorage).filter(function (k) { return /^sb-.+-auth-token$/.test(k); }).forEach(function (k) { localStorage.removeItem(k); });
          location.reload();
        };
        var t = setTimeout(hard, 8000);
        Promise.resolve().then(function () { return A.logout(); }).then(function (r) { if (r === false) { clearTimeout(t); busy = false; } }).catch(function () { clearTimeout(t); hard(); });
      } else if (id === "adminBtn") {
        if (!A.openAdmin) return;
        e.preventDefault(); e.stopImmediatePropagation(); A.openAdmin();
      } else {
        e.preventDefault(); e.stopImmediatePropagation();
        var m = document.getElementById("installModal");
        var p = di || window.__installPrompt;
        if (p) {
          di = null; window.__installPrompt = null;
          try { p.prompt(); } catch (x) { if (m) m.classList.add("open"); }
        } else if (window.matchMedia && matchMedia("(display-mode: standalone)").matches) {
          say("The app is already installed.");
        } else if (m) m.classList.add("open");
      }
    }, true);
  })();
} catch (e) { console.error(e); }

try {
(function () {
    const ONLINE_ONLY = ["changeEmailBtn", "changePassBtn", "deleteAccountBtn", "deleteYes", "forgotBtn"];
    function say(msg) {
      let t = document.getElementById("netToast");
      if (!t) { t = document.createElement("div"); t.id = "netToast"; document.body.appendChild(t); }
      t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(() => { t.hidden = true; }, 3500);
    }
    document.addEventListener("click", e => {
      const b = e.target.closest && e.target.closest("button");
      if (b && !navigator.onLine && (ONLINE_ONLY.includes(b.id) || b.closest("#aiPanel,[data-ai]"))) {
        e.stopImmediatePropagation(); e.preventDefault(); say("This needs internet. Everything else works offline.");
      }
    }, true);
  })();
} catch (e) { console.error(e); }

try {
(function () {
    const $ = id => document.getElementById(id);
    function showEmail(email) {
      $("topbarEmail").textContent = email || "";
      $("currentEmailText").textContent = email || "Not available";
    }
    async function refresh() {
      const c = window.MediAssistAuth && window.MediAssistAuth.client;
      if (!c) return false;
      try { const { data } = await c.auth.getUser(); if (data && data.user) { showEmail(data.user.email); return true; } } catch (e) {}
      return false;
    }
    let hooked = false, tries = 0;
    const timer = setInterval(async () => {
      const ok = await refresh();
      const c = window.MediAssistAuth && window.MediAssistAuth.client;
      if (c && !hooked) { hooked = true; try { c.auth.onAuthStateChange(() => { setTimeout(refresh, 0); }); /* defer + return nothing: calling getUser() inside this callback deadlocks supabase-js */ } catch (e) {} }
      if (ok || ++tries > 60) clearInterval(timer);
    }, 1000);
    refresh();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
    $("dName").addEventListener("input", () => { $("topbarDocName").textContent = $("dName").value.trim() || "Doctor name not set"; });
  })();
} catch (e) { console.error(e); }

try {
(function () {
    const $ = id => document.getElementById(id);
    const box = $("deleteConfirm");
    $("deleteAccountBtn").addEventListener("click", e => {
      e.preventDefault(); e.stopPropagation();
      document.body.appendChild(box);
      box.hidden = false; box.style.display = "block"; box.style.zIndex = "2147483000";
      const pw = $("deletePass"); if (pw) setTimeout(() => pw.focus(), 50);
    });
    $("deleteCancel").addEventListener("click", () => { box.hidden = true; box.style.display = "none"; $("deletePass").value = ""; $("deleteMsg").textContent = ""; });
    $("deleteYes").addEventListener("click", async () => {
      const password = $("deletePass").value, msg = $("deleteMsg");
      if (!password) { msg.textContent = "Enter your password to confirm."; return; }
      $("deleteYes").disabled = true;
      msg.textContent = "Deleting…"; msg.style.color = "";
      try {
        const client = window.MediAssistAuth && window.MediAssistAuth.client;
        const cfg = window.MEDIASSIST_SUPABASE || {};
        if (!client || !cfg.url || !cfg.anonKey) throw new Error("Please sign in first.");
        /* Direct HTTPS calls (no supabase-js) so nothing can hang on its internal lock */
        let tokenKey = Object.keys(localStorage).find(k => /^sb-.*-auth-token$/.test(k));
        let sess = null; try { sess = JSON.parse(localStorage.getItem(tokenKey) || "null"); } catch (x) {}
        sess = sess && (sess.currentSession || sess);
        const token = sess && sess.access_token, email = sess && sess.user && sess.user.email;
        if (!token || !email) throw new Error("Please log out, sign in again, then retry.");
        const call = async (url, opts, ms) => {
          const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms);
          try { return await fetch(url, Object.assign({ signal: ctl.signal }, opts)); }
          catch (e) { throw new Error(e.name === "AbortError" ? "No response from server. Check your internet and try again." : ("Network error: " + e.message)); }
          finally { clearTimeout(t); }
        };
        let secs = 0, step = "1/2: checking password";
        const tick = setInterval(() => { secs++; msg.textContent = "Step " + step + "… " + secs + "s"; }, 1000);
        try {
          const r1 = await call(cfg.url + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: cfg.anonKey, "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) }, 20000);
          if (!r1.ok) throw new Error("Current password is incorrect.");
          step = "2/2: deleting data"; secs = 0;
          const r2 = await call(cfg.url + "/rest/v1/rpc/delete_my_account", { method: "POST", headers: { apikey: cfg.anonKey, Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: "{}" }, 30000);
          if (!r2.ok) { let d = ""; try { const j = await r2.json(); d = j.message || j.hint || JSON.stringify(j); } catch (x) {} throw new Error("Account was not deleted (" + r2.status + "): " + d); }
        } finally { clearInterval(tick); }
        /* The account is already gone on the server. Clear this device without waiting on the login library (it can hang here). */
        try { client.auth.signOut({ scope: "local" }); } catch (x) {}
        Object.keys(localStorage).filter(k => /^mediass(es|is)t/.test(k) || /^sb-.+-auth-token$/.test(k)).forEach(k => localStorage.removeItem(k));
        msg.style.color = "#067647";
        msg.textContent = "Your account has been permanently deleted.";
        setTimeout(() => location.replace(location.pathname), 1500);
      } catch (e) {
        msg.textContent = e.message || "Something went wrong.";
        $("deleteYes").disabled = false;
      }
    });
  })();
} catch (e) { console.error(e); }
