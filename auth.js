/* MediAssist AI: Supabase login + per-user cloud sync.
   Loaded in <head> so the app stays hidden until the user is signed in. */
(function () {
  "use strict";
  var SYNC_KEYS = ["doctor","patients","appointments","prescriptions","labs","billing","expenses","activity"].map(function (n) { return "mediassest_" + n + "_v2"; });
  var LAST_USER = "mediassistLastUser";
  var cfg = window.MEDIASSIST_SUPABASE || {};
  var configured = /^https:\/\/.+\.supabase\.co/i.test(cfg.url || "") && (cfg.anonKey || "").length > 20 && !/PASTE_/.test(cfg.anonKey);
  var sb = null, session = null, applyingCloud = false, timers = {};
  var ls = window.localStorage;
  var rawSet = Storage.prototype.setItem, rawRemove = Storage.prototype.removeItem;

  /* ---------- tiny helpers ---------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function el(html) { var d = document.createElement("div"); d.innerHTML = html.trim(); return d.firstChild; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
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
    "html.auth-pending body>*:not(#authOverlay):not(script):not(style){display:none!important}" +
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
    "#adminBtn{background:#152326!important;color:#e9ffff!important;border:1px solid #315052!important;font-weight:800}" +
    "#adminPanel{position:fixed;inset:0;z-index:100000;background:#0b1114;display:none;overflow:auto;padding:0;color:#e9f0f2;font-family:Inter,ui-sans-serif,system-ui,-apple-system,'Segoe UI',sans-serif}" +
    "#adminPanel .admin-card{width:100%;max-width:1180px;min-height:100vh;margin:0 auto;background:#111b1f;color:#e9f0f2;border:1px solid #29383d;border-radius:0;padding:22px;box-shadow:none}" +
    "#adminPanel .admin-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;border-bottom:1px solid #29383d;padding-bottom:16px}" +
    "#adminPanel h2{margin:0;color:#31d6c3;font-size:23px}#adminPanel .admin-sub{color:#9aabb2;font-size:13px;margin-top:4px}" +
    "#adminPanel .admin-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:16px 0}" +
    "#adminPanel .stat{background:#152327;border:1px solid #2a4148;border-radius:13px;padding:13px}" +
    "#adminPanel .stat span{color:#a9bac0;font-size:13px}#adminPanel .stat b{display:block;font-size:23px;color:#39d8c4;margin-top:3px}" +
    "#adminPanel .admin-note{background:#102331;border:1px solid #25485a;color:#b9d8e8;border-radius:12px;padding:12px;margin:14px 0;font-size:13px;line-height:1.5}" +
    "#adminPanel .admin-error{color:#ff9b9b}#adminPanel .admin-actions{display:flex;gap:8px;align-items:center;flex-wrap:wrap}" +
    "#adminPanel button{padding:9px 13px;border-radius:10px}#adminPanel .admin-close{background:#26363b;color:#eaf2f3}" +
    "#adminPanel .admin-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:5px;background:#0b1215;border:1px solid #2b3b40;border-radius:14px;padding:5px;margin:16px 0}" +
    "#adminPanel .admin-tabs button{background:transparent;color:#aab9bf;font-weight:700}#adminPanel .admin-tabs button.active{background:#1a292e;color:#f2ffff;box-shadow:0 2px 8px #0005}" +
    "#adminPanel .admin-count{color:#a8b8be;margin:12px 0;font-size:14px}" +
    "#adminPanel .doctor-list{display:grid;gap:13px}" +
    "#adminPanel .doctor-card{background:#142126;border:1px solid #2b3d43;border-radius:16px;padding:17px 18px}" +
    "#adminPanel .doctor-title{display:flex;align-items:center;gap:9px;flex-wrap:wrap;margin-bottom:10px;font-size:18px;font-weight:800}" +
    "#adminPanel .status-pill{display:inline-flex;border:1px solid #43c99b;color:#70e0b2;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:700}" +
    "#adminPanel .status-pill.pending{border-color:#d7ad56;color:#f1c875}#adminPanel .status-pill.rejected{border-color:#df8585;color:#ffaaaa}" +
    "#adminPanel .doctor-details{display:grid;grid-template-columns:145px minmax(0,1fr);gap:7px 10px;font-size:14px;overflow-wrap:anywhere}" +
    "#adminPanel .doctor-details .k{color:#9aabb2}#adminPanel .doctor-details .v{color:#e7eef0}" +
    "#adminPanel .doctor-actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:16px}" +
    "#adminPanel .approve{background:#123b34;color:#7de2b8;border:1px solid #2b8068}#adminPanel .reject{background:#3a2022;color:#ffaaaa;border:1px solid #8e5053}" +
    "#adminPanel .secondary{background:#26363b;color:#dce7ea}#adminPanel .empty{padding:22px;text-align:center;color:#a8b8be;border:1px dashed #3a4b50;border-radius:13px}" +
    "@media(max-width:600px){#adminPanel .admin-card{padding:13px}#adminPanel .admin-stats{gap:7px}#adminPanel .stat{padding:10px}#adminPanel .doctor-card{padding:14px}#adminPanel .doctor-details{grid-template-columns:105px minmax(0,1fr);font-size:13px}}";

  document.head.appendChild(css);
  document.documentElement.classList.add("auth-pending");

  var overlay = null, mode = "signin"; // signin | signup | reset | newpass
  function ensureOverlay() {
    if (overlay) return overlay;
    overlay = el('<div id="authOverlay"><div class="card"></div></div>');
    document.body.appendChild(overlay);
    return overlay;
  }
  function removeOverlay() { if (overlay) { overlay.remove(); overlay = null; } document.documentElement.classList.remove("auth-pending"); }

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
      fields += '<label for="aCnic">CNIC</label><input id="aCnic" inputmode="numeric" autocomplete="off" placeholder="XXXXX-XXXXXXX-X" required>';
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
        cnic: ($("#aCnic", c) || {}).value.trim(),
        phone: ($("#aPhone", c) || {}).value.trim()
      };
      if (!doctorMeta.doctor_name || !doctorMeta.pmdc_number || !doctorMeta.cnic || !doctorMeta.phone) {
        return render("Please complete all doctor registration details.", "err");
      }
    }
    go.disabled = true;
    var p;
    if (mode === "signin") p = sb.auth.signInWithPassword({ email: email, password: pass });
    else if (mode === "signup") p = sb.auth.signUp({ email: email, password: pass, options: { emailRedirectTo: location.origin + "/app.html", data: doctorMeta } });
    else if (mode === "reset") p = sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + "/app.html" });
    else p = sb.auth.updateUser({ password: pass });
    p.then(function (r) {
      if (r.error) throw r.error;
      if (mode === "signup" && !r.data.session) { mode = "signin"; return render("Account created. Check your email and click the confirmation link, then sign in.", "ok"); }
      if (mode === "reset") { mode = "signin"; return render("If that email has an account, a reset link is on its way.", "ok"); }
      if (mode === "newpass") { history.replaceState(null, "", location.pathname); return sb.auth.getSession().then(function (g) { start(g.data.session, true); }); }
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
    return q.then(function (r) { if (r.error) console.warn("MediAssist sync failed:", r.error.message); });
  }
  function schedulePush(key) {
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
          if (k in cloud) { if (ls.getItem(k) !== cloud[k]) { rawSet.call(ls, k, cloud[k]); changed = true; } }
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
        '<span class="k">CNIC</span><span class="v">' + adminEscape(u.cnic) + '</span>' +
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
    function start(s, force) {
    if (!s || !s.user) return;
    session = s;
    if (started && !force) return;
    sb.rpc("is_current_user_approved").then(function (approval) {
      if (approval.error) throw approval.error;
      if (approval.data !== true) {
        started = false;
        renderApprovalPending();
        return;
      }
      started = true;
      pull(s.user).then(function (changed) {
        removeOverlay();
        addHeaderControls(s.user);
        checkAdmin();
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
  function logout() {
    // Not fully signed in (pending approval): leave device data untouched.
    if (!started) return sb.auth.signOut().then(function () { location.reload(); });
    flush().then(function () {
      var rows = SYNC_KEYS.filter(function (k) { return ls.getItem(k) !== null; })
        .map(function (k) { return { user_id: session.user.id, key: k, value: ls.getItem(k), updated_at: new Date().toISOString() }; });
      return rows.length ? sb.from("user_data").upsert(rows) : {};
    }).then(function (r) {
      if (r.error) throw r.error;
      return sb.auth.signOut();
    }).then(function (r) {
      if (r.error) throw r.error;
      SYNC_KEYS.concat([LAST_USER]).forEach(function (k) { rawRemove.call(ls, k); });
      location.reload();
    }).catch(function (e) { alert("Log out did not finish. " + friendly(e)); });
  }

    function init() {
    if (!configured || !window.supabase) return renderSetupNeeded();
    var initialHash = location.hash;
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
    var recovering = /type=recovery/.test(location.hash);
    sb.auth.onAuthStateChange(function (event, s) {
      session = s || session;
      // Never call Supabase from inside this callback directly (it deadlocks); defer to the next tick.
      setTimeout(function () {
        if (event === "PASSWORD_RECOVERY") { mode = "newpass"; render(); }
        else if (event === "SIGNED_IN" && s && mode !== "newpass" && !recovering) start(s);
        else if (event === "SIGNED_OUT") { started = false; session = null; }
      }, 0);
    });
    sb.auth.getSession().then(function (r) {
      if (r.data && r.data.session && !recovering) start(r.data.session);
      else if (recovering && r.data && r.data.session) { mode = "newpass"; render(); }
      else if (/error_code=|error=/.test(initialHash)) { mode = "reset"; render("That email link is invalid or has expired. Request a new one.", "err"); }
      else { mode = "signin"; render(); }
    }).catch(function () { mode = "signin"; render(); });
  }

  if (document.body) init(); else document.addEventListener("DOMContentLoaded", init);
})();
