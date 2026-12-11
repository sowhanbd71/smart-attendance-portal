// Smart Attendance Unified Campus Portal — Offline PWA Service Worker (v3.2.0)
// 100% Relative Paths -> Works identically on GitHub Pages subpaths & Custom Domains!

const CACHE_NAME = "sa-portal-shell-v3.2.0";
const APP_SHELL_FILES = [
  "./",
  "./index.html",
  "./manifest.json",
  "./config.js",
  "./logo.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_FILES).catch(() => {}))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith("sa-portal-shell-") && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;

  // Never intercept non-GET requests (e.g., Supabase RPC POST calls or Edge Functions)
  if (req.method !== "GET") return;

  const url = new URL(req.url);

  // Never cache live Supabase REST/Auth/Function API calls; allow public avatars to cache gracefully
  if (url.hostname.endsWith(".supabase.co")) {
    if (url.pathname.includes("/storage/v1/object/public/")) {
      event.respondWith(
        caches.open(CACHE_NAME).then((cache) =>
          fetch(req)
            .then((res) => {
              if (res && res.ok) cache.put(req, res.clone());
              return res;
            })
            .catch(() => cache.match(req))
        )
      );
    }
    return;
  }

  // Only handle http(s) same-origin or Google Fonts requests
  if (url.origin !== self.location.origin && !url.hostname.includes("fonts.g")) {
    return;
  }

  // Navigation requests (HTML): Network-First with Offline App-Shell Fallback
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then((hit) => hit || caches.match("./index.html") || caches.match("./"))
        )
    );
    return;
  }

  // Runtime config.js: Network-First so tenant registry updates apply quickly when online
  if (url.pathname.endsWith("/config.js") || url.pathname.endsWith("config.js")) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  // Hashed Vite assets, CSS, icons, fonts: Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.ok && res.type !== "opaque") {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
