// MediAssist AI service worker: network-first, falls back to cache when offline.
// Bump VERSION whenever you deploy changed files so old caches are cleared.
const VERSION = "mediassest-v16-public-landing-gemini"
const CORE = [
  "/", "/index.html", "/landing.html", "/app.html", "/manifest.json", "/ai-support.js", "/auth.js", "/supabase-config.js", "/supabase-client.js", "/medsearch.js",
  "/navigation-and-new-prescription.css",
  "/symptoms-signs-addon.js", "/duration-urdu-addon.js",
  "/header-urdu-instructions-addon.js", "/profile-patient-clear-addon.js",
  "/medications.json", "/medication-products.json",
  "/medication-catalog.js",
  "/medical-caduceus.png",
  "/icon-192.png", "/icon-512.png"
];
const CDN_OK = [];

self.addEventListener("install", (event) => {
  // One missing file must not break the whole install.
  event.waitUntil(
    caches.open(VERSION).then((cache) =>
      Promise.allSettled(CORE.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  if (!sameOrigin && !CDN_OK.includes(url.hostname)) return;   // fonts, RxNorm: network only
  if (sameOrigin && (url.pathname.startsWith("/.netlify/") || url.pathname.startsWith("/api/"))) return; // never cache AI/functions

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && (res.ok || res.type === "opaque")) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() =>
        caches.match(req).then((hit) => hit || (req.mode === "navigate" ? caches.match("/index.html") : undefined))
      )
  );
});
