/* MediAssist AI: Supabase login + per-user cloud sync.
   Loaded in <head> so the app stays hidden until the user is signed in. */
(function () {
  "use strict";
  var SYNC_KEYS = ["doctor","patients","appointments","prescriptions","labs","billing","expenses","activity"].map(function (n) { return "mediassest_" + n + "_v2"; });
  var LAST_USER = "mediassistLastUser", APPROVED = "mediassistApprovedUser", DIRTY = "mediassistDirtyKeys";
  var cfg = window.MEDIASSIST_SUPABASE || {};
  var configured = /^https:\/\/.+\.supabase\.co/i.test(cfg.url || "") && (cfg.anonKey || "").length > 20 && !/PASTE_/.test(cfg.anonKey);
  var firstHash = location.hash, firstSearch = location.search;
  var sb = null, session = null, applyingCloud = false, timers = {};
  var ls = window.localStorage;
  var rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;

  /* ---------- tiny helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function el(html) { var d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstChild; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function publicAppUrl(path) {
    var base = location.protocol === "capacitor:" || location.protocol === "ionic:" || !!window.__TAURI_INTERNALS__
      ? "https://mediassist-ai.medicassist-ai.workers.dev" : location.origin;
    return (base.endsWith("/") ? base.slice(0, -1) : base) + path;
  }

  function friendly(err) {
    var m = (err && err.message) || "Something went wrong. Please try again.";
    if (/invalid login/i.test(m)) return "Incorrect email or password.";
    if (/email not confirmed/i.test(m)) return "Please confirm your email first: open the link we sent you, then sign in.";
    if (/already registered/i.test(m)) return "An account with this email already exists. Try signing in.";
    if (/password should be at least/i.test(m)) return "Password must be at least 8 characters.";
    if (/rate limit|too many/i.test(m)) return "Too many attempts. Please wait a minute and try again.";
    if (/failed to fetch|network/i.test(m)) return "Can't reach the server. Check your internet connection.";
    return m;
  }

  /* ---------- styles + overlay ---------- */
  var css = document.createElement("style");
  css.textContent =
    "html.auth-pending body>*:not(#authOverlay):not(#bootSplash):not(script):not(style){display:none!important}" +
    "#authOverlay{position:fixed;inset:0;z-index:99999;background:linear-gradient(160deg,#102b3f,#087e82);display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto;font-family:Inter,ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif}" +
    "#authOverlay .card{background:#fff;color:#172b3a;width:100%;max-width:410px;border-radius:18px;padding:28px 26px;box-shadow:0 24px 60px rgba(0,0,0,.3)}" +
    "#authOverlay h1{font-size:22px;margin:0 0 2px}#authOverlay p.sub{margin:0 0 18px;color:#64748b;font-size:14px}" +
    "#authOverlay .tabs{display:flex;gap:6px;background:#eef3f6;padding:4px;border-radius:12px;margin-bottom:16px}" +
    "#authOverlay .tabs button{flex:1;background:transparent;color:#64748b;border-radius:9px;padding:9px}#authOverlay .tabs button.on{background:#fff;color:#172b3a;box-shadow:0 1px 4px rgba(0,0,0,.1)}" +
    "#authOverlay label{display:block;font-weight:600;font-size:13px;margin:12px 0 4px}" +
    "#authOverlay input{width:100%;padding:11px 12px;border:1px solid #dce5eb;border-radius:10px;font-size:15px}" +
    "#authOverlay .go{width:100%;margin-top:18px;padding:12px;font-size:15px}#authOverlay .go[disabled]{opacity:.6;cursor:wait}" +
    "#authOverlay .link{background:none;color:#087e82;padding:0;font-weight:600;font-size:13px;border-radius:0}" +
    "#authOverlay .msg{margin-top:14px;font-size:13.5px;min-height:18px}#authOverlay .msg.err{color:#a83232}#authOverlay .msg.ok{color:#0b7a4b}" +
    "#authOverlay .foot{margin-top:8px;display:flex;justify-content:space-between}" +
    "#authOverlay .warn{background:#fff7e6;border:1px solid #f0d28a;border-radius:10px;padding:12px;font-size:13.5px;line-height:1.5}" +
    "#authUser{color:#c7d6df;font-size:13px;align-self:center;max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}";

  css.textContent +=
  "#adminBtn{background:#eaf2ff!important;color:#174ea6!important;border:1px solid #c8daf8!important;font-weight:800;border-radius:10px}" +
  "#adminBtn:hover{background:#dceaff!important}" +
  "#adminPanel{position:fixed;inset:0;z-index:100000;background:#f3f7fc;display:none;overflow:auto;padding:24px;color:#172b4d;font-family:Inter,ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif}" +
  "#adminPanel .admin-card{width:100%;max-width:1180px;min-height:calc(100vh - 48px);margin:0 auto;background:#fff;color:#172b4d;border:1px solid #dce6f2;border-radius:18px;padding:28px;box-shadow:0 12px 40px rgba(31,65,114,.10)}" +
  "#adminPanel .admin-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-bottom:1px solid #e5edf6;padding-bottom:18px}" +
  "#adminPanel h2{margin:0;color:#174ea6;font-size:24px;font-weight:800}#adminPanel .admin-sub{color:#64748b;font-size:13px;margin-top:5px}" +
  "#adminPanel .admin-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;margin:20px 0}" +
  "#adminPanel .stat{background:#f7faff;border:1px solid #dce8f7;border-radius:14px;padding:16px}" +
  "#adminPanel .stat span{color:#64748b;font-size:13px;font-weight:600}#adminPanel .stat b{display:block;font-size:26px;color:#2563eb;margin-top:5px}" +
  "#adminPanel .admin-note{background:#eff6ff;border:1px solid #cfe0fb;color:#315477;border-radius:12px;padding:13px 15px;margin:16px 0;font-size:13px;line-height:1.6}" +
  "#adminPanel .admin-error{color:#b42318;background:#fff1f0;border:1px solid #ffd5d2;border-radius:10px;padding:10px;margin-top:12px}#adminPanel .admin-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}" +
  "#adminPanel button{padding:10px 15px;border-radius:10px;font-weight:700;cursor:pointer;transition:background .18s,border-color .18s,transform .18s}" +
  "#adminPanel .admin-close{background:#fff;color:#475569;border:1px solid #d5dfeb}#adminPanel .admin-close:hover{background:#f1f5f9}" +
  "#adminPanel .admin-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;background:#f1f5fb;border:1px solid #e0e8f2;border-radius:13px;padding:5px;margin:20px 0}" +
  "#adminPanel .admin-tabs button{background:transparent;color:#64748b;border:0;font-weight:700}#adminPanel .admin-tabs button.active{background:#fff;color:#1d4ed8;box-shadow:0 2px 8px rgba(30,64,175,.12)}" +
  "#adminPanel .admin-count{color:#64748b;margin:14px 0;font-size:14px;font-weight:600}" +
  "#adminPanel .doctor-list{display:grid;gap:14px}" +
  "#adminPanel .doctor-card{background:#fff;border:1px solid #dce6f2;border-radius:15px;padding:19px 20px;box-shadow:0 3px 12px rgba(31,65,114,.045)}" +
  "#adminPanel .doctor-title{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px;font-size:18px;font-weight:800;color:#172b4d}" +
  "#adminPanel .status-pill{display:inline-flex;border:1px solid #a7e5c5;background:#ecfdf3;color:#087443;border-radius:999px;padding:4px 11px;font-size:12px;font-weight:700}" +
  "#adminPanel .status-pill.pending{border-color:#f4d28a;background:#fffaeb;color:#9a6700}#adminPanel .status-pill.rejected{border-color:#f3b4b4;background:#fff1f1;color:#b42318}" +
  "#adminPanel .doctor-details{display:grid;grid-template-columns:145px minmax(0,1fr);gap:9px 12px;font-size:14px;overflow-wrap:anywhere}" +
  "#adminPanel .doctor-details .k{color:#64748b}#adminPanel .doctor-details .v{color:#243b5a;font-weight:500}" +
  "#adminPanel .doctor-actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:18px}" +
  "#adminPanel .approve{background:#e8f7ef;color:#087443;border:1px solid #a7e5c5}#adminPanel .approve:hover{background:#d4f2e2}" +
  "#adminPanel .reject{background:#fff1f1;color:#b42318;border:1px solid #f3b4b4}#adminPanel .reject:hover{background:#ffe1e1}" +
  "#adminPanel .secondary{background:#eff6ff;color:#1d4ed8;border:1px solid #c8daf8}#adminPanel .secondary:hover{background:#dceaff}" +
  "#adminPanel .empty{padding:24px;text-align:center;color:#64748b;background:#f8fbff;border:1px dashed #cbd8e8;border-radius:13px}" +
  "#adminPanel #adminStatus{color:#64748b;font-size:13px;margin-top:10px}" +
  "@media(max-width:700px){#adminPanel{padding:10px}#adminPanel .admin-card{padding:16px;min-height:calc(100vh - 20px);border-radius:14px}#adminPanel .admin-stats{gap:8px}#adminPanel .stat{padding:11px}#adminPanel .stat span{font-size:11px}#adminPanel .stat b{font-size:21px}#adminPanel .doctor-card{padding:15px}#adminPanel .doctor-details{grid-template-columns:105px minmax(0,1fr);font-size:13px}}";

  /* Attach authentication and administrator styles before showing the lock screen. */
  document.head.appendChild(css);

  /* Keep the sign-in card readable and correctly sized on phones and tablets. */
  var responsiveAuthCss = document.createElement("style");
  responsiveAuthCss.textContent =
    "#authOverlay{box-sizing:border-box;min-height:100vh;min-height:100dvh}" +
    "#authOverlay *{box-sizing:border-box}" +
    "#authOverlay .card{max-height:calc(100vh - 40px);overflow-y:auto}" +
    "#authOverlay .tabs{width:100%;align-items:stretch}" +
    "#authOverlay .tabs button{min-width:0;white-space:normal;line-height:1.25}" +
    "#authOverlay form{display:block;width:100%}" +
    "#authOverlay input{display:block;width:100%;min-width:0;max-width:100%;min-height:46px;margin:0}" +
    "#authOverlay .go{display:flex;width:100%;min-height:46px;white-space:normal}" +
    "#authOverlay .foot{gap:12px;flex-wrap:wrap}" +
    "@media(max-width:600px){#authOverlay{padding:14px;align-items:center}#authOverlay .card{max-width:440px;padding:22px 18px;border-radius:16px;max-height:calc(100dvh - 28px)}#authOverlay h1{font-size:22px}#authOverlay .tabs button{padding:11px 8px;font-size:14px}#authOverlay label{font-size:14px}#authOverlay input{font-size:16px;min-height:48px}#authOverlay .go{font-size:16px;min-height:48px}}" +
    "@media(max-width:360px){#authOverlay{padding:10px}#authOverlay .card{padding:18px 14px}}";
  document.head.appendChild(responsiveAuthCss);

  document.documentElement.classList.add("auth-pending");

  var overlay = null, mode = "signin"; // signin | signup | reset | newpass
  function ensureOverlay() {
    if (overlay) return overlay;
    var sp = document.getElementById("bootSplash"); if (sp) sp.remove();
    overlay = el('<div id="authOverlay"><div class="card"></div></div>');
    document.body.appendChild(overlay);
    return overlay;
  }
  function removeOverlay() { try { sessionStorage.removeItem("mediassistAutoRepair"); } catch (_) {} var sp = document.getElementById("bootSplash"); if (sp) sp.remove(); if (overlay) { overlay.remove(); overlay = null; } document.documentElement.classList.remove("auth-pending"); }

  function header(sub) {
    return '<h1 style="display:flex;align-items:center;gap:9px"><svg viewBox="0 0 64 64" width="26" height="26" aria-hidden="true" fill="none" stroke="#087e82" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"><path d="M16 8v16a12 12 0 0 0 24 0V8"/><path d="M12 8h8M36 8h8"/><path d="M28 36v6a12 12 0 0 0 24 0v-4"/><circle cx="52" cy="32" r="6"/></svg>MediAssist AI</h1><p class="sub">' + sub + '</p>';
  }
  function renderSetupNeeded() {
    ensureOverlay().firstChild.innerHTML = header("Almost there") +
      '<div class="warn"><b>Supabase is not connected yet.</b><br>Open <code>supabase-config.js</code> and paste your project URL and anon key, then redeploy. See SETUP.md.</div>';
  }
  function render(msg, kind) {
    var c = ensureOverlay().firstChild;
    var tabs = (mode === "signin" || mode === "signup")
      ? '<div class="tabs"><button type="button" data-m="signin" class="' + (mode === "signin" ? "on" : "") + '">Sign in</button><button type="button" data-m="signup" class="' + (mode === "signup" ? "on" : "") + '">Create account</button></div>' : "";
    var sub = { signin: "Sign in to continue", signup: "Create your doctor account", reset: "Reset your password", newpass: "Choose a new password" }[mode];
    var fields = "";
    if (mode !== "newpass") fields += '<label for="aEmail">Email</label><input id="aEmail" type="email" autocomplete="email" required>';
    if (mode === "signup") {
      fields += '<label for="aDoctorName">Doctor full name</label><input id="aDoctorName" autocomplete="name" required>';
      fields += '<label for="aPmdc">PMDC registration number</label><input id="aPmdc" autocomplete="off" required>';
      fields += '<label for="aPhone">Phone number</label><input id="aPhone" type="tel" autocomplete="tel" required>';
    }
    if (mode !== "reset") fields += '<label for="aPass">' + (mode === "newpass" ? "New password" : "Password") + '</label><input id="aPass" type="password" minlength="8" autocomplete="' + (mode === "signin" ? "current-password" : "new-password") + '" required>';
    var btn = { signin: "Sign in", signup: "Create account", reset: "Send reset link", newpass: "Save new password" }[mode];
    var foot = mode === "signin" ? '<div class="foot"><button type="button" class="link" data-m="reset">Forgot password?</button></div>'
      : mode === "reset" ? '<div class="foot"><button type="button" class="link" data-m="signin">Back to sign in</button></div>' : "";
    c.innerHTML = header(sub) + tabs + '<form id="aForm" novalidate>' + fields + '<button class="go" type="submit">' + btn + '</button></form>' + foot +
      '<div class="msg ' + (kind || "") + '" role="status">' + (msg ? esc(msg) : "") + '</div>';
    var em = $("#aEmail", c); if (em && window.__authEmail) em.value = window.__authEmail;
    (em || $("#aPass", c)).focus();
    Array.prototype.forEach.call(c.querySelectorAll("[data-m]"), function (b) {
      b.onclick = function () { var e = $("#aEmail", c); if (e) window.__authEmail = e.value; mode = b.getAttribute("data-m"); render(); };
    });
    $("#aForm", c).onsubmit = submit;
  }

  function submit(ev) {
    ev.preventDefault();
    var c = overlay.firstChild, email = ($("#aEmail", c) || {}).value, pass = ($("#aPass", c) || {}).value, go = $(".go", c);
    email = (email || "").trim(); window.__authEmail = email;
    if (mode !== "newpass" && !/^\S+@\S+\.\S+$/.test(email)) return render("Enter a valid email address.", "err");
    if (mode !== "reset" && (!pass || pass.length < 8)) return render("Password must be at least 8 characters.", "err");
    var doctorMeta = null;
    if (mode === "signup") {
      doctorMeta = {
        doctor_name: ($("#aDoctorName", c) || {}).value.trim(),
        pmdc_number: ($("#aPmdc", c) || {}).value.trim(),
        phone: ($("#aPhone", c) || {}).value.trim()
      };
      if (!doctorMeta.doctor_name || !doctorMeta.pmdc_number || !doctorMeta.phone) {
        return render("Please complete all doctor registration details.", "err");
      }
    }
    go.disabled = true;
    var p;
    if (mode === "signin") p = sb.auth.signInWithPassword({ email: email, password: pass });
    else if (mode === "signup") p = sb.auth.signUp({ email: email, password: pass, options: { emailRedirectTo: publicAppUrl("/app.html"), data: doctorMeta } });
    else if (mode === "reset") p = sb.auth.resetPasswordForEmail(email, { redirectTo: publicAppUrl("/app.html?reset=1") });
    else p = sb.auth.updateUser({ password: pass });
    p.then(function (r) {
      if (r.error) throw r.error;
      if (mode === "signup" && !r.data.session) { mode = "signin"; return render("Account created. Check your email and click the confirmation link, then sign in.", "ok"); }
      if (mode === "reset") { mode = "signin"; return render("If that email has an account, a reset link is on its way.", "ok"); }
      if (mode === "newpass") { return sb.auth.signOut().then(function () { sessionStorage.setItem("mediassistPassChanged", "1"); location.replace(location.pathname); }); }
      // sign-in / sign-up with session: onAuthStateChange will start the app
    }).catch(function (e) { render(friendly(e), "err"); });
  }
     /* ---------- cloud sync of the app's localStorage records ---------- */
  function push(key) {
    if (!session) return;
    var v = ls.getItem(key);
    var q = v === null
      ? sb.from("user_data").delete().eq("key", key)
      : sb.from("user_data").upsert({ user_id: session.user.id, key: key, value: v, updated_at: new Date().toISOString() });
    return q.then(function (r) { if (r.error) console.warn("MediAssist sync failed:", r.error.message); else setDirty(key, false); }, function () {});
  }
  function dirtyList() { try { return JSON.parse(ls.getItem(DIRTY) || "[]"); } catch (_) { return []; } }
  function setDirty(k, on) { try { var d = dirtyList().filter(function (x) { return x !== k; }); if (on) d.push(k); rawSet.call(ls, DIRTY, JSON.stringify(d)); } catch (_) {} }
  function schedulePush(key) {
    setDirty(key, true); // stays marked until the cloud confirms, so offline edits are never overwritten
    clearTimeout(timers[key]);
    timers[key] = setTimeout(function () { delete timers[key]; push(key); }, 600);
  }
  function flush() {
    var ps = Object.keys(timers).map(function (k) { clearTimeout(timers[k]); delete timers[k]; return push(k); });
    return Promise.all(ps);
  }
  Storage.prototype.setItem = function (k, v) {
    rawSet.apply(this, arguments);
    if (this === ls && !applyingCloud && SYNC_KEYS.indexOf(k) > -1) schedulePush(k);
  };
  Storage.prototype.removeItem = function (k) {
    rawRemove.apply(this, arguments);
    if (this === ls && !applyingCloud && SYNC_KEYS.indexOf(k) > -1) schedulePush(k);
  };

  function pull(user) {
    // A different doctor on a shared device must never see the previous doctor's records.
    var last = null; try { last = ls.getItem(LAST_USER); } catch (_) {}
    if (last && last !== user.id) { SYNC_KEYS.forEach(function (k) { rawRemove.call(ls, k); }); rawSet.call(ls, LAST_USER, user.id); location.reload(); return new Promise(function () {}); }
    rawSet.call(ls, LAST_USER, user.id);
    return sb.from("user_data").select("key,value").then(function (r) {
      if (r.error) { console.warn("MediAssist load failed:", r.error.message); return false; }
      var changed = false, cloud = {};
      (r.data || []).forEach(function (row) { cloud[row.key] = row.value; });
      applyingCloud = true;
      try {
        SYNC_KEYS.forEach(function (k) {
          if (dirtyList().indexOf(k) > -1 && ls.getItem(k) !== null) { schedulePush(k); } // unsynced offline edits win
          else if (k in cloud) { if (ls.getItem(k) !== cloud[k]) { rawSet.call(ls, k, cloud[k]); changed = true; } }
          else if (ls.getItem(k) !== null) { schedulePush(k); } // first login: upload what this browser already holds
        });
      } finally { applyingCloud = false; }
      return changed;
    });
  }


  /* ---------- secure administrator dashboard ---------- */
  var adminPanel = null, isAdmin = false;
  function ensureAdminPanel() {
    if (adminPanel) return adminPanel;
    adminPanel = el('<div id="adminPanel" role="dialog" aria-modal="true" aria-label="Administrator dashboard"><div class="admin-card"></div></div>');
    document.body.appendChild(adminPanel);
    adminPanel.addEventListener("click", function (ev) { if (ev.target === adminPanel) closeAdmin(); });
    return adminPanel;
  }
  function closeAdmin() { if (adminPanel) adminPanel.style.display = "none"; }
  function adminButton() {
    var bar = $(".top-actions");
    if (!bar || $("#adminBtn") || !isAdmin) return;
    var b = document.createElement("button");
    b.id = "adminBtn"; b.type = "button"; b.textContent = "Admin Dashboard";
    b.onclick = openAdmin;
    bar.appendChild(b);
  }
  function adminEscape(v) { return esc(v == null ? "" : v); }
  var adminRows = [], adminTab = "pending";
  function openAdmin() {
    if (!isAdmin || !session) return;
    var p = ensureAdminPanel(), c = p.firstChild;
    p.style.display = "block";
    c.innerHTML =
      '<div class="admin-head"><div><h2>Doctor registrations</h2><div class="admin-sub">MediAssist AI administrator dashboard</div></div>' +
      '<div class="admin-actions"><button type="button" class="secondary" id="adminRefresh">Refresh</button><button type="button" class="admin-close" id="adminClose">Close</button></div></div>' +
      '<div class="admin-stats"><div class="stat"><span>Total doctors</span><b id="adminTotal">—</b></div><div class="stat"><span>Pending review</span><b id="adminPending">—</b></div><div class="stat"><span>Approved</span><b id="adminApproved">—</b></div></div>' +
      '<div class="admin-note">Check each PMDC registration number against the official PMDC register before approving. This dashboard displays registration details only; it does not display patient records.</div>' +
      '<div class="admin-tabs"><button type="button" data-admin-tab="pending" class="active">Pending</button><button type="button" data-admin-tab="approved">Approved</button><button type="button" data-admin-tab="rejected">Rejected</button></div>' +
      '<div class="admin-count" id="adminCount">Loading registrations…</div><div class="doctor-list" id="adminDoctors"></div><div id="adminStatus" role="status"></div>';
    $("#adminClose", c).onclick = closeAdmin;
    $("#adminRefresh", c).onclick = loadAdminUsers;
    Array.prototype.forEach.call(c.querySelectorAll("[data-admin-tab]"), function (b) {
      b.onclick = function () {
        adminTab = b.getAttribute("data-admin-tab");
        Array.prototype.forEach.call(c.querySelectorAll("[data-admin-tab]"), function (x) { x.classList.toggle("active", x === b); });
        renderDoctorCards();
      };
    });
    adminTab = "pending";
    loadAdminUsers();
  }
  function adminEscape(v) { return esc(v == null || v === "" ? "—" : v); }
  function renderDoctorCards() {
    var c = adminPanel && adminPanel.firstChild;
    if (!c) return;
    var rows = adminRows.filter(function (u) { return (u.approval_status || "pending") === adminTab; });
    $("#adminCount", c).textContent = rows.length + " " + adminTab + " doctor" + (rows.length === 1 ? "" : "s");
    var target = $("#adminDoctors", c);
    if (!rows.length) {
      target.innerHTML = '<div class="empty">No ' + adminEscape(adminTab) + ' doctor registrations.</div>';
      return;
    }
    target.innerHTML = rows.map(function (u) {
      var status = u.approval_status || "pending";
      var name = u.doctor_name || u.full_name || "Doctor";
      var registered = u.created_at ? new Date(u.created_at).toLocaleDateString() : "—";
      var actions = "";
      if (status !== "approved") actions += '<button type="button" class="approve" data-approval-user="' + adminEscape(u.id) + '" data-approval="approved">Approve</button>';
      if (status !== "rejected") actions += '<button type="button" class="reject" data-approval-user="' + adminEscape(u.id) + '" data-approval="rejected">Reject</button>';
      if (u.is_admin) actions += '<span class="status-pill">Administrator</span>';
      return '<article class="doctor-card"><div class="doctor-title">' + adminEscape(name) + '<span class="status-pill ' + adminEscape(status) + '">' + adminEscape(status) + '</span></div>' +
        '<div class="doctor-details"><span class="k">PMDC No.</span><span class="v">' + adminEscape(u.pmdc_number) + '</span>' +
        '<span class="k">Email</span><span class="v">' + adminEscape(u.email) + '</span>' +
        '<span class="k">Phone</span><span class="v">' + adminEscape(u.phone) + '</span>' +
        '<span class="k">Registered</span><span class="v">' + adminEscape(registered) + '</span></div>' +
        '<div class="doctor-actions">' + actions + '</div></article>';
    }).join("");
    Array.prototype.forEach.call(target.querySelectorAll("[data-approval-user]"), function (b) {
      b.onclick = function () {
        var status = b.getAttribute("data-approval");
        var row = adminRows.find(function (u) { return u.id === b.getAttribute("data-approval-user"); });
        var label = row ? (row.doctor_name || row.email) : "this account";
        if (!window.confirm((status === "approved" ? "Approve " : "Reject ") + label + "?")) return;
        b.disabled = true;
        sb.rpc("admin_set_doctor_approval", { target_user_id: b.getAttribute("data-approval-user"), new_status: status }).then(function (res) {
          if (res.error) throw res.error;
          loadAdminUsers();
        }).catch(function (e) {
          $("#adminStatus", c).textContent = "Unable to update approval: " + friendly(e);
          $("#adminStatus", c).className = "admin-error";
          b.disabled = false;
        });
      };
    });
  }
     function loadAdminUsers() {
    if (!isAdmin || !session) return;
    var c = adminPanel && adminPanel.firstChild;
    if (!c) return;
    $("#adminStatus", c).textContent = "Loading registrations…";
    sb.rpc("admin_list_users").then(function (r) {
      if (r.error) throw r.error;
      adminRows = Array.isArray(r.data) ? r.data : [];
      $("#adminTotal", c).textContent = adminRows.length;
      $("#adminPending", c).textContent = adminRows.filter(function (u) { return u.approval_status === "pending"; }).length;
      $("#adminApproved", c).textContent = adminRows.filter(function (u) { return u.approval_status === "approved"; }).length;
      renderDoctorCards();
      $("#adminStatus", c).textContent = "Registration list updated.";
      $("#adminStatus", c).className = "";
    }).catch(function (e) {
      $("#adminStatus", c).textContent = "Admin request failed: " + friendly(e) + ". Run the updated supabase/schema.sql.";
      $("#adminStatus", c).className = "admin-error";
    });
  }
  function checkAdmin() {
    if (!session) { isAdmin = false; return Promise.resolve(false); }
    return sb.rpc("is_current_user_admin").then(function (r) {
      if (r.error) { isAdmin = false; console.warn("MediAssist admin check:", r.error.message); return false; }
      isAdmin = r.data === true;
      if (isAdmin) adminButton();
      else { var b = $("#adminBtn"); if (b) b.remove(); closeAdmin(); }
      return isAdmin;
    }).catch(function () { isAdmin = false; return false; });
  }

  function renderApprovalPending() {
    var c = ensureOverlay().firstChild;
    c.innerHTML = header("Account awaiting approval") +
      '<div class="warn">Your doctor account has been registered successfully. An administrator must approve your account before you can use MediAssist AI. Please check back after approval.</div>' +
      '<button type="button" class="go" id="approvalLogout">Log out</button>';
    $("#approvalLogout", c).onclick = logout;
    document.documentElement.classList.add("auth-pending");
  }

  /* ---------- session lifecycle ---------- */
  var started = false;
  function addHeaderControls() {
    var old = $("#logoutBtn");
    if (!old) return;
    var out = old.cloneNode(true); // drops the old lock-screen action
    old.replaceWith(out);
    out.onclick = logout;
  }
  function approvedCheck(user) {
    var cached = false; try { cached = ls.getItem(APPROVED) === user.id; } catch (_) {}
    if (!navigator.onLine && cached) return Promise.resolve(true);
    return sb.rpc("is_current_user_approved").then(function (a) {
      if (a.error) throw a.error;
      try { if (a.data === true) rawSet.call(ls, APPROVED, user.id); else rawRemove.call(ls, APPROVED); } catch (_) {}
      return a.data === true;
    }).catch(function (e) {
      if (cached && /fetch|network|load failed/i.test((e && e.message) || "")) return true;
      throw e;
    });
  }
  function start(s, force) {
    if (!s || !s.user) return;
    if (mode === "newpass" && !force) return; // finish the password reset first
    session = s;
    if (started && !force) return;
    /* FAST PATH: this doctor was already approved on this device, so open the app right away and
       re-check approval and cloud data in the background instead of making them wait for the network. */
    var knownOk = false; try { knownOk = ls.getItem(APPROVED) === s.user.id; } catch (_) {}
    if (knownOk && !force) {
      started = true;
      removeOverlay();
      addHeaderControls(s.user);
      approvedCheck(s.user).then(function (ok) {
        if (!ok) { started = false; renderApprovalPending(); }
      }).catch(function (e) {
        started = false;
        ensureOverlay().firstChild.innerHTML = header("Account approval required") +
          '<div class="warn">We could not verify your account approval. Please contact the administrator or try again later.</div>' +
          '<button type="button" class="go" id="approvalLogout">Log out</button>';
        $("#approvalLogout", overlay).onclick = logout;
      });
      if (navigator.onLine) {
        Promise.resolve().then(function () { return pull(s.user); }).catch(function () { return false; }).then(function (changed) {
          checkAdmin();
          if (!changed) { sessionStorage.removeItem("mediassistReloaded"); return; }
          if (performance.now() < 6000 && !sessionStorage.getItem("mediassistReloaded")) { sessionStorage.setItem("mediassistReloaded", "1"); location.reload(); return; }
          var b = document.createElement("div");
          b.style.cssText = "position:fixed;left:10px;right:10px;bottom:10px;z-index:100001;background:#102b3f;color:#fff;font:14px/1.4 sans-serif;padding:10px 14px;border-radius:10px;display:flex;gap:10px;align-items:center;justify-content:space-between";
          b.innerHTML = "<span>Your records were updated from the cloud.</span>";
          var r = document.createElement("button"); r.textContent = "Refresh";
          r.style.cssText = "border:0;border-radius:8px;padding:8px 14px;font:700 14px sans-serif;background:#55e0dc;color:#05213a";
          r.onclick = function () { location.reload(); };
          b.appendChild(r); document.body.appendChild(b);
        });
      }
      return;
    }
    approvedCheck(s.user).then(function (ok) {
      if (mode === "newpass" && !force) return;
      if (!ok) { started = false; renderApprovalPending(); return; }
      started = true;
      var p = navigator.onLine ? pull(s.user) : Promise.resolve(false);
      p.catch(function () { return false; }).then(function (changed) {
        removeOverlay();
        addHeaderControls(s.user);
        if (navigator.onLine) checkAdmin();
        // The app reads saved records when it first loads, so reload once if cloud data replaced local data.
        if (changed && !sessionStorage.getItem("mediassistReloaded")) { sessionStorage.setItem("mediassistReloaded", "1"); location.reload(); }
        else sessionStorage.removeItem("mediassistReloaded");
      });
    }).catch(function (e) {
      started = false;
      ensureOverlay().firstChild.innerHTML = header("Account approval required") +
        '<div class="warn">We could not verify your account approval. Please contact the administrator or try again later.</div>' +
        '<button type="button" class="go" id="approvalLogout">Log out</button>';
      $("#approvalLogout", overlay).onclick = logout;
      console.warn("MediAssist approval check failed:", e && e.message);
    });
  }
  /* Offline: reopen the app from the saved login (only for an account already approved on this device). */
  function storedUser() {
    try {
      for (var i = 0; i < ls.length; i++) {
        var k = ls.key(i);
        if (/^sb-.+-auth-token$/.test(k)) {
          var u = (JSON.parse(ls.getItem(k)) || {}).user;
          if (u && u.id && ls.getItem(APPROVED) === u.id) return u;
        }
      }
    } catch (_) {}
    return null;
  }
  function startOffline(user) {
    session = { user: user, access_token: "" };
    started = true;
    removeOverlay();
    addHeaderControls(user);
  }
  var loggingOut = false;
  function wipeLocal() { SYNC_KEYS.concat([LAST_USER, APPROVED, DIRTY]).forEach(function (k) { rawRemove.call(ls, k); }); }
  function signOutAnyway() {
    return sb.auth.signOut().then(function (r) { if (r && r.error) return sb.auth.signOut({ scope: "local" }); }, function () { return sb.auth.signOut({ scope: "local" }); });
  }
  function logout() {
    if (loggingOut) return Promise.resolve(false);
    loggingOut = true;
    // Not fully signed in (pending approval): leave device data untouched.
    if (!started || !session) { return signOutAnyway().catch(function () {}).then(function () { location.reload(); return true; }); }
    return flush().then(function () {
      var rows = SYNC_KEYS.filter(function (k) { return ls.getItem(k) !== null; })
        .map(function (k) { return { user_id: session.user.id, key: k, value: ls.getItem(k), updated_at: new Date().toISOString() }; });
      if (!rows.length) return true;
      if (!navigator.onLine) return false;
      return sb.from("user_data").upsert(rows).then(function (r) { return !r.error; }, function () { return false; });
    }).catch(function () { return false; }).then(function (synced) {
      if (!synced && !window.confirm("Your latest changes could not be saved online (you may be offline). Log out anyway? Your data stays on this device and syncs the next time you sign in online.")) { loggingOut = false; return false; }
      return signOutAnyway().catch(function () {}).then(function () {
        if (synced) wipeLocal();
        location.reload();
        return true;
      });
    });
  }

  function init() {
    if (!configured || !window.supabase) return renderSetupNeeded();
    var initialHash = firstHash;
    sb = window.supabase.createClient(cfg.url, cfg.anonKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
    window.MediAssistAuth = {
      getToken: function () { return sb.auth.getSession().then(function (r) { return r.data.session ? r.data.session.access_token : null; }); },
      headers: function (extra) {
        return sb.auth.getSession().then(function (r) {
          var h = Object.assign({}, extra || {});
          if (r.data.session) h.Authorization = "Bearer " + r.data.session.access_token;
          return h;
        });
      },
      client: sb, logout: logout
    };
    var recovering = /type=recovery/.test(firstHash) || /[?&]reset=1/.test(firstSearch);
    sb.auth.onAuthStateChange(function (event, s) {
      session = s || session;
      if (event === "PASSWORD_RECOVERY") { recovering = true; mode = "newpass"; } // reset link always wins over the approval check
      // Never call Supabase from inside this callback directly (it deadlocks); defer to the next tick.
      setTimeout(function () {
        if (event === "PASSWORD_RECOVERY") { mode = "newpass"; render(); }
        else if (event === "SIGNED_IN" && s && mode !== "newpass" && !recovering) start(s);
        else if (event === "SIGNED_OUT") { started = false; session = null; }
      }, 0);
    });
    window.addEventListener("online", function () { if (session && started) dirtyList().forEach(schedulePush); });
    /* A doctor already signed in and approved on this device opens at once; the server confirms quietly in the background. */
    var hint = (!recovering && !/error_code=|error=/.test(initialHash)) ? storedUser() : null;
    if (hint) { session = { user: hint, access_token: "" }; start(session); }
    sb.auth.getSession().then(function (r) {
      if (hint) {
        if (r.data && r.data.session) { session = r.data.session; return; }
        if (storedUser()) return; /* server unreachable or slow: keep working */
        started = false; session = null; document.documentElement.classList.add("auth-pending"); mode = "signin"; render(); return;
      }
      if (!(r.data && r.data.session) && !recovering) { var off = storedUser(); if (off && !navigator.onLine) return startOffline(off); }
      if (mode === "newpass" && r.data && r.data.session) { render(); return; }
      if (r.data && r.data.session && !recovering) start(r.data.session);
      else if (recovering && r.data && r.data.session) { mode = "newpass"; render(); }
      else if (/error_code=|error=/.test(initialHash)) { mode = "reset"; render("That email link is invalid or has expired. Request a new one.", "err"); }
      else if (recovering) { recovering = false; history.replaceState(null, "", location.pathname); mode = "reset"; render("The reset link did not sign you in. Request a new one.", "err"); }
      else {
        mode = "signin";
        if (sessionStorage.getItem("mediassistPassChanged")) { sessionStorage.removeItem("mediassistPassChanged"); render("Password changed. Sign in with your new password.", "ok"); }
        else render();
      }
    }).catch(function () { if (hint) return; mode = "signin"; render(); });
  }

  if (window.__dcl || document.readyState === "complete") init(); else document.addEventListener("DOMContentLoaded", init);
})();
