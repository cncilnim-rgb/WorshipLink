/* Phone remote installed as an app ("Install app" / "Add to Home Screen", and the Android / iPhone apps, which open
   the same page). Always the website's newest version when online — network first — and the last copy offline.
   Scope: remote… only, so phones don't download the presenter itself. */
const CACHE = 'church-remote-v1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // 1.0.0: …/remote.html and …/remote are the same page (the website host sends one on to the other): a copy that
  // came through that redirect is given back without the redirect mark, which browsers refuse for a page being opened.
  const clean = res => (res && res.redirected
    ? res.blob().then(body => new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers }))
    : res);
  const twin = req.mode === 'navigate' ? (/\/remote$/.test(new URL(req.url).pathname) ? 'remote.html' : /\/remote\.html$/.test(new URL(req.url).pathname) ? 'remote' : '') : '';
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {}); }
    return req.mode === 'navigate' ? clean(res) : res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || (twin ? caches.match(twin, { ignoreSearch: true }) : undefined))
    .then(r => (r ? clean(r) : Response.error()))));
});
