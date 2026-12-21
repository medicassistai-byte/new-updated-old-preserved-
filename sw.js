/* MediAssist Ai - offline support. Change VERSION after every deploy so phones refresh their saved files. */
const VERSION = "mediassist-v30-native-pdf-bridge";
/* Needed to open the app: saved at install. Bigger files are saved quietly afterwards so they never slow the first visit. */
const CORE = [
  "/", "/index.html", "/landing.html", "/app", "/app.html", "/app.css", "/app.js", "/app2.js", "/manifest.json",
  "/ai-support.js", "/auth.js", "/supabase-config.js", "/supabase-client.js", "/medsearch.js", "/native-pdf-bridge.js",
  "/navigation-and-new-prescription.css",
  "/symptoms-signs-addon.js", "/duration-urdu-addon.js",
  "/header-urdu-instructions-addon.js", "/profile-patient-clear-addon.js",
  "/medical-caduceus.png", "/icon-192.png", "/icon-512.png",
  "/prescription-generator", "/prescription-generator.html",
  "/prescription-templates", "/prescription-templates.html",
  "/ai-prescription-assistant", "/ai-prescription-assistant.html",
  "/clinic-management", "/clinic-management.html",
  "/blog", "/blog.html", "/how-to-write-a-prescription", "/how-to-write-a-prescription.html",
  "/about", "/about.html", "/privacy", "/privacy.html", "/terms", "/terms.html",
  "/medication-reconciliation-in-clinic.html", "/safer-prescribing-checks-before-signing.html",
  "/protecting-patient-information-in-digital-clinics.html"
];
const LATER = [
  "/medications.json", "/medication-products.json", "/medication-catalog.js",
  "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js",
  "https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js"
];
const CDN_OK = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];

async function clean(res) {
  if (!res.redirected) return res;
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}
function timed(req, ms) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  return fetch(req, { signal: ctl.signal }).finally(() => clearTimeout(t));
}

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => Promise.allSettled(CORE.map(async u => {
    const r = await fetch(u, { cache: "reload" });
    if (r.ok) await c.put(u, await clean(r));
  }))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION).map(k => caches.delete(k))))
    .then(() => self.clients.claim())
    .then(() => new Promise(r => setTimeout(r, 6000)))
    .then(() => caches.open(VERSION).then(c => Promise.allSettled(LATER.map(async u => {
      if (await c.match(u)) return;
      const r = await fetch(u); if (r.ok) await c.put(u, await clean(r));
    })))));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const same = url.origin === self.location.origin;
  if (!same && !CDN_OK.includes(url.hostname)) return;                   // login, database, AI: always live
  if (same && /^\/(\.netlify|api|functions)\//.test(url.pathname)) return; // AI functions: never cached

  /* Libraries and fonts: saved copy first (fast) */
  if (!same) {
    e.respondWith(caches.open(VERSION).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      try { const r = await fetch(req); if (r.ok || r.type === "opaque") c.put(req, r.clone()); return r; }
      catch (err) { return new Response("", { status: 504 }); }
    }));
    return;
  }

  /* Pages and your own files: saved copy opens instantly, a fresh copy is fetched quietly for next time */
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const get = async () => {
      const res = await timed(req.mode === "navigate" ? new Request(req.url, { redirect: "follow", credentials: "same-origin" }) : req, 8000);
      const out = await clean(res);
      if (out.ok) cache.put(req, out.clone()).catch(() => {});
      return out;
    };
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) { e.waitUntil(get().catch(() => {})); return hit; }
    try { return await get(); }
    catch (err) {
      if (req.mode === "navigate") {
        return (/^\/app/.test(url.pathname) && ((await cache.match("/app")) || (await cache.match("/app.html"))))
          || (await cache.match("/")) || (await cache.match("/index.html")) || new Response(
            '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>MediAssist offline</title><body style="margin:0;background:#071426;color:#f5f9ff;font:16px system-ui;min-height:100vh;display:grid;place-items:center;text-align:center;padding:24px;box-sizing:border-box"><main><h1>MediAssist</h1><p>This page is not saved on this device yet.</p><p>Reconnect to the internet and try again.</p><p><a style="color:#7fc7ff" href="/">Return to home</a> · <a style="color:#7fc7ff" href="/?retry=1">Retry</a></p></main></body></html>',
            { status: 503, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } }
          );
      }
      return new Response("", { status: 504 });
    }
  })());
});
