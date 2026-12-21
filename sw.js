/* REAL LIFE Service Worker — 오프라인 실행 지원 (자체 구현, 외부 의존성 없음)
 * - 캐시 버전: CACHE_VERSION. 배포 시 이 값을 올리면 이전 캐시가 자동 삭제됩니다.
 * - 페이지 이동(navigation): 네트워크 우선 → 오프라인 시 캐시된 앱 셸(index) 폴백
 * - 정적 에셋(해시된 JS/CSS/이미지/아이콘/매니페스트): stale-while-revalidate
 * - 상대 경로만 사용하므로 GitHub Pages 하위 경로(/real-life/ 등)에서도 동작합니다.
 */

const CACHE_VERSION = 'reallife-v1';

const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/favicon-32.png',
];

const scopeUrl = (path) => new URL(path, self.registration.scope).href;

function isCacheable(response) {
  return Boolean(response) && response.ok && (response.type === 'basic' || response.type === 'default');
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_VERSION);
      await Promise.all(
        CORE_ASSETS.map(async (asset) => {
          const url = scopeUrl(asset);
          try {
            const response = await fetch(new Request(url, { cache: 'reload' }));
            if (response && response.ok) {
              await cache.put(url, response);
            }
          } catch {
            /* 일부 코어 에셋을 받지 못해도 설치는 계속 진행 */
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.href.startsWith(self.registration.scope)) return;

  // 1) 페이지 이동: 네트워크 우선, 오프라인이면 캐시된 앱 셸 반환
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_VERSION);
        try {
          const fresh = await fetch(request);
          if (isCacheable(fresh)) {
            await cache.put(scopeUrl('./'), fresh.clone());
          }
          return fresh;
        } catch {
          const cachedShell =
            (await cache.match(scopeUrl('./'))) ||
            (await cache.match(scopeUrl('./index.html'))) ||
            (await cache.match(request, { ignoreSearch: true }));
          if (cachedShell) return cachedShell;
          return new Response('오프라인 상태이며 저장된 페이지가 없습니다.', {
            status: 503,
            statusText: 'Offline',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          });
        }
      })(),
    );
    return;
  }

  // 2) 정적 에셋: stale-while-revalidate
  const cachePromise = caches.open(CACHE_VERSION);
  const networkPromise = fetch(request).then((response) => {
    if (isCacheable(response)) {
      cachePromise
        .then((cache) => cache.put(request, response.clone()))
        .catch(() => {});
    }
    return response;
  });

  event.waitUntil(
    networkPromise
      .then(() => undefined)
      .catch(() => undefined),
  );

  event.respondWith(
    (async () => {
      const cache = await cachePromise;
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        return await networkPromise;
      } catch {
        return new Response('오프라인 상태입니다.', {
          status: 503,
          statusText: 'Offline',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      }
    })(),
  );
});
