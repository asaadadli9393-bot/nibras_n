const CACHE = "nebras-v17";
const CORE = ["/", "/exercises", "/guide", "/generator", "/lab", "/bac", "/archive", "/library", "/worksheet", "/traps", "/daily", "/dashboard", "/teacher", "/offline", "/manifest.webmanifest", "/icon.svg"];

self.addEventListener("install", (e) => {
  // Precache best-effort: one failing entry must never abort the install.
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) =>
        Promise.allSettled(CORE.map((u) => c.add(new Request(u, { cache: "reload" }))))
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;

  const isNavigate = e.request.mode === "navigate";
  // Next.js client-side navigation + prefetch payloads (RSC flight data).
  const isRSC =
    url.searchParams.has("_rsc") ||
    e.request.headers.get("RSC") ||
    e.request.headers.get("Next-Router-Prefetch");

  if (isNavigate || isRSC) {
    // Network-first. NEVER cache non-OK responses: a transient 403/502 from
    // the preview proxy must not poison the cache forever.
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(async () => {
          const hit = await caches.match(e.request, { ignoreSearch: isRSC });
          if (hit) return hit;
          if (isNavigate) return (await caches.match("/offline")) || Response.error();
          return Response.error();
        })
    );
    return;
  }

  // Static assets: cache-first, but only successful responses are stored.
  e.respondWith(
    caches.match(e.request).then(
      (hit) =>
        hit ||
        fetch(e.request).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(e.request, copy));
          }
          return res;
        })
    )
  );
});
