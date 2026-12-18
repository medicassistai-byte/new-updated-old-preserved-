/* MediAssist Ai - offline support. Change VERSION after every deploy so phones refresh their saved files. */
const VERSION = "mediassist-v20-offline";
const CORE = [
  "/", "/index.html", "/landing.html", "/app", "/app.html", "/manifest.json",
  "/ai-support.js", "/auth.js", "/supabase-config.js", "/supabase-client.js", "/medsearch.js",
  "/navigation-and-new-prescription.css",
  "/symptoms-signs-addon.js", "/duration-urdu-addon.js",
  "/header-urdu-instructions-addon.js", "/profile-patient-clear-addon.js",
  "/medications.json", "/medication-products.json", "/medication-catalog.js",
  "/medical-caduceus.png", "/lp-l1.webp","/lp-l2.webp","/lp-l3.webp","/lp-l4.webp","/lp-l5.webp","/lp-p1.webp","/lp-p2.webp","/lp-p3.webp","/lp-p4.webp","/lp-p5.webp","/lp-p6.webp", "/icon-192.png", "/icon-512.png",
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
    .then(() => self.clients.claim()));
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

  /* Pages and your own files: newest from the internet, saved copy when offline */
  e.respondWith((async () => {
    const cache = await caches.open(VERSION);
    try {
      /* A page request follows redirects here (/app.html may redirect to /app), so the app never gets a blank redirect reply */
      const res = await timed(req.mode === "navigate" ? new Request(req.url, { redirect: "follow", credentials: "same-origin" }) : req, 5000);
      const out = await clean(res);
      if (out.ok) cache.put(req, out.clone()).catch(() => {});
      return out;
    } catch (err) {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === "navigate") {
        return (/^\/app/.test(url.pathname) && ((await cache.match("/app")) || (await cache.match("/app.html"))))
          || (await cache.match("/")) || (await cache.match("/index.html")) || new Response("Offline", { status: 503 });
      }
      return new Response("", { status: 504 });
    }
  })());
});
