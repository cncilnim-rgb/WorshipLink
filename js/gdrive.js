/* Google Drive library — the only source of songs, Bibles, backgrounds, schedules and the shared slide style.
   Drive layout (created by the app in the church account's "My Drive"):
     WorshipLink/Songs/*.txt          one song per file ("Title -by- Artist.txt")
     WorshipLink/Bibles/*.xml.gz      Bible translations (gzip-compressed XML; the file name is the short name)
     WorshipLink/Backgrounds/*.jpg    background images
     WorshipLink/Schedules/*.json     service schedules (the open one saves itself and syncs to every device)
     WorshipLink/Custom/*.json        custom slides (announcements: text and pictures)
     WorshipLink/Videos/*             the videos those custom slides play (every device keeps a copy)
     WorshipLink/Templates/*.json     schedule templates: a schedule to start a new one from (17.5)
     WorshipLink/Reports/*.json       the songs each computer showed, one file a month each, for the CCLI report (1.4.3)
     WorshipLink/settings.json        shared slide style
   Permission: "drive.file" — the app only sees files it created itself (no Google review needed).
   Sign-in:
     • desktop app  → window.cmDesktop (signs in through the system browser and stays signed in)
     • web browser  → Google's pop-up (Google Identity Services); token lasts about an hour
     • phone home-screen app → redirect to Google and back (pop-ups don't work in installed iPhone apps) */
