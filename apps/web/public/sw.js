const CACHE_NAME = 'habit-tracker-v5';
const SHARE_INBOX_CACHE = 'habitflow-share-inbox-v1';
const MAX_CACHED_ASSETS = 80;
const MAX_SHARED_IMAGES = 5;
const STATIC_ASSETS = [
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
];

const STATIC_ASSET_EXTENSIONS = /\.(?:png|jpg|jpeg|gif|webp|svg|ico|woff|woff2|ttf|otf)$/i;

function isSafeStaticResponse(response) {
  if (!response || !response.ok) return false;
  if (response.redirected || response.type !== 'basic') return false;
  const ct = (response.headers.get('Content-Type') || '').toLowerCase();
  return !ct.includes('text/html');
}

async function trimCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAX_CACHED_ASSETS) return;
  const excess = keys.length - MAX_CACHED_ASSETS;
  for (let i = 0; i < excess; i++) {
    await cache.delete(keys[i]);
  }
}

// Install event - precache lightweight manifest & icons
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Activate event - clean ALL old caches (preserve active static & share inbox caches) and claim clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME && name !== SHARE_INBOX_CACHE)
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

function isCacheablePublicAsset(url) {
  if (url.pathname === '/manifest.json') return true;
  if (url.pathname.startsWith('/icons/')) return true;
  return STATIC_ASSET_EXTENSIONS.test(url.pathname);
}

function isApiOrNextPath(pathname, searchParams) {
  if (pathname.startsWith('/api') || pathname.includes('/api/')) return true;
  if (pathname.startsWith('/_next/')) return true;
  return searchParams.has('_rsc');
}

function isBypassedRoute(url, request) {
  if (isApiOrNextPath(url.pathname, url.searchParams)) return true;
  const rscHeaders = ['RSC', 'Next-Router-Prefetch', 'Next-Router-State-Tree'];
  if (rscHeaders.some((h) => request.headers.get(h) === '1')) return true;
  const accept = request.headers.get('Accept') || '';
  return request.mode === 'navigate' || accept.includes('text/html') || accept.includes('text/x-component');
}

function handleStaticAssetFetch(event) {
  return caches.open(CACHE_NAME).then(async (cache) => {
    const cachedResponse = await cache.match(event.request);
    const networkFetch = fetch(event.request)
      .then(async (response) => {
        if (isSafeStaticResponse(response)) {
          await cache.put(event.request, response.clone());
          await trimCache(cache);
        }
        return response;
      })
      .catch(() => cachedResponse);

    if (cachedResponse) {
      event.waitUntil(networkFetch);
      return cachedResponse;
    }
    return networkFetch;
  });
}

async function handleShareTargetPost(request) {
  try {
    const formData = await request.formData();
    const title = String(formData.get('title') || '').trim();
    const text = String(formData.get('text') || '').trim();
    const url = String(formData.get('url') || '').trim();

    const rawFiles = formData.getAll('screenshots');
    const validFiles = rawFiles
      .filter((entry) => entry && typeof entry === 'object' && typeof entry.arrayBuffer === 'function' && entry.size > 0)
      .slice(0, MAX_SHARED_IMAGES);

    const cache = await caches.open(SHARE_INBOX_CACHE);
    const existingKeys = await cache.keys();
    await Promise.all(existingKeys.map((req) => cache.delete(req)));

    const storedFiles = [];
    for (let i = 0; i < validFiles.length; i++) {
      const file = validFiles[i];
      const key = `/__share-inbox/image-${i}`;
      const mimeType = file.type || 'image/jpeg';
      await cache.put(
        key,
        new Response(file, {
          headers: { 'Content-Type': mimeType },
        })
      );
      storedFiles.push({
        key,
        name: file.name || `shared-receipt-${i + 1}.jpg`,
        type: mimeType,
        size: file.size,
      });
    }

    await cache.put(
      '/__share-inbox/meta.json',
      new Response(
        JSON.stringify({
          title,
          text,
          url,
          files: storedFiles,
          receivedAt: Date.now(),
        }),
        {
          headers: { 'Content-Type': 'application/json' },
        }
      )
    );

    return Response.redirect('/finance?shared=1', 303);
  } catch {
    return Response.redirect('/finance?share_fallback=1', 303);
  }
}

// Fetch event - Intercept POST /finance/share-target and cache ONLY static public assets for GET.
self.addEventListener('fetch', (event) => {
  if (event.request.method === 'POST') {
    const postUrl = new URL(event.request.url);
    if (postUrl.origin === self.location.origin && postUrl.pathname === '/finance/share-target') {
      event.respondWith(handleShareTargetPost(event.request));
    }
    return;
  }

  if (event.request.method !== 'GET') return;
  if (!event.request.url.startsWith(self.location.origin)) return;

  const url = new URL(event.request.url);
  if (isBypassedRoute(url, event.request) || !isCacheablePublicAsset(url)) return;
  event.respondWith(handleStaticAssetFetch(event));
});
