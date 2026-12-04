const CACHE_VERSION = "fsm-shell-v2";
const SHELL_URLS = [
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon.svg",
];

const DEFAULT_SR_ROUTES = [
  "/sr/home",
  "/sr/orders",
  "/sr/outlets",
  "/sr/collections",
  "/sr/visits",
  "/sr/sync",
  "/sr/routes",
  "/sr/profile",
];

async function precacheRoutes(routes) {
  const cache = await caches.open(CACHE_VERSION);
  await Promise.allSettled(
    routes.map(async (route) => {
      try {
        const req = new Request(route, { credentials: "include" });
        const res = await fetch(req);
        if (res.ok && !res.redirected && !res.url.includes("/login")) {
          await cache.put(route, res.clone());
        }
      } catch {
        // Ignore individual precache failures when offline
      }
    })
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) => Promise.allSettled(SHELL_URLS.map((url) => cache.add(url))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  // Only prune old HTTP CacheStorage versions; never touch IndexedDB/RxDB pending data.
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (!event.data) return;
  if (event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
  if (event.data.type === "CLEAR_CACHES") {
    event.waitUntil(caches.keys().then((keys) => Promise.all(keys.map((k) => caches.delete(k)))));
  }
  if (event.data.type === "PRECACHE_SR_ROUTES") {
    const routes = Array.isArray(event.data.routes) ? event.data.routes : DEFAULT_SR_ROUTES;
    event.waitUntil(precacheRoutes(routes));
  }
});

self.addEventListener("sync", (event) => {
  if (event.tag === "fsm-offline-sync") {
    event.waitUntil(
      self.clients.matchAll({ type: "window" }).then((clients) => {
        clients.forEach((client) => client.postMessage({ type: "TRIGGER_OFFLINE_SYNC" }));
      })
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache authenticated API responses, auth endpoints, or login pages
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/login")) {
    return;
  }

  // Static Next.js chunks, icons, and manifest: cache-first with background revalidate
  if (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname === "/manifest.webmanifest"
  ) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        const cached = await cache.match(request);
        const networkFetch = fetch(request)
          .then((res) => {
            if (res.ok) cache.put(request, res.clone());
            return res;
          })
          .catch(() => cached);
        return cached || networkFetch;
      })
    );
    return;
  }

  // Next.js App Router RSC payload requests on /sr routes
  const isRscRequest = request.headers.get("RSC") === "1" || url.searchParams.has("_rsc");
  if (isRscRequest && url.pathname.startsWith("/sr")) {
    event.respondWith(
      caches.open(CACHE_VERSION).then(async (cache) => {
        try {
          const res = await fetch(request);
          if (res.ok && !res.redirected && !res.url.includes("/login")) {
            await cache.put(request, res.clone());
          }
          return res;
        } catch {
          const cachedExact = await cache.match(request);
          if (cachedExact) return cachedExact;
          const cachedPath = await cache.match(url.pathname);
          if (cachedPath) return cachedPath;
          return new Response("", { status: 503, statusText: "Offline" });
        }
      })
    );
    return;
  }

  // App shell & SR route navigations: network-first, fallback to cached route, /sr/home, or /offline
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then(async (res) => {
          if (
            res.ok &&
            !res.redirected &&
            !res.url.includes("/login") &&
            (url.pathname.startsWith("/sr") || url.pathname === "/offline")
          ) {
            const cache = await caches.open(CACHE_VERSION);
            await cache.put(request, res.clone());
            await cache.put(url.pathname, res.clone());
          }
          return res;
        })
        .catch(async () => {
          const cache = await caches.open(CACHE_VERSION);
          const cachedRoute = (await cache.match(request)) || (await cache.match(url.pathname));
          if (cachedRoute) return cachedRoute;

          if (url.pathname === "/" || url.pathname === "/sr" || url.pathname.startsWith("/sr/")) {
            const cachedSrHome = await cache.match("/sr/home");
            if (cachedSrHome) return cachedSrHome;
          }

          const offlineShell = await cache.match("/offline");
          return offlineShell || new Response("Offline", { status: 503, statusText: "Offline" });
        })
    );
  }
});