(function () {
  'use strict';
  const SCOPE = 'https://www.googleapis.com/auth/drive.file';
  // In the desktop app, Google requests go through the app itself (same origin, so no browser cross-site limits).
  const GBASE = (window.cmDesktop && window.cmDesktop.isDesktop) ? location.origin + '/__google' : 'https://www.googleapis.com';
  const API = GBASE + '/drive/v3';
  const UP = GBASE + '/upload/drive/v3';
  const FOLDER = 'application/vnd.google-apps.folder';
  // The library folder in My Drive is "WorshipLink". The app sees only folders and files it made itself (drive.file), so a
  // folder made by hand in Google Drive is never used.
  const ROOT_NAMES = ['WorshipLink'];
  let rootName = ROOT_NAMES[0];   // the name of the library folder in use (for messages and Settings)
  const DIRS = { songs: 'Songs', bibles: 'Bibles', schedules: 'Schedules', backgrounds: 'Backgrounds', custom: 'Custom', videos: 'Videos', templates: 'Templates', reports: 'Reports' };
  const TOKEN_KEY = 'cm-gdrive-token', STATE_KEY = 'cm-gdrive-state';
  const desktop = () => window.cmDesktop && window.cmDesktop.isDesktop ? window.cmDesktop : null;

  let token = null, tokenExp = 0, email = '', gisPromise = null, ids = null;
  const index = { root: new Map(), songs: new Map(), bibles: new Map(), schedules: new Map(), backgrounds: new Map(), custom: new Map(), videos: new Map(), templates: new Map(), reports: new Map() };

  class AuthError extends Error { constructor(m) { super(m || 'Google sign-in needed'); this.name = 'AuthError'; } }
  class OfflineError extends Error { constructor(m) { super(m || 'No connection to ' + place()); this.name = 'OfflineError'; } }
  // 17.7.6: the library folder (or one of its folders) is in the Google Drive bin, or deleted for good
  class LibraryGoneError extends Error { constructor(m) { super(m); this.name = 'LibraryGoneError'; } }

  const cfg = () => window.CM_CONFIG || {};
  const hasToken = () => !!token && tokenExp > Date.now() + 30000;
  function setToken(t, expMs) {
    token = t; tokenExp = expMs;
    if (!desktop()) { try { localStorage.setItem(TOKEN_KEY, JSON.stringify({ token, exp: tokenExp, email })); } catch (e) { /* ignore */ } }
  }
  function forgetToken() {
    token = null; tokenExp = 0;
    try { localStorage.removeItem(TOKEN_KEY); } catch (e) { /* ignore */ }
  }

  /* ---------- Sign-in ---------- */
  const isStandalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  // Installed phone apps (and iPhones in general) can't use pop-ups reliably: go to Google and come back instead.
  const useRedirect = () => !desktop() && (isStandalone() || isIOS());
  const redirectUri = () => location.origin + location.pathname;

  function loadGis() {
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    if (gisPromise) return gisPromise;
    gisPromise = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://accounts.google.com/gsi/client';
      s.async = true;
      s.onload = () => res();
      s.onerror = () => { gisPromise = null; rej(new OfflineError('Could not reach Google — check the internet connection')); };
      document.head.appendChild(s);
    });
    return gisPromise;
  }

  async function fetchEmail() {
    if (cloud) return email;
    try { const a = await api('GET', `${API}/about?fields=user(emailAddress)`); email = a.user.emailAddress || ''; } catch (e) { /* keep old */ }
    if (!desktop()) setToken(token, tokenExp);
    return email;
  }

  // Interactive sign-in: must be called from a click. Resolves with the account's e-mail address.
  // (With the redirect method the page leaves for Google and comes back; the promise never resolves.)
  async function signIn(hint) {
    const d = desktop();
    if (d) {
      const r = await d.googleSignIn();
      if (!r || !r.token) throw new AuthError('Sign-in was cancelled');
      setToken(r.token, r.exp); email = r.email || email;
      ids = null;
      return fetchEmail();
    }
    const clientId = cfg().googleClientId || '';
    if (!clientId) throw new Error('The Google client ID is not set yet (js/config.js → googleClientId). See USER-GUIDE.md → Google Drive.');
    if (!navigator.onLine) throw new OfflineError('No internet connection');
    if (useRedirect()) {
      const state = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem(STATE_KEY, state);
      const p = new URLSearchParams({
        client_id: clientId, redirect_uri: redirectUri(), response_type: 'token', scope: SCOPE,
        include_granted_scopes: 'true', state, prompt: hint ? '' : 'select_account'
      });
      if (hint) p.set('login_hint', hint);
      location.assign('https://accounts.google.com/o/oauth2/v2/auth?' + p.toString());
      return new Promise(() => {});
    }
    await loadGis();
    await new Promise((res, rej) => {
      const tc = google.accounts.oauth2.initTokenClient({
        client_id: clientId, scope: SCOPE, login_hint: hint || undefined,
        callback: r => {
          if (r.error) { rej(new AuthError(r.error_description || r.error)); return; }
          if (google.accounts.oauth2.hasGrantedAllScopes && !google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) {
            rej(new AuthError('Please tick the Google Drive box when signing in')); return;
          }
          setToken(r.access_token, Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000);
          res();
        },
        error_callback: e => rej(new AuthError(e && e.type === 'popup_closed' ? 'The sign-in window was closed'
          : e && e.type === 'popup_failed_to_open' ? 'The browser blocked the sign-in window — allow pop-ups for this site' : (e && (e.message || e.type)) || 'Sign-in failed'))
      });
      tc.requestAccessToken({ prompt: hint ? '' : 'select_account' });
    });
    ids = null;
    return fetchEmail();
  }

  // Coming back from Google (redirect method): pick the token out of the address. Returns true if signed in.
  function handleRedirect() {
    if (!location.hash || location.hash.indexOf('access_token=') < 0 && location.hash.indexOf('error=') < 0) return false;
    const p = new URLSearchParams(location.hash.slice(1));
    const want = sessionStorage.getItem(STATE_KEY);
    sessionStorage.removeItem(STATE_KEY);
    history.replaceState(null, '', location.pathname + location.search);
    if (p.get('error') || !p.get('access_token') || !want || p.get('state') !== want) return false;
    setToken(p.get('access_token'), Date.now() + (Number(p.get('expires_in')) || 3600) * 1000 - 60000);
    return true;
  }

  // Without a click: the desktop app refreshes on its own; a browser reuses a token that is still valid.
  // 1.0.0: why the last silent sign-in failed: 'offline' (Google couldn't be reached) or 'signin' (none, or withdrawn)
  let silentFail = '';
  async function trySilent() {
    if (cloud) { silentFail = cloud.token ? '' : 'signin'; return !!cloud.token; }
    const d = desktop();
    if (d) {
      silentFail = '';
      try {
        const r = await d.googleToken();
        if (r && r.token) { setToken(r.token, r.exp); if (r.email) email = r.email; return true; }
        silentFail = r && r.offline ? 'offline' : 'signin';
      } catch (e) { silentFail = 'offline'; }
      return false;
    }
    silentFail = '';
    if (hasToken()) return true;
    try {
      const t = JSON.parse(localStorage.getItem(TOKEN_KEY) || 'null');
      if (t && t.exp > Date.now() + 60000) { token = t.token; tokenExp = t.exp; email = t.email || email; return true; }
    } catch (e) { /* ignore */ }
    silentFail = navigator.onLine ? 'signin' : 'offline';
    return false;
  }

  // 1.4.0: signs out this device only. The browser no longer withdraws the access at Google (oauth2.revoke): that took
  // WorshipLink's access away from every computer and phone signed in to the church's account, not just this one.
  async function signOut() {
    const d = desktop();
    if (d) { try { await d.googleSignOut(); } catch (e) { /* ignore */ } }
    forgetToken(); ids = null; email = '';
    Object.values(index).forEach(m => m.clear());
  }

  /* ---------- 1.5.0: the library on Cloudflare (the website's own database; no Google) ----------
     cloud = { site, token }: the website's address and this device's key (from the church password). Without a key
     the library is read-only (or closed, as the desktop app's Settings say). Files are saved in pieces of 1.9 MB. */
  let cloud = null, crev = {}, crevs = null, crevsAt = 0; const CMAX = 20 * 1048576;   // (1.0.0: 20 MB as Windows counts it; app.js and _worker.js have the same)
  // 0.0.1: where the library is, for messages (they said Google Drive on Cloudflare too)
  const place = () => (cloud ? 'Cloudflare' : 'Google Drive');
  // Cloudflare's free plan answers 100,000 requests a day: a sync that finds nothing new costs one request (revs)
  async function cloudRevs() {
    if (!crevs || Date.now() - crevsAt > 3000) { const r = await capi('revs'); canBulk(r); crevs = r.revs || {}; crevsAt = Date.now(); }
    return crevs;
  }
  const CPART = 1900000;
  class CloudError extends Error { constructor(m, status, more) { super(m); this.name = 'CloudError'; this.status = status; Object.assign(this, more || {}); } }
  function setCloud(c) {
    cloud = c && c.site ? { site: String(c.site).replace(/\/+$/, ''), token: c.token || '' } : null;
    crev = {}; crevs = null; ids = null; cbulk = 0; csize.clear(); email = cloud ? cloud.site.replace(/^https?:\/\//, '') : email;
    Object.values(index).forEach(m => m.clear());
  }
  const siteUrl = s => { s = String(s || '').trim().replace(/\/+$/, ''); if (!s) return ''; return /^https?:\/\//i.test(s) ? s : 'https://' + s; };
  async function cfetch(site, path, opts, token, raw) {
    if (!navigator.onLine) throw new OfflineError('No internet connection');
    const ctl = new AbortController(), limit = TIME_LIMIT + sizeOf(opts && opts.body) / 50;
    const timer = setTimeout(() => ctl.abort(), limit);
    let res;
    try {
      res = await fetch(site + '/api/' + path, { method: (opts && opts.method) || 'GET', body: opts && opts.body, cache: 'no-store', signal: ctl.signal,
        headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}), ...((opts && opts.json) ? { 'Content-Type': 'application/json' } : {}) } });
      if (raw && res.ok) return new Uint8Array(await res.arrayBuffer());
      const text = await res.text();
      let j = null; try { j = JSON.parse(text); } catch (e) { /* not JSON: not a WorshipLink library */ }
      if (!res.ok || !j) {
        const msg = j && j.error ? j.error : res.status === 404 || !j ? 'No WorshipLink library at this address' : 'Cloudflare: ' + res.status;
        if (res.status === 401) throw new AuthError(msg);
        throw new CloudError(msg, res.status, j || {});
      }
      return j;
    } catch (e) {
      if (e.name === 'AuthError' || e.name === 'CloudError') throw e;
      throw new OfflineError(ctl.signal.aborted ? 'Cloudflare did not answer' : 'Cloudflare can’t be reached');
    } finally { clearTimeout(timer); }
  }
  const capi = (path, opts, raw) => {
    if (localOnly) throw new OfflineError();
    return cfetch(cloud.site, path, opts, cloud.token, raw);
  };
  const cjson = (path, obj) => capi(path, { method: 'POST', body: JSON.stringify(obj || {}), json: true });
  // 1.0.1: small one-piece files asked for at about the same moment are read in one request, up to 40 at a time, when
  // the website says it can (its list and revs answers carry "bulk": a 1.0.0 website doesn't, and is read file by file
  // as before). A new phone's first look at 400 songs was 400 requests; it is about a dozen.
  let cbulk = 0, cq = [], cqTimer = 0; const csize = new Map(), CB_FILE = 131072, CB_BYTES = 786432;
  const canBulk = r => { if (r && r.bulk !== undefined) cbulk = Math.max(0, Math.min(60, Math.floor(+r.bulk) || 0)); };
  function cdownload(id) {
    const [blob, n] = String(id).split('.'), size = csize.get(blob);
    if (!cbulk || (+n || 1) !== 1 || !(size > 0) || size > CB_FILE) return cdownloadOne(id);
    return new Promise((resolve, reject) => {
      cq.push({ id, blob, size, resolve, reject });
      if (cq.length >= cbulk) { clearTimeout(cqTimer); cqTimer = 0; cflush(); }
      else if (!cqTimer) cqTimer = setTimeout(() => { cqTimer = 0; cflush(); }, 8);
    });
  }
  function cflush() {
    while (cq.length) {
      const batch = []; let bytes = 0;
      while (cq.length && batch.length < Math.max(2, cbulk) && (!batch.length || bytes + cq[0].size <= CB_BYTES)) { bytes += cq[0].size; batch.push(cq.shift()); }
      cbatch(batch);
    }
  }
  async function cbatch(batch) {
    const alone = w => cdownloadOne(w.id).then(w.resolve, w.reject);
    const blobs = [...new Set(batch.map(w => w.blob))];
    if (blobs.length < 2 || !cbulk) { batch.forEach(alone); return; }
    const got = new Map();
    try {
      const buf = await capi('files?blobs=' + blobs.join(','), null, true);
      const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
      for (let o = 0; o < buf.length;) {
        const k = buf[o++]; if (o + k + 4 > buf.length) throw new Error('cut short');
        const name = String.fromCharCode.apply(null, buf.subarray(o, o + k)); o += k;
        const len = view.getUint32(o); o += 4; if (o + len > buf.length) throw new Error('cut short');
        got.set(name, buf.slice(o, o + len)); o += len;
      }
    } catch (e) {
      if (e.name === 'AuthError' || e.name === 'OfflineError') { batch.forEach(w => w.reject(e)); return; }
      cbulk = 0; got.clear();   // this website can't after all: file by file from here on
    }
    const given = new Set();
    for (const w of batch) {
      const b = got.get(w.blob);
      if (!b || b.length !== w.size) alone(w);   // not in the answer (gone, or not a small one-piece file): asked for by itself, which says why
      else { w.resolve(given.has(w.blob) ? b.slice() : b); given.add(w.blob); }
    }
  }
  async function cdownloadOne(id) {
    const [blob, n] = String(id).split('.');
    const bufs = [];
    for (let i = 0; i < (+n || 1); i++) bufs.push(await capi(`file?blob=${blob}&i=${i}`, null, true));
    if (bufs.length === 1) return bufs[0];
    const out = new Uint8Array(bufs.reduce((a, b) => a + b.length, 0)); let o = 0;
    for (const b of bufs) { out.set(b, o); o += b.length; }
    return out;
  }
  // bytes (Uint8Array or Blob) into the library: one request, or pieces then one to finish; onPart(done, total) after each
  async function cput(target, key, name, data, onPart) {
    const size = sizeOf(data), base = `put?dir=${encodeURIComponent(key)}&name=${encodeURIComponent(name)}`;
    if (size > CMAX) throw new CloudError(`${name.replace(/^c[a-z0-9]+-v[a-z0-9]+-/i, '')} is ${(size / 1048576).toFixed(size < CMAX + 52429 ? 2 : 1)} MB: on Cloudflare a file can be up to ${CMAX / 1048576} MB`, 413, { tooBig: true });
    const send = (path, body) => cfetch(target.site, path, { method: 'POST', body }, target.token);
    if (size <= CPART) { const r = await send(base, data); if (onPart) onPart(size, size); return r; }
    const blob = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    const n = Math.ceil(size / CPART);
    for (let i = 0; i < n; i++) {
      const piece = data.slice(i * CPART, Math.min(size, (i + 1) * CPART));
      await send(`part?blob=${blob}&i=${i}`, piece);
      if (onPart) onPart(Math.min(size, (i + 1) * CPART), size);
    }
    return send(`${base}&blob=${blob}&parts=${n}&size=${size}`);
  }
  async function cupload(key, name, data, onPart) {
    const r = await cput(cloud, key, name, data, onPart);
    const e = { id: r.id, mtime: r.mtime, size: r.size };
    index[key].set(name, e); noteMine(key, name, e);
    return e;
  }
  // For the setup and joining dialogs, and Settings: these take the address given
  const cloudHello = (site, token) => cfetch(siteUrl(site), 'hello', null, token);
  async function cloudJoin(site, password, dev, first) {
    const r = await cfetch(siteUrl(site), first ? 'setup' : 'login', { method: 'POST', body: JSON.stringify({ password, device: dev }), json: true });
    return { site: siteUrl(site), token: r.token, device: r.device };
  }
  const cloudDevices = () => capi('devices');
  const cloudRemoveDevice = id => cjson('remove-device', { id });
  const cloudMode = mode => cjson('mode', { mode });
  const cloudPassword = password => cjson('password', { password });
  async function cloudLogout() { try { if (cloud && cloud.token) await cjson('logout'); } catch (e) { /* signed out here anyway */ } if (cloud) cloud.token = ''; }
  // 1.5.0: Move to Cloudflare: every file of the library as it is now (Google Drive) into the Cloudflare library `target`
  async function copyToCloud(target, progress) {
    const todo = [], big = [];   // big: videos over 20 MB, left out (named in the message at the end)
    for (const key of Object.keys(WANT)) { const map = await listDir(key); for (const [name, e] of map) if (WANT[key].test(name)) (e.size > CMAX ? big : todo).push([key, name, e]); }
    const total = todo.length, totalBytes = todo.reduce((a, t) => a + (t[2].size || 0), 0);
    let done = 0, bytes = 0;
    if (progress) progress({ done, total, bytes, totalBytes });
    await pool(todo, 3, async ([key, name, e]) => {
      const data = isVideo(name) ? await fetchBlob(key, name, e) : await fetchBytes(key, name, e);
      await cput(target, key, name, data);
      done++; bytes += e.size || 0;
      if (progress) progress({ done, total, bytes, totalBytes });
    });
    return { copied: done, big: big.map(t => t[1]) };
  }

  /* ---------- REST ---------- */
  // 17.7.3: every request has a time limit. A request that never answered (a dropped connection the computer had
  // not noticed) used to stop the schedule sync until the app was restarted, and made New wait. `cache: 'no-store'`:
  // the browser's cache made identical requests queue 20 s behind one that hung.
  const TIME_LIMIT = 20000;
  const sizeOf = b => (!b ? 0 : b.size || b.byteLength || b.length || 0);
  async function api(method, url, body, headers, raw) {
    if (localOnly) throw new OfflineError();
    if (!hasToken() && !(await refreshDesktop())) throw new AuthError();
    if (!navigator.onLine) throw new OfflineError();
    let refreshed = false;
    for (let attempt = 0; ; attempt++) {
      let res;
      const ctl = new AbortController(), limit = TIME_LIMIT + sizeOf(body) / 50;   // uploads: at least 50 KB/s
      const timer = setTimeout(() => ctl.abort(), limit);
      try { res = await fetch(url, { method, body, cache: 'no-store', signal: ctl.signal, headers: { Authorization: 'Bearer ' + token, ...(headers || {}) } }); }
      catch (e) {
        clearTimeout(timer);
        if (ctl.signal.aborted && attempt < 1 && method === 'GET') continue;   // once more, on a new request
        throw new OfflineError(ctl.signal.aborted ? 'Google Drive did not answer' : undefined);
      }
      if (raw) clearTimeout(timer);   // a download's body may take long (videos)
      else res = await within(res, timer, ctl);
      if (res.status === 599) throw new OfflineError();   // the desktop app could not reach Google
      if (res.status === 401) {
        if (!refreshed && await refreshDesktop(true)) { refreshed = true; continue; }
        forgetToken(); throw new AuthError('The Google sign-in has expired');
      }
      // Rate limits (many devices on one account): wait and retry with exponential backoff.
      let retry = res.status === 429 || res.status >= 500, full = false;
      if (res.status === 403) {
        try { const why = await res.clone().text(); full = /storageQuotaExceeded|storage quota/i.test(why); retry = !full && /rate ?limit|quota/i.test(why); } catch (e) { /* ignore */ }
      }
      // 17.7.6: Google Drive full — waiting doesn't help (it was retried for a minute as if it were a rate limit)
      if (full) { const err = new Error('Google Drive is full: make room in the church’s Google account (drive.google.com → Storage). The change is kept on this device and saved once there is room'); err.status = 403; err.full = true; throw err; }
      if (retry && attempt < 6) { await new Promise(r => setTimeout(r, Math.min(32000, 1000 * Math.pow(2, attempt)) + Math.random() * 1000)); continue; }
      if (!res.ok && !(raw === 'resume' && res.status === 308)) {
        let msg = res.status + ' ' + res.statusText;
        try { const j = await res.json(); if (j.error && j.error.message) msg = j.error.message; } catch (e) { /* ignore */ }
        const err = new Error('Google Drive: ' + msg); err.status = res.status; throw err;
      }
      if (raw) return res;
      if (res.status === 204) return null;
      return res.json();
    }
  }
  // The JSON of an answer, read under the same time limit.
  async function within(res, timer, ctl) {
    try { const text = await res.text(); return new Response(res.status === 204 || res.status === 304 ? null : text, { status: res.status, statusText: res.statusText, headers: res.headers }); }
    catch (e) { throw new OfflineError(ctl.signal.aborted ? 'Google Drive did not answer' : undefined); }
    finally { clearTimeout(timer); }
  }
  async function refreshDesktop(force) {
    const d = desktop();
    if (!d) return false;
    try { const r = await d.googleToken({ force: !!force }); if (r && r.token) { setToken(r.token, r.exp); return true; } } catch (e) { /* ignore */ }
    return false;
  }
  const q = s => encodeURIComponent(s);
  const qs = s => String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'");

  async function findOrCreateFolder(name, parent) {
    const query = `name='${qs(name)}' and mimeType='${FOLDER}' and trashed=false and '${parent}' in parents`;
    const r = await api('GET', `${API}/files?q=${q(query)}&fields=files(id,name)&orderBy=createdTime&spaces=drive`);
    if (r.files.length) return r.files[0].id;
    // 17.7.6: never make a new, empty folder while the old one is in the bin (it would look as if everything was gone,
    // and what is saved meanwhile would end up apart from the rest once the old folder is restored)
    const binned = `name='${qs(name)}' and mimeType='${FOLDER}' and trashed=true and '${parent}' in parents`;
    const t = await api('GET', `${API}/files?q=${q(binned)}&fields=files(id)&spaces=drive`);
    if (t.files.length) throw new LibraryGoneError(binMessage(name));
    const c = await api('POST', `${API}/files?fields=id`, JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }), { 'Content-Type': 'application/json' });
    return c.id;
  }
  const binMessage = name => `The “${name}” folder${name === rootName ? '' : ` (in ${rootName})`} is in the Google Drive bin`;
  // The library folder "WorshipLink", or a new one. A WorshipLink folder in the bin stops here (read-only with a message)
  // rather than a new, empty folder being made (17.7.6).
  async function findRoot() {
    for (const name of ROOT_NAMES) {
      const live = `name='${qs(name)}' and mimeType='${FOLDER}' and trashed=false and 'root' in parents`;
      const r = await api('GET', `${API}/files?q=${q(live)}&fields=files(id,name)&orderBy=createdTime&spaces=drive`);
      if (r.files.length) { rootName = name; return r.files[0].id; }
      const binned = `name='${qs(name)}' and mimeType='${FOLDER}' and trashed=true and 'root' in parents`;
      const t = await api('GET', `${API}/files?q=${q(binned)}&fields=files(id)&spaces=drive`);
      if (t.files.length) { rootName = name; throw new LibraryGoneError(binMessage(name)); }
    }
    const c = await api('POST', `${API}/files?fields=id`, JSON.stringify({ name: ROOT_NAMES[0], mimeType: FOLDER, parents: ['root'] }), { 'Content-Type': 'application/json' });
    rootName = ROOT_NAMES[0];
    return c.id;
  }
  // 17.7.6: before listing, check (at most every 30 s) that the folders are still there and not in the bin. Without
  // this, a folder put in the bin looked like a library whose files had all been deleted: every device emptied its
  // copy (and the desktop app its library folder).
  let verifiedAt = 0;
  async function verifyFolders(d) {
    if (cloud) return;
    if (Date.now() - verifiedAt < 30000) return;
    let root;
    try { root = await api('GET', `${API}/files/${d.root}?fields=id,trashed`); }
    catch (e) { if (e.status === 404) { throw new LibraryGoneError(`The “${rootName}” folder is no longer in Google Drive (deleted, or not shared with this account any more)`); } throw e; }
    if (root && root.trashed) throw new LibraryGoneError(binMessage(rootName));
    const r = await api('GET', `${API}/files?q=${q(`'${d.root}' in parents and mimeType='${FOLDER}'`)}&fields=files(id,name,trashed)&pageSize=200&spaces=drive`);
    const gone = Object.keys(DIRS).filter(k => { const f = r.files.find(x => x.id === d[k]); return !f || f.trashed; });
    if (gone.length) {
      if (gone.some(k => r.files.find(x => x.id === d[k]))) throw new LibraryGoneError(binMessage(DIRS[gone[0]]));
      // moved or deleted for good: stay read-only here (a restart looks the folders up again, and makes a missing one anew)
      throw new LibraryGoneError(`The “${DIRS[gone[0]]}” folder is missing from “${rootName}” in Google Drive`);
    }
    verifiedAt = Date.now();
  }
  async function ensureFolders() {
    if (ids) return ids;
    if (cloud) { ids = { root: 'root' }; Object.keys(DIRS).forEach(k => { ids[k] = k; }); return ids; }   // 1.5.0: no folders to find
    const root = await findRoot();
    const sub = await Promise.all(Object.values(DIRS).map(n => findOrCreateFolder(n, root)));
    ids = { root };
    Object.keys(DIRS).forEach((k, i) => { ids[k] = sub[i]; });
    return ids;
  }
  // 1.0.2: a list of files asked for before this device saved or deleted something, and answered after, is older than what
  // the device knows. Taken as it came, a presentation or picture just saved vanished from the screen (or went back to how
  // it was) until the next check, up to a minute later. So what was saved or deleted here since a list was asked for is
  // put on top of it.
  const mine = {};   // folder → Map(name → { at, e: the file's entry, or null: deleted, id: of the one deleted })
  function noteMine(key, name, e, id) { (mine[key] = mine[key] || new Map()).set(name, { at: performance.now(), e: e || null, id: id || '' }); }
  function withMine(key, map, since) {
    for (const [name, c] of mine[key] || []) {
      if (c.at < since) { if (since - c.at > 300000) mine[key].delete(name); continue; }
      const has = map.get(name);
      if (!c.e) { if (has && has.id === c.id) map.delete(name); }
      else if (!has || has.mtime <= c.e.mtime) map.set(name, c.e);   // (saved again on another device meanwhile: that one is newer)
    }
    return map;
  }
  async function listDir(key) {
    if (localOnly) { index[key] = CMLocal.listing(key); return index[key]; }
    let since = performance.now();
    if (cloud) {   // 1.5.0: one request tells which folders changed (shared by a whole sync); only those are listed again
      const known = crev[key] !== undefined && index[key];
      if (known && ((await cloudRevs())[key] || 0) === crev[key]) return index[key];
      since = performance.now();
      const r = await capi(`list?dir=${key}` + (known ? `&since=${crev[key]}` : ''));
      canBulk(r);
      if (!r.same) {
        const map = new Map();
        for (const f of r.files) { map.set(f.name, { id: f.blob + '.' + f.parts, mtime: f.mtime, size: f.size }); if (+f.parts === 1) csize.set(f.blob, f.size); }
        index[key] = withMine(key, map, since);
      }
      crev[key] = r.rev;
      if (PC()) await PC().prune(key, index[key]);
      return index[key];
    }
    const d = await ensureFolders();
    await verifyFolders(d);
    const map = new Map();
    let page = '';
    do {
      const query = `'${d[key]}' in parents and trashed=false and mimeType!='${FOLDER}'`;
      const r = await api('GET', `${API}/files?q=${q(query)}&pageSize=1000&fields=nextPageToken,files(id,name,modifiedTime,size)&spaces=drive` + (page ? '&pageToken=' + q(page) : ''));
      for (const f of r.files) {
        const e = { id: f.id, mtime: Date.parse(f.modifiedTime), size: Number(f.size || 0) };
        const old = map.get(f.name);
        if (!old || e.mtime > old.mtime) map.set(f.name, e);   // two files with one name: the newest wins
      }
      page = r.nextPageToken || '';
    } while (page);
    // 17.7.6: files have disappeared since the last listing: check the folders now (not only every 30 s) before this
    // device (and the library folder on this computer) treats them as deleted
    withMine(key, map, since);
    const before = index[key];
    if (before && before.size && [...before.keys()].some(n => !map.has(n))) { verifiedAt = 0; await verifyFolders(d); }
    index[key] = map;
    if (PC()) await PC().prune(key, map);
    return map;
  }
  async function download(id) {
    if (cloud) return cdownload(id);
    const res = await api('GET', `${API}/files/${id}?alt=media`, undefined, undefined, true);
    return new Uint8Array(await res.arrayBuffer());
  }
  // 17.7.3: small files (schedules, templates, presentations, songs, settings) are read under a time limit too
  async function downloadSmall(id) {
    if (cloud) return cdownload(id);
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), TIME_LIMIT);
    try {
      if (!hasToken() && !(await refreshDesktop())) throw new AuthError();
      let res = await fetch(`${API}/files/${id}?alt=media`, { cache: 'no-store', signal: ctl.signal, headers: { Authorization: 'Bearer ' + token } });
      if (res.status === 401 && await refreshDesktop(true)) res = await fetch(`${API}/files/${id}?alt=media`, { cache: 'no-store', signal: ctl.signal, headers: { Authorization: 'Bearer ' + token } });
      if (!res.ok) { clearTimeout(timer); return download(id); }   // errors and retries: the usual way
      return new Uint8Array(await res.arrayBuffer());
    } catch (e) {
      if (e.name === 'AuthError') throw e;
      throw new OfflineError(ctl.signal.aborted ? 'Google Drive did not answer' : undefined);
    } finally { clearTimeout(timer); }
  }

  /* ---------- The library folder on this computer (js/localdir.js): Google Drive → folder, one way ---------- */
  let localOnly = false;   // reading the library from the folder only (no Google: signed out, or no internet)
  // 1.0.0: Offline mode (desktop app). The folder on this computer is the library: read from it and saved to it,
  // never to Google Drive. Switching back to Online wipes what was changed (app.js goOnline, CMLocal.wipeOffline).
  let offline = false;
  const PC = () => (window.CMLocal && CMLocal.connected) ? CMLocal : null;
  // A file's content: from the folder when it has exactly this version, otherwise downloaded (and kept there).
  async function fetchBytes(key, name, e) {
    const pc = PC();
    if (pc) { const b = await pc.get(key, name, e); if (b) return b; }
    if (localOnly) throw new OfflineError();
    const bytes = await (e.size && e.size < 4e6 ? downloadSmall(e.id) : download(e.id));
    if (pc) await pc.put(key, name, e, bytes);
    return bytes;
  }
  async function fetchBlob(key, name, e) {
    const pc = PC();
    if (pc) { const b = await pc.get(key, name, e, true); if (b) return b; }
    if (localOnly) throw new OfflineError();
    const blob = cloud ? new Blob([await cdownload(e.id)]) : await (await api('GET', `${API}/files/${e.id}?alt=media`, undefined, undefined, true)).blob();
    if (pc) await pc.put(key, name, e, blob);
    return blob;
  }
  function setLocalOnly(on) { localOnly = !!on || offline; Object.values(index).forEach(m => m.clear()); }
  function setOffline(on) { offline = !!on; localOnly = offline; Object.values(index).forEach(m => m.clear()); }
  // Offline mode: a file saved into the folder (a new version: CMLocal gives it an 'offline:' id).
  async function saveLocal(key, name, data, keepId) {
    if (!PC()) throw new Error('The library folder on this computer can’t be used (Settings → Data)');
    const e = await PC().write(key, name, data, keepId);
    index[key].set(name, e);
    return e;
  }
  // 1.0.0: before switching back to Online — does Google Drive answer, and is the library folder there? Lists nothing,
  // so nothing in the folder on this computer is touched.
  async function check() {
    if (offline) throw new Error('Offline mode is on');
    if (cloud) { const h = await capi('hello'); if (!h.db) throw new Error('no library database is linked to the website yet'); return true; }
    const d = await ensureFolders();
    verifiedAt = 0;
    await verifyFolders(d);
    return true;
  }
  // 1.0.0 (public): is the library in Google Drive still empty (a new setup)? One small query, and nothing on this
  // computer is touched (listDir would also tidy the library folder to match Drive).
  async function isEmpty() {
    if (offline) throw new Error('Offline mode is on');
    if (cloud) return !(await capi('hello')).files;
    const d = await ensureFolders();
    const parents = Object.keys(DIRS).map(k => `'${d[k]}' in parents`).join(' or ');
    const r = await api('GET', `${API}/files?q=${q(`(${parents}) and trashed=false and mimeType!='${FOLDER}'`)}&pageSize=1&fields=files(id)&spaces=drive`);
    return !r.files.length;
  }
  // Put every file of the Drive library that the folder doesn't have yet into it (in the background, once per
  // folder). `opts.localCopy(key, name, e)` can give a Blob this device already has (videos), instead of downloading.
  const WANT = { songs: /\.txt$/i, bibles: /\.xml(\.gz)?$/i, backgrounds: /\.(jpe?g|png|webp|gif|mp4|m4v|webm|mov)$/i, custom: /\.json$/i,
                 schedules: /\.json$/i, templates: /\.json$/i, reports: /\.json$/i, videos: /./, root: /^settings\.json$/i };
  const isVideo = n => /\.(mp4|m4v|webm|mov)$/i.test(n);
  async function fillLocal(opts) {
    const pc = PC();
    if (!pc || localOnly) return { added: 0, total: 0 };
    const todo = [];
    for (const key of Object.keys(WANT)) {
      const map = await listDir(key);
      for (const [name, e] of map) if (WANT[key].test(name) && !(await pc.has(key, name, e))) todo.push([key, name, e]);
    }
    let added = 0, bytes = 0;
    const totalBytes = todo.reduce((a, t) => a + (t[2].size || 0), 0);   // 1.5.0: the progress card shows MB too
    if (todo.length && opts && opts.progress) opts.progress(0, todo.length, 0, totalBytes);
    const one = async ([key, name, e]) => {
      if (!PC()) return;
      const own = opts && opts.localCopy ? await opts.localCopy(key, name, e) : null;
      if (own && own.size === e.size) await pc.put(key, name, e, own);
      else if (isVideo(name)) await fetchBlob(key, name, e);
      else await fetchBytes(key, name, e);
      added++; bytes += e.size || 0;
      if (opts && opts.progress) opts.progress(added, todo.length, bytes, totalBytes);
    };
    await pool(todo.filter(t => !isVideo(t[1])), 6, one);
    await pool(todo.filter(t => isVideo(t[1])), 1, one);   // videos one at a time
    await pc.saveIndex();
    return { added, total: todo.length };
  }
  async function upload(key, name, data, mime) {
    if (offline) return saveLocal(key, name, typeof data === 'string' ? new TextEncoder().encode(data) : data);
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    if (cloud) { const e = await cupload(key, name, bytes); if (PC()) await PC().put(key, name, e, bytes); return e; }
    const d = await ensureFolders();
    const existing = index[key].get(name);
    const fields = 'fields=id,modifiedTime,size';
    let r;
    if (bytes.length < 4.5 * 1048576) {
      if (existing) r = await api('PATCH', `${UP}/files/${existing.id}?uploadType=media&${fields}`, bytes, { 'Content-Type': mime });
      else {
        const boundary = 'cm' + Math.random().toString(36).slice(2);
        const meta = JSON.stringify({ name, parents: [d[key]], mimeType: mime });
        const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`, bytes, `\r\n--${boundary}--`]);
        r = await api('POST', `${UP}/files?uploadType=multipart&${fields}`, body, { 'Content-Type': `multipart/related; boundary=${boundary}` });
      }
    } else {
      const meta = existing ? '{}' : JSON.stringify({ name, parents: [d[key]], mimeType: mime });
      const start = await api(existing ? 'PATCH' : 'POST', `${UP}/files${existing ? '/' + existing.id : ''}?uploadType=resumable&${fields}`, meta,
        { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime }, true);
      const loc = start.headers.get('Location');
      if (!loc) throw new Error('Google Drive did not accept the upload');
      r = await api('PUT', loc, bytes, { 'Content-Type': mime });
    }
    const e = { id: r.id, mtime: Date.parse(r.modifiedTime), size: Number(r.size || bytes.length) };
    index[key].set(name, e); noteMine(key, name, e);
    if (PC()) await PC().put(key, name, e, bytes);
    return e;
  }
  async function trash(key, name) {
    if (!index[key].size) await listDir(key);
    const e = index[key].get(name);
    if (!e) return;
    if (offline) {   // deleted from the folder only (Google Drive still has it: it comes back when switching to Online)
      if (!PC()) throw new Error('The library folder on this computer can’t be used (Settings → Data)');
      await PC().drop(key, name);
      index[key].delete(name);
      return;
    }
    if (cloud) await cjson('trash', { dir: key, name });
    else await api('PATCH', `${API}/files/${e.id}?fields=id`, JSON.stringify({ trashed: true }), { 'Content-Type': 'application/json' });
    index[key].delete(name); noteMine(key, name, null, e.id);
    if (PC()) await PC().drop(key, name);
  }
  async function pool(items, n, fn) {
    let i = 0;
    await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; await fn(items[k], k); } }));
  }
  async function gzip(bytes) {
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
  }
  async function gunzip(bytes) {
    if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
    return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  }

  /* ---------- Songs ---------- */
  const songId = name => 'f:' + name.toLowerCase();
  let progress = null;
  function onProgress(fn) { progress = fn; }
  // 1.0.0: downloads counted for the sync status (the library button, the desktop app's loading screen)
  let status = null;
  function onStatus(fn) { status = fn; }
  const tell = (what, done, total) => { if (status && total) { try { status(what, done, total); } catch (e) { /* ignore */ } } };

  async function readSongs(cache) {
    const list = await listDir('songs');
    const songs = [], newCache = new Map(), todo = [];
    for (const [name, e] of list) {
      if (!/\.txt$/i.test(name)) continue;
      const c = cache && cache.get(name);
      if (c && c.mtime === e.mtime) { newCache.set(name, c); songs.push(c.song); } else todo.push([name, e]);
    }
    let done = 0;
    tell('songs', 0, todo.length);
    await pool(todo, cloud && cbulk ? cbulk : 8, async ([name, e]) => {   // (1.0.1: Cloudflare gives 40 songs in one answer)
      const song = CMSongs.fromFile(name, CMZip.decodeText(await fetchBytes('songs', name, e)));
      song.id = songId(name); song.file = name; song.mtime = e.mtime;
      newCache.set(name, { mtime: e.mtime, size: e.size, song });
      songs.push(song);
      done++;
      tell('songs', done, todo.length);
      if (progress && todo.length > 20 && done % 25 === 0) progress(`Downloading songs from ${place()}… ${done}/${todo.length}`);
    });
    return { songs: songs.filter(s => s.sections.length), cache: newCache, missing: [] };
  }
  async function writeSong(song, used) {
    if (!index.songs.size) await listDir('songs');
    let name = CMSongs.toFilename(song);
    const own = song.file;
    const clash = n => n !== own && (index.songs.has(n) || !!(used && used.has(n.toLowerCase())));
    if (clash(name)) { let n = 2; const base = name.replace(/\.txt$/i, ''); while (clash(name)) name = `${base} (${n++}).txt`; }
    const e = await upload('songs', name, CMSongs.toText(song, name), 'text/plain');
    if (own && own !== name) await trash('songs', own);
    return { ...song, id: songId(name), file: name, mtime: e.mtime };
  }
  async function deleteSong(song) { if (song.file) await trash('songs', song.file); }
  async function songChangedOnDisk(song) {
    if (!index.songs.size) await listDir('songs');
    const e = index.songs.get(song.file);
    if (!e || !song.mtime || offline) return false;   // Offline mode: no other device changes this computer's copy
    if (cloud) { const now = (await listDir('songs')).get(song.file); return !!now && now.mtime > song.mtime + 1500; }
    const r = await api('GET', `${API}/files/${e.id}?fields=modifiedTime,trashed`);
    return !r.trashed && Date.parse(r.modifiedTime) > song.mtime + 1500;
  }

  /* ---------- Bibles ---------- */
  async function readBibles(cache) {
    const list = await listDir('bibles');
    const out = [], newCache = new Map(), errors = [];
    const fresh = ([name, e]) => { const c = cache && cache.get(name); return c && (c.mtime === e.mtime || (c.size === e.size && e.size > 0)); };
    const toGet = [...list].filter(([name]) => /\.xml(\.gz)?$/i.test(name)).filter(x => !fresh(x)).length;
    let got = 0;
    tell('bibles', 0, toGet);
    for (const [name, e] of list) {
      if (!/\.xml(\.gz)?$/i.test(name)) continue;
      const c = cache && cache.get(name);
      let bible;
      if (c && (c.mtime === e.mtime || (c.size === e.size && e.size > 0))) bible = c.bible;
      else {
        tell('bibles', got++, toGet);
        if (progress) progress(`Downloading ${name.replace(/\.xml(\.gz)?$/i, '')} from ${place()}…`);
        try { bible = CMBible.parseBibleXml(await gunzip(await fetchBytes('bibles', name, e)), name.replace(/\.gz$/i, '')); }
        catch (err) { if (err.name === 'OfflineError' || err.name === 'AuthError') throw err; errors.push(`${name}: ${err.message}`); continue; }
      }
      bible.file = name;
      out.push(bible);
      newCache.set(name, { mtime: e.mtime, size: e.size, bible });
    }
    tell('bibles', toGet, toGet);
    return { bibles: out, cache: newCache, errors };
  }
  // Stored gzip-compressed; returns the file name actually written.
  async function writeBible(name, bytes) {
    if (!index.bibles.size) await listDir('bibles');
    if (typeof bytes === 'string') bytes = new TextEncoder().encode(bytes);
    const gzName = name.replace(/\.xml(\.gz)?$/i, '') + '.xml.gz';
    await upload('bibles', gzName, (bytes[0] === 0x1f && bytes[1] === 0x8b) ? bytes : await gzip(bytes), 'application/gzip');
    return gzName;
  }
  async function deleteBible(name) { await trash('bibles', name); }

  /* ---------- Schedules ---------- */
  async function listSchedules() {
    const list = await listDir('schedules');
    return [...list].filter(([n]) => /\.json$/i.test(n)).map(([name, e]) => ({ name, mtime: e.mtime, id: e.id })).sort((a, b) => b.mtime - a.mtime);
  }
  // 17.7.6: a file in Drive that isn't readable JSON (damaged, or something else saved under that name): a plain message
  function parseFile(bytes, name) {
    try { return JSON.parse(CMZip.decodeText(bytes)); }
    catch (e) { throw new Error(`“${name.replace(/\.json$/i, '')}” in ${place()} is damaged and can't be read (it isn't a file this app saved)`); }
  }
  async function readSchedule(name) {
    if (!index.schedules.has(name)) await listDir('schedules');
    const e = index.schedules.get(name);
    if (!e) throw new Error('Schedule not found');
    return parseFile(await fetchBytes('schedules', name, e), name);
  }
  async function writeSchedule(name, data) {
    if (!index.schedules.size) await listDir('schedules');
    return upload('schedules', name, JSON.stringify(data, null, 1), 'application/json');   // { id, mtime, size }
  }
  async function deleteSchedule(name) { await trash('schedules', name); }
  // Renames in place (same file, same id), so other devices that have it open can follow it.
  async function renameSchedule(oldName, newName) {
    if (!index.schedules.has(oldName)) await listDir('schedules');
    const e = index.schedules.get(oldName);
    if (!e) throw new Error('Schedule not found');
    if (index.schedules.has(newName)) throw new Error('A schedule with that name already exists');
    if (offline) {   // the same file under its new name (same id, so the open schedule is still found)
      const ne = await saveLocal('schedules', newName, await fetchBytes('schedules', oldName, e), e.id);
      await PC().drop('schedules', oldName);
      index.schedules.delete(oldName);
      return ne.mtime;
    }
    if (cloud) {   // 1.5.0: saved under the new name, the old one to the bin
      const ne = await cupload('schedules', newName, await fetchBytes('schedules', oldName, e));
      await cjson('trash', { dir: 'schedules', name: oldName });
      index.schedules.delete(oldName);
      if (PC()) await PC().drop('schedules', oldName);
      return ne.mtime;
    }
    const r = await api('PATCH', `${API}/files/${e.id}?fields=id,modifiedTime`, JSON.stringify({ name: newName }), { 'Content-Type': 'application/json' });
    index.schedules.delete(oldName);
    const ne = { id: e.id, mtime: Date.parse(r.modifiedTime) || Date.now(), size: e.size };
    index.schedules.set(newName, ne);
    if (PC()) await PC().drop('schedules', oldName);   // comes back under the new name with the next read
    return ne.mtime;
  }

  /* ---------- Schedule templates (17.5): Templates/<name>.json, a schedule to start a new one from ---------- */
  async function listTemplates() {
    const list = await listDir('templates');
    return [...list].filter(([n]) => /\.json$/i.test(n)).map(([name, e]) => ({ name, mtime: e.mtime, id: e.id })).sort((a, b) => a.name.localeCompare(b.name));
  }
  async function readTemplate(name) {
    if (!index.templates.has(name)) await listDir('templates');
    const e = index.templates.get(name);
    if (!e) throw new Error('Template not found');
    return parseFile(await fetchBytes('templates', name, e), name);
  }
  async function writeTemplate(name, data) {
    if (!index.templates.size) await listDir('templates');
    return upload('templates', name, JSON.stringify(data, null, 1), 'application/json');
  }
  async function deleteTemplate(name) { await trash('templates', name); }

  /* ---------- 1.4.3: Reports/: the songs each computer showed on the Main Screen, one small file a month each
     ("Song usage 2026-12 (k3x9q2).json"), put together for the CCLI report ---------- */
  async function listReports() {
    const list = await listDir('reports');
    return [...list].filter(([n]) => /\.json$/i.test(n)).map(([name, e]) => ({ name, mtime: e.mtime }));
  }
  async function readReport(name) {
    if (!index.reports.has(name)) await listDir('reports');
    const e = index.reports.get(name);
    if (!e) throw new Error('Report not found');
    return parseFile(await fetchBytes('reports', name, e), name);
  }
  async function writeReport(name, data) {
    if (!index.reports.size) await listDir('reports');
    return (await upload('reports', name, JSON.stringify(data), 'application/json')).mtime;
  }

  /* ---------- Custom slides (announcements): one JSON file per item, pictures inside as JPEG data URLs ---------- */
  async function listCustom() {
    const list = await listDir('custom');
    return [...list].filter(([n]) => /\.json$/i.test(n)).map(([name, e]) => ({ name, mtime: e.mtime }));
  }
  async function readCustom(name) {
    if (!index.custom.has(name)) await listDir('custom');
    const e = index.custom.get(name);
    if (!e) throw new Error('Custom slides not found');
    return parseFile(await fetchBytes('custom', name, e), name);
  }
  async function writeCustom(name, data) {
    if (!index.custom.size) await listDir('custom');
    return (await upload('custom', name, JSON.stringify(data), 'application/json')).mtime;
  }
  async function deleteCustom(name) { await trash('custom', name); }

  /* ---------- Videos for custom slides: uploaded in 8 MB pieces (progress), downloaded as a Blob ---------- */
  async function listVideos() {
    const list = await listDir('videos');
    return [...list].map(([name, e]) => ({ name, mtime: e.mtime, size: e.size }));
  }
  // dir: 'videos' (presentations) or 'backgrounds' (moving backgrounds)
  async function readVideo(name, dir) {
    const key = dir || 'videos';
    if (!index[key].has(name)) await listDir(key);
    const e = index[key].get(name);
    if (!e) { const err = new Error(`Video not found in ${place()}`); err.missing = true; throw err; }   // 0.0.1: the app names it and says why
    return fetchBlob(key, name, e);
  }
  async function writeVideo(name, blob, onProgress, dir) {
    const key = dir || 'videos';
    if (offline) {
      if (!blob.size) throw new Error('The video file is empty');
      if (!index[key].size) await listDir(key);
      const le = await saveLocal(key, name, blob);
      if (onProgress) onProgress(blob.size, blob.size);
      return le;
    }
    if (cloud) {   // 1.5.0: in pieces of 1.9 MB, with the progress after each
      if (!index[key].size) await listDir(key);
      if (!blob.size) throw new Error('The video file is empty');
      const e = await cupload(key, name, blob, onProgress);
      if (PC()) await PC().put(key, name, e, blob);
      return e;
    }
    const d = await ensureFolders();
    if (!index[key].size) await listDir(key);
    if (!blob.size) throw new Error('The video file is empty');
    const mime = blob.type || 'video/mp4', fields = 'fields=id,modifiedTime,size';
    const start = await api('POST', `${UP}/files?uploadType=resumable&${fields}`, JSON.stringify({ name, parents: [d[key]], mimeType: mime }),
      { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': mime, 'X-Upload-Content-Length': String(blob.size) }, true);
    const loc = start.headers.get('Location');
    if (!loc) throw new Error('Google Drive did not accept the upload');
    const CH = 8 * 1048576;   // a multiple of 256 KB, as Google asks
    let off = 0, r = null;
    while (!r) {
      const end = Math.min(off + CH, blob.size);
      const res = await api('PUT', loc, blob.slice(off, end), { 'Content-Type': mime, 'Content-Range': `bytes ${off}-${end - 1}/${blob.size}` }, 'resume');
      if (res.status === 308) {
        const got = res.headers.get('Range');   // "bytes=0-8388607": what Google has so far
        off = got && /-(\d+)$/.test(got) ? +got.match(/-(\d+)$/)[1] + 1 : end;
      } else { r = await res.json(); off = blob.size; }
      if (onProgress) onProgress(off, blob.size);
    }
    const e = { id: r.id, mtime: Date.parse(r.modifiedTime), size: Number(r.size || blob.size) };
    index[key].set(name, e); noteMine(key, name, e);
    if (PC()) await PC().put(key, name, e, blob);
    return e;
  }
  async function deleteVideo(name) { await trash('videos', name); }

  /* ---------- Backgrounds ---------- */
  async function listBackgrounds() {
    const list = await listDir('backgrounds');
    // pictures, and videos (moving backgrounds: downloaded as a Blob with readVideo(name, 'backgrounds'))
    return [...list].filter(([n]) => /\.(jpe?g|png|webp|gif|mp4|m4v|webm|mov)$/i.test(n))
      .map(([name, e]) => ({ name, mtime: e.mtime, size: e.size, video: /\.(mp4|m4v|webm|mov)$/i.test(name) }));
  }
  async function readBackground(name) {
    if (!index.backgrounds.has(name)) await listDir('backgrounds');
    const e = index.backgrounds.get(name);
    if (!e) throw new Error('Background not found');
    return fetchBytes('backgrounds', name, e);
  }
  async function writeBackground(name, bytes) {
    if (!index.backgrounds.size) await listDir('backgrounds');
    return (await upload('backgrounds', name, bytes, /\.png$/i.test(name) ? 'image/png' : 'image/jpeg')).mtime;
  }
  async function deleteBackground(name) { await trash('backgrounds', name); }

  /* ---------- Shared settings ---------- */
  async function settingsMtime() { const e = (await listDir('root')).get('settings.json'); return e ? e.mtime : 0; }
  async function readSettings() {
    if (!index.root.size) await listDir('root');
    const e = index.root.get('settings.json');
    if (!e) return null;
    try { return JSON.parse(CMZip.decodeText(await fetchBytes('root', 'settings.json', e))); } catch (err) { return null; }
  }
  async function writeSettings(obj) {
    if (!index.root.size) await listDir('root');
    return (await upload('root', 'settings.json', JSON.stringify(obj, null, 1), 'application/json')).mtime;
  }

  // Upload a file as it is (used to copy the old library folder into Google Drive).
  async function writeRaw(key, name, bytes, mime) {
    if (!index[key].size) await listDir(key);
    return (await upload(key, name, bytes, mime)).mtime;
  }

  /* ---------- 1.2.0: the weekly backup ----------
     "WorshipLink Restore" in My Drive: a copy of the whole library folder (settings.json, Songs, Bibles, Backgrounds,
     Custom, Videos, Schedules, Templates) made by Google Drive itself (files.copy: nothing is downloaded or uploaded),
     with backup.json saying when. A new copy is made in "WorshipLink Restore (new)"; only when it is complete does the
     old backup go to the bin and the new one take its name, so a copy cut off half way never replaces a good one.
     restoreBackup() (Settings → Library → Restore…, the word "restore" typed) makes the library the same as the backup:
     what differs or is missing is copied back (dated now, so every device fetches it), what the backup doesn't have
     goes to the Google Drive bin — so even a restore can be undone for 30 days. restoreFromFiles() does the same from
     the desktop app's own backup (Documents ▸ WorshipLink Restore), through the usual saving (Offline mode too). */
  const BACKUP = 'WorshipLink Restore', BACKUP_NEW = 'WorshipLink Restore (new)', BACKUP_INFO = 'backup.json';
  const BACKUP_KEYS = ['root', ...Object.keys(DIRS)];
  const jsonHead = { 'Content-Type': 'application/json' };
  async function rootFolders(name) {
    const query = `name='${qs(name)}' and mimeType='${FOLDER}' and trashed=false and 'root' in parents`;
    return (await api('GET', `${API}/files?q=${q(query)}&fields=files(id,createdTime)&orderBy=createdTime&spaces=drive`)).files;
  }
  async function listIn(folder, folders) {   // name → { id, md5, size } (files), or name → id (folders)
    const map = new Map(); let page = '';
    do {
      const query = `'${folder}' in parents and trashed=false and mimeType${folders ? '=' : '!='}'${FOLDER}'`;
      const r = await api('GET', `${API}/files?q=${q(query)}&pageSize=1000&fields=nextPageToken,files(id,name,md5Checksum,size,modifiedTime)&spaces=drive` + (page ? '&pageToken=' + q(page) : ''));
      for (const f of r.files) {
        const old = map.get(f.name), e = folders ? f.id : { id: f.id, md5: f.md5Checksum || '', size: Number(f.size || 0), mtime: Date.parse(f.modifiedTime) };
        if (!old || folders || e.mtime > old.mtime) map.set(f.name, e);
      }
      page = r.nextPageToken || '';
    } while (page);
    return map;
  }
  const newFolder = async (name, parent) => (await api('POST', `${API}/files?fields=id`, JSON.stringify({ name, mimeType: FOLDER, parents: [parent] }), jsonHead)).id;
  const toBin = id => api('PATCH', `${API}/files/${id}?fields=id`, JSON.stringify({ trashed: true }), jsonHead);
  const copyFile = (id, name, parent, dated) => api('POST', `${API}/files/${id}/copy?fields=id`,
    JSON.stringify(dated ? { name, parents: [parent], modifiedTime: new Date().toISOString() } : { name, parents: [parent] }), jsonHead);
  async function backupInfo() {
    if (localOnly) return null;
    if (cloud) { const r = await capi('backup'); return { made: r.made || 0, files: r.files || 0, by: r.by || '' }; }
    const f = (await rootFolders(BACKUP))[0];
    if (!f) return { made: 0 };
    const e = (await listIn(f.id)).get(BACKUP_INFO);
    if (!e) return { made: 0, files: 0 };
    try { const j = JSON.parse(new TextDecoder().decode(await downloadSmall(e.id))); return { files: 0, ...j, made: Number(j.made) || e.mtime }; }
    catch (err) { if (err.name === 'AuthError' || err.name === 'OfflineError') throw err; return { made: e ? e.mtime : 0, files: 0 }; }
  }
  // 1.5.0: opts.progress({ done, total, bytes, totalBytes }) as each file is copied (every file is listed first, so the
  // total is known); opts.check() throws when the progress card's Cancel was clicked: the copy made so far goes to the
  // bin and the last complete backup is kept.
  async function backupNow(by, opts) {
    if (localOnly) throw new OfflineError();
    const progress = (opts && opts.progress) || (() => {}), check = (opts && opts.check) || (() => {});
    if (cloud) {   // 1.5.0: Cloudflare keeps the list of the files as they are (versions are never changed): quick
      check(); progress({ done: 0, total: 1 });
      const r = await cjson('backup', { by: by || '' });
      progress({ done: 1, total: 1 });
      return { made: r.made, files: r.files, by: by || '' };
    }
    const d = await ensureFolders();
    verifiedAt = 0; await verifyFolders(d);   // never back up a library that is in the bin
    // a copy started by another device less than two hours ago: leave it to that device
    for (const f of await rootFolders(BACKUP_NEW)) {
      if (Date.now() - Date.parse(f.createdTime) < 2 * 3600e3) return { busy: true };
      await toBin(f.id);
    }
    const plan = [];
    for (const k of BACKUP_KEYS) plan.push([k, [...(await listIn(d[k]))]]);
    const total = plan.reduce((a, [, f]) => a + f.length, 0), totalBytes = plan.reduce((a, [, f]) => a + f.reduce((b, [, e]) => b + (e.size || 0), 0), 0);
    let n = 0, bytes = 0;
    progress({ done: 0, total, bytes: 0, totalBytes });
    check();
    const nf = await newFolder(BACKUP_NEW, 'root');
    try {
      for (const [k, files] of plan) {
        check();
        const target = k === 'root' ? nf : await newFolder(DIRS[k], nf);
        await pool(files, 4, async ([name, e]) => { check(); await copyFile(e.id, name, target); n++; bytes += e.size || 0; progress({ done: n, total, bytes, totalBytes }); });
      }
      check();
    } catch (err) {
      if (err && err.name === 'CancelledError') await toBin(nf).catch(() => {});   // stopped: the part made goes to the bin
      throw err;
    }
    const info = { app: 'WorshipLink', made: Date.now(), by: by || '', files: n };
    const boundary = 'cm' + Math.random().toString(36).slice(2);
    const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name: BACKUP_INFO, parents: [nf], mimeType: 'application/json' })}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(info, null, 1)}\r\n--${boundary}--`;
    await api('POST', `${UP}/files?uploadType=multipart&fields=id`, body, { 'Content-Type': `multipart/related; boundary=${boundary}` });
    for (const f of await rootFolders(BACKUP)) await toBin(f.id);
    await api('PATCH', `${API}/files/${nf}?fields=id`, JSON.stringify({ name: BACKUP }), jsonHead);
    return info;
  }
  // 1.5.0: what to put back is worked out first (so the progress card knows how many files and MB), then copied.
  // progress({ done, total, bytes, totalBytes }); a restore can't be stopped halfway (no Cancel).
  async function restoreBackup(progress) {
    if (localOnly) throw new OfflineError();
    if (cloud) {
      if (progress) progress({ done: 0, total: 1 });
      const r = await cjson('restore');
      Object.values(index).forEach(m => m.clear()); crev = {};
      if (progress) progress({ done: 1, total: 1 });
      return { copied: r.copied, binned: r.binned };
    }
    const tell = progress || (() => {});
    const b = (await rootFolders(BACKUP))[0];
    if (!b) throw new Error('There is no backup in Google Drive yet');
    const d = await ensureFolders();
    verifiedAt = 0; await verifyFolders(d);
    const sub = await listIn(b.id, true);
    const copy = [], extra = [];
    for (const k of BACKUP_KEYS) {
      const src = k === 'root' ? b.id : sub.get(DIRS[k]);
      const want = src ? await listIn(src) : new Map();
      if (k === 'root') want.delete(BACKUP_INFO);
      const have = await listIn(d[k]);
      for (const [name, e] of want) {
        const h = have.get(name);
        if (h && h.md5 && h.md5 === e.md5 && h.size === e.size) continue;   // the same already
        copy.push({ k, name, e, h });
      }
      // (1.4.3: Reports is a record of the songs shown, not part of what a restore puts back: nothing is taken out of it)
      if (k !== 'reports') for (const [name, h] of have) if (!want.has(name)) extra.push(h);
    }
    const total = copy.length + extra.length, totalBytes = copy.reduce((a, c) => a + (c.e.size || 0), 0);
    let copied = 0, binned = 0, done = 0, bytes = 0;
    tell({ done, total, bytes, totalBytes });
    try {
      await pool(copy, 4, async c => {
        await copyFile(c.e.id, c.name, d[c.k], true); copied++;
        if (c.h) { await toBin(c.h.id); binned++; }
        done++; bytes += c.e.size || 0; tell({ done, total, bytes, totalBytes });
      });
      for (const h of extra) { await toBin(h.id); binned++; done++; tell({ done, total, bytes, totalBytes }); }
    } finally {
      for (const k of BACKUP_KEYS) index[k].clear();
      verifiedAt = 0;
    }
    return { copied, binned };
  }
  const MIME = n => /\.txt$/i.test(n) ? 'text/plain' : /\.json$/i.test(n) ? 'application/json' : /\.gz$/i.test(n) ? 'application/gzip'
    : /\.xml$/i.test(n) ? 'text/xml' : /\.jpe?g$/i.test(n) ? 'image/jpeg' : /\.png$/i.test(n) ? 'image/png' : /\.webp$/i.test(n) ? 'image/webp'
    : /\.gif$/i.test(n) ? 'image/gif' : /\.(mp4|m4v)$/i.test(n) ? 'video/mp4' : /\.webm$/i.test(n) ? 'video/webm' : /\.mov$/i.test(n) ? 'video/quicktime' : 'application/octet-stream';
  // files: [{ dir: 'Songs' | '' (the library folder itself), name, size }]; read(dir, name) → the bytes
  // 1.5.0: progress({ done, total, bytes, totalBytes }), the files to put back worked out first
  async function restoreFromFiles(files, read, progress) {
    const tell = progress || (() => {});
    const byKey = new Map(BACKUP_KEYS.map(k => [k, new Map()]));
    for (const f of files) {
      const k = f.dir ? Object.keys(DIRS).find(x => DIRS[x] === f.dir) : 'root';
      if (!k || (k === 'root' && f.name !== 'settings.json')) continue;   // READ ME.txt, backup.json, the folder index
      byKey.get(k).set(f.name, f);
    }
    let copied = 0, binned = 0;
    const d = localOnly ? null : await ensureFolders();
    const put = [], gone = [];
    for (const k of BACKUP_KEYS) {
      const want = byKey.get(k), have = await listDir(k);
      const sums = !cloud && d && d[k] && want.size && [...want.values()].some(f => f.md5) ? await listIn(d[k]) : null;   // Drive's md5 of each file
      for (const [name, f] of want) {
        const h = have.get(name), s = sums && sums.get(name);
        if (s && f.md5 && s.md5 === f.md5 && s.size === f.size) continue;   // the same file already: nothing to put back
        if (h && ['videos', 'backgrounds', 'bibles'].includes(k) && h.size === f.size) continue;   // large files of the same size: the same
        put.push([k, name, f]);
      }
      if (k !== 'reports') for (const name of [...have.keys()]) if (!want.has(name)) gone.push([k, name]);
    }
    const total = put.length + gone.length, totalBytes = put.reduce((a, [, , f]) => a + (f.size || 0), 0);
    let done = 0, bytes = 0;
    tell({ done, total, bytes, totalBytes });
    for (const [k, name, f] of put) {
      await upload(k, name, await read(f.dir, name), MIME(name)); copied++;
      done++; bytes += f.size || 0; tell({ done, total, bytes, totalBytes });
    }
    for (const [k, name] of gone) { await trash(k, name); binned++; done++; tell({ done, total, bytes, totalBytes }); }
    return { copied, binned };
  }

  window.CMDrive = {
    AuthError, OfflineError, LibraryGoneError, signIn, handleRedirect, trySilent, signOut, hasToken, whoAmI: fetchEmail, writeRaw,
    get email() { return email; }, get isDesktop() { return !!desktop(); }, get configured() { return !!cloud || !!desktop() || !!cfg().googleClientId; },
    onProgress, onStatus, get silentFail() { return silentFail; }, songId, readSongs, writeSong, deleteSong, songChangedOnDisk,
    readBibles, writeBible, deleteBible, listSchedules, readSchedule, writeSchedule, deleteSchedule, renameSchedule,
    listTemplates, readTemplate, writeTemplate, deleteTemplate, listReports, readReport, writeReport,
    listCustom, readCustom, writeCustom, deleteCustom, listVideos, readVideo, writeVideo, deleteVideo,
    listBackgrounds, readBackground, writeBackground, deleteBackground, settingsMtime, readSettings, writeSettings,
    setLocalOnly, fillLocal, get localOnly() { return localOnly; },
    setOffline, check, isEmpty, get offline() { return offline; },
    // 1.5.0: the library on Cloudflare
    CloudError, setCloud, get cloud() { return cloud ? { site: cloud.site, signedIn: !!cloud.token } : null }, siteUrl, cloudHello, cloudJoin,
    cloudDevices, cloudRemoveDevice, cloudMode, cloudPassword, cloudLogout, copyToCloud,
    backupInfo, backupNow, restoreBackup, restoreFromFiles,   // 1.2.0: the weekly backup
    get rootName() { return ids ? rootName : ''; }   // 1.0.0: the library folder's name in Google Drive, once found
  };
})();
