/* MediAssist offline-first service worker.
   Static app files are served from cache immediately after first successful install.
   Bump VERSION for each release. Patient records remain in the app's existing local storage. */
const VERSION = "mediassist-v22-offline-fast";
const CORE = [
  "/", "/index.html", "/landing.html", "/app", "/app.html", "/manifest.json",
  "/ai-support.js", "/auth.js", "/supabase-config.js", "/supabase-client.js",
  "/medsearch.js", "/navigation-and-new-prescription.css",
  "/symptoms-signs-addon.js", "/duration-urdu-addon.js",
  "/header-urdu-instructions-addon.js", "/profile-patient-clear-addon.js",
  "/medications.json", "/medication-products.json", "/medication-catalog.js",
  "/medical-caduceus.png", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png",
  "/lp-l1.webp", "/lp-l2.webp", "/lp-l3.webp", "/lp-l4.webp", "/lp-l5.webp",
  "/lp-p1.webp", "/lp-p2.webp", "/lp-p3.webp", "/lp-p4.webp", "/lp-p5.webp", "/lp-p6.webp",
  "/phone-1-prescription.jpg", "/phone-2-symptoms.jpg", "/phone-3-medicines.jpg", "/phone-4-profile.jpg",
  "https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js",
  "https://cdn.jsdelivr.net/npm/jspdf-autotable@3.8.4/dist/jspdf.plugin.autotable.min.js"
];
const CDN_OK = ["cdn.jsdelivr.net", "fonts.googleapis.com", "fonts.gstatic.com"];

async function clean(res) {
  if (!res.redirected) return res;
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: res.headers });
}
async function saveIfUsable(cache, request, response) {
  if (response && (response.ok || response.type === "opaque")) {
    try { await cache.put(request, response.clone()); } catch (_) {}
  }
}
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);

    // Carry forward previously cached files first. If a new deployment has a
    // temporary 404/network issue, already-installed app files remain usable.
    const oldNames = (await caches.keys()).filter(name => name.startsWith("mediassist-") && name !== VERSION);
    for (const oldName of oldNames) {
      try {
        const oldCache = await caches.open(oldName);
        const requests = await oldCache.keys();
        for (const request of requests) {
          if (!(await cache.match(request))) {
            const response = await oldCache.match(request);
            if (response) await saveIfUsable(cache, request, response);
          }
        }
      } catch (_) {}
    }

    // Best-effort pre-cache of the full known app shell, landing images and print libraries.
    await Promise.allSettled(CORE.map(async path => {
      const response = await fetch(path, { cache: "reload", redirect: "follow" });
      if (response.ok || response.type === "opaque") {
        await saveIfUsable(cache, path, await clean(response));
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    // Keep the previous cache if the new cache is incomplete; it can be removed
    // by a later successful version after the new shell has been populated.
    const cache = await caches.open(VERSION);
    const shell = ["/app.html", "/auth.js", "/supabase-client.js", "/supabase-config.js", "/manifest.json"];
    const ready = (await Promise.all(shell.map(path => cache.match(path)))).every(Boolean);
    if (ready) {
      const keys = await caches.keys();
      await Promise.all(keys.filter(name => name.startsWith("mediassist-") && name !== VERSION).map(name => caches.delete(name)));
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  const sameOrigin = url.origin === self.location.origin;

  // Authentication, Supabase data and AI endpoints must never be cached.
  if (sameOrigin && /^\/(?:api|functions|\.netlify)\//.test(url.pathname)) return;
  if (!sameOrigin && !CDN_OK.includes(url.hostname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const cached = await cache.match(request, { ignoreSearch: request.mode === "navigate" });

    // Fast launch: return a previously saved page immediately, then refresh it
    // in the background. First visit still goes to the network.
    if (cached) return cached;

    try {
      const response = await fetch(request);
      const cleaned = await clean(response);
      await saveIfUsable(cache, request, cleaned);
      return cleaned;
    } catch (_) {
      if (request.mode === "navigate") {
        const appPage = await cache.match("/app.html");
        const landing = await cache.match("/index.html") || await cache.match("/");
        if (/^\/app(?:\.html)?\/?$/.test(url.pathname) && appPage) return appPage;
        if (landing) return landing;
        return new Response("MediAssist is not available offline yet. Open it once while connected to the internet to save the app.", {
          status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      }
      return new Response("", { status: 504 });
    }
  })());
});
