/* Offline support: the app files are cached so the presenter still opens with no internet.
   Cached copies are shown at once, and an updated copy is fetched in the background. After an upload the
   new version installs itself here, and the page switches to it (see registerOffline in js/app.js). */
const CACHE = 'worshiplink-v1.0.0';
// 0.0.1 (third round): this file changes whenever the app's files must reach every browser at once (here: the library
// on Cloudflare read back right), so the new version installs itself and the page switches to it on the first visit
const FILES = [
  './', 'index.html', 'css/app.css',
  'js/zip.js', 'js/bible.js', 'js/songs.js', 'js/songimport.js', 'js/store.js', 'js/config.js', 'js/sitelib.js', 'js/gdrive.js', 'js/localdir.js', 'js/output.js', 'js/stage.js', 'js/notes.js', 'js/version.js', 'js/theme.js', 'js/stream.js', 'js/cameras.js', 'js/remote-host.js', 'js/remote.js', 'remote.html', 'vendor/peerjs.min.js', 'vendor/qrcode.js', 'js/app.js',
  'bibles/kjv.js', 'manifest.json', 'icons/favicon-32.png', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png',
  // 1.0.0: the user's manual (the ? button), so it opens without internet too
  'help.html', 'help/main-screen.webp', 'help/song-editor.webp', 'help/type-delete.webp', 'help/scripture.webp', 'help/offline-settings.webp', 'help/connect.webp',
  // 1.5.0: the pictures added since (1.4.3's imports and report, the Activate screen panel, the first steps, Set up streaming and syncing)
  'help/song-import.webp', 'help/schedule-import.webp', 'help/ccli-report.webp', 'help/activate-screen.webp', 'help/first-steps.webp', 'help/stream-helper.webp', 'help/sync-wizard.webp', 'help/progress.webp', 'help/cloudflare-setup.webp', 'help/cloudflare-settings.webp'
];

/* 1.0.0: the website host answers …/remote.html with a redirect to …/remote (and index.html to ./). A copy that came
   through a redirect must never be given to a page being opened: browsers refuse it, and the page didn't load
   ("remote.html sometimes doesn't open; /remote does"; the same for tv.html). So copies are kept without the
   redirect mark, and …/remote or …/tv is answered from the copy of remote.html or tv.html when offline (and back). */
const clean = res => (res && res.redirected
  ? res.blob().then(body => new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers }))
  : Promise.resolve(res));
// …/tv and …/tv.html (remote, lowerthird, help …) are the same page: the copy of one answers for the other
const htmlTwin = url => { const name = url.pathname.replace(/^.*\//, '');
  return /^[^.]+$/.test(name) ? name + '.html' : /^[^.]+\.html$/.test(name) && name !== 'index.html' ? name.slice(0, -5) : ''; };

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => Promise.all(FILES.map(f =>
    fetch(f, { cache: 'reload' }).then(res => { if (!res.ok) throw new Error(f + ': ' + res.status); return clean(res); }).then(res => c.put(f, res))
  ))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const old = (await caches.keys()).filter(k => k !== CACHE);
    await Promise.all(old.map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.includes('/library/')) return;   // the library: always from the website (the app keeps its own offline copy)
  if (url.pathname.startsWith('/api/')) return;   // 1.5.0: the library on Cloudflare: always asked fresh (never kept here)
  e.respondWith(caches.open(CACHE).then(async cache => {
    const twin = htmlTwin(url);
    const cached = (await cache.match(req, { ignoreSearch: true })) || (twin ? await cache.match(twin) : undefined);
    const fresh = fetch(req).then(res => {
      if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
      return res;
    }).catch(() => null);
    if (cached) { e.waitUntil(fresh); return clean(cached); }
    const res = await fresh;
    if (res) return req.mode === 'navigate' ? clean(res) : res;
    return req.mode === 'navigate' ? clean(await cache.match('index.html')) : Response.error();
  }));
});
