// HDH 서비스 워커(M-6). 손으로 쓴 파일이다(라이브러리 없음). 배포 빌드에서만 등록한다(src/features/app/AppStatus.tsx).
// - 정적 파일(/_next/static, 글꼴, 아이콘): 처음 받을 때 저장하고 그다음부터 저장본을 쓴다(파일 이름에 해시가 있어 바뀌지 않는다)
// - 화면(HTML)과 화면 이동 자료(RSC): 네트워크를 먼저 쓰고, 안 되면 마지막으로 받은 저장본을 쓴다(오프라인에서도 마지막으로 본 화면)
// - 데이터 JSON은 화면 자바스크립트 묶음 안에 들어 있어 정적 파일과 함께 저장된다. 내 데이터는 브라우저 저장소에 있어 그대로 보인다
// - 새 버전: 등록 주소의 ?v=빌드 값이 바뀌면 새 워커가 설치되고 기다린다. 그 워커를 등록한 화면이 같은 버전이면 바로 SKIP_WAITING으로 켠다.
//   예전 화면은 /version으로 새 버전을 알면 "새 버전이 있어요"를 보이고, 누르지 않아도 다음 화면 이동 때 새로 연다(T-4, src/features/app/update.ts)
// - 다른 사이트로 가는 요청과 GET이 아닌 요청은 건드리지 않는다

const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const STATIC = `hdh-static-${VERSION}`;
const PAGES = `hdh-pages-${VERSION}`;
const PRECACHE = ['/', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((c) => c.addAll(PRECACHE))
      .catch(() => undefined),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('hdh-') && k !== STATIC && k !== PAGES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  // 화면 안에서 옮겨 간 주소(문서를 새로 받지 않음)도 오프라인에서 다시 열 수 있게, 그 주소의 문서를 받아 둔다
  if (event.data && event.data.type === 'CACHE_PAGE' && typeof event.data.url === 'string') {
    const url = new URL(event.data.url, self.location.origin);
    if (url.origin !== self.location.origin) return;
    url.hash = '';
    event.waitUntil(
      caches
        .open(PAGES)
        .then((c) => c.add(url.href))
        .catch(() => undefined),
    );
  }
});

const isStatic = (url) => url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/fonts/') || url.pathname.startsWith('/icons/');

async function cacheFirst(request) {
  const cache = await caches.open(STATIC);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok) cache.put(request, res.clone());
  return res;
}

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(PAGES);
  try {
    const res = await fetch(request);
    if (res.ok) cache.put(request, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(request, { ignoreVary: true })) || (fallbackUrl && (await cache.match(fallbackUrl)));
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/sw.js' || url.pathname === '/version') return;
  if (isStatic(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request, '/'));
    return;
  }
  // 화면 이동 자료(RSC), manifest 등
  event.respondWith(networkFirst(request, null));
});
