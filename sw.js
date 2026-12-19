// ===== 오프라인 실행 (서비스 워커) =====
// build.py 가 이 파일을 저장소 맨 위 sw.js 로 복사하면서 cd056d9c532e 를 index.html 내용 해시로 바꿔요.
// 새로 빌드해서 올리면 이름이 바뀐 새 저장소를 만들고 옛것은 지워요.
// - 게임 화면(페이지): 인터넷이 되면 새 것을 받아 저장, 안 되거나 3초 넘게 걸리면 저장해 둔 것
// - 그 밖의 파일(아이콘·글꼴): 저장해 둔 게 있으면 바로 쓰고, 뒤에서 새로 받아 둠
// - 서버 주소(/top·/save·/auth…)·다른 곳의 요청(글꼴·스타일 빼고)은 손대지 않아요
const CACHE = 'dotrogue-cd056d9c532e';
const CORE = ['./', './index.html', './manifest.webmanifest', './privacy.html', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('dotrogue-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
const keep = (req, res) => { if (res && (res.ok || res.type === 'opaque')) { const cp = res.clone(); caches.open(CACHE).then(c => c.put(req, cp)); } return res; };
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || !/^https?:/.test(r.url)) return;
  // 서버 주소(랭킹·저장·로그인·상태)와 다른 곳의 요청은 저장하지 않고 늘 새로 (다른 곳은 글꼴·스타일만 저장)
  const u = new URL(r.url);
  if (r.cache === 'no-store' || (u.origin === self.location.origin ? /^\/(top|health|save|auth|logout|admin)(\/|$)/.test(u.pathname) : !['font', 'style'].includes(r.destination))) return;
  if (r.mode === 'navigate') {
    const saved = () => caches.match(r, { ignoreSearch: true }).then(h => h || caches.match('./index.html'));
    const net = fetch(r).then(res => keep(r, res));
    const late = new Promise(ok => setTimeout(ok, 3000)).then(() => saved()).then(h => h || net);
    e.respondWith(Promise.race([net.catch(() => saved()), late]));
    return;
  }
  e.respondWith(caches.match(r).then(hit => {
    const net = fetch(r).then(res => keep(r, res)).catch(() => hit);
    return hit || net;
  }));
});
