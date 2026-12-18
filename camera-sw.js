/* 1.4.0: the phone camera installed as an app (Create shortcut). Network first — always the website's newest version
   when online — and the last copy offline. Scope: camera… only, so phones don't download the presenter itself. */
const CACHE = 'worshiplink-camera-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // …/camera.html and …/camera are the same page (the website host may send one on to the other): a copy that came
  // through that redirect is given back without the redirect mark, which browsers refuse for a page being opened.
  const clean = res => (res && res.redirected
    ? res.blob().then(body => new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers }))
    : res);
  const path = new URL(req.url).pathname;
  const twin = req.mode === 'navigate' ? (/\/camera$/.test(path) ? 'camera.html' : /\/camera\.html$/.test(path) ? 'camera' : '') : '';
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
    return req.mode === 'navigate' ? clean(res) : res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (twin ? caches.match(twin, { ignoreSearch: true }) : undefined))
    .then(r => (r ? clean(r) : Response.error()))));
});
