// scripts/package.mjs prepends the release digest and static asset list.
// Several GitHub Pages apps can share this origin, including their CacheStorage.
const scope = self.registration.scope;
const cacheName = CACHE + "@" + scope;
const indexURL = new URL("index.html", scope).href;
const files = new Set(ASSETS.map(file => new URL(file, scope).href));

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    // CSS, the manifest and the art have stable names. Refresh their HTTP cache
    // entries before activating, even if the previous release is still fresh.
    await cache.addAll([...files].map(url => new Request(url, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name === cacheName || !name.startsWith("stillpoint-")) continue;
      // Pre-scope versions used only the digest. Claim one only when it
      // actually contains the trainer index for this exact directory.
      const legacy = /^stillpoint-[0-9a-f]{12}$/.test(name)
        && await (await caches.open(name)).match(indexURL, { ignoreVary: true });
      if (legacy || name.endsWith("@" + scope)) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(scope)) return;
  const url = new URL(request.url);
  // Only the trainer entrance and its built files are served from this cache.
  // In particular, never answer a retired Arena URL with a cached page.
  const path = url.origin + url.pathname;
  const entry = request.mode === "navigate" && (path === scope || path === indexURL);
  const key = entry ? indexURL : url.href;
  if (!files.has(key)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    // The build contains one fixed representation per URL, even on a
    // development server that sets Vary: Origin for module requests.
    return await cache.match(key, { ignoreVary: true }) || fetch(request);
  })());
});
