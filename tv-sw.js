/* 1.0.0: the TV page installed as an app (WorshipLink TV). Like remote-sw.js: always the website's newest version
   when online — network first — and the last copy offline. Scope: tv… only, so a TV doesn't download the presenter. */
const CACHE = 'worshiplink-tv-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // 1.0.0: …/tv.html and …/tv are the same page (the website host sends one on to the other): a copy that
  // came through that redirect is given back without the redirect mark, which browsers refuse for a page being opened.
  const clean = res => (res && res.redirected
    ? res.blob().then(body => new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers }))
    : res);
  const twin = req.mode === 'navigate' ? (/\/tv$/.test(new URL(req.url).pathname) ? "tv.html" : /\/tv\.html$/.test(new URL(req.url).pathname) ? "tv" : "") : '';
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
    return req.mode === 'navigate' ? clean(res) : res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (twin ? caches.match(twin, { ignoreSearch: true }) : undefined))
    .then(r => (r ? clean(r) : Response.error()))));
});
