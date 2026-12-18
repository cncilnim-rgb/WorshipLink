/* Phone / tablet remote — runs on the phone or tablet. Connects to the control computer (remote-host.js). */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const $$ = s => document.querySelectorAll(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const params = new URLSearchParams(location.hash.slice(1));
  // 1.0.0 (seventh round): the website's remote page — and the app installed from it — no longer connects by itself to
  // the computer it used last: it opens on the QR scanner, so the same app joins a computer over the Wi-Fi (its Wi-Fi
  // code opens the computer's own remote page) or over the internet (its Internet code connects here). A link that
  // names the computer (a code scanned with the phone's camera app, a pasted link, this page reloaded) still connects at
  // once. The page the desktop app serves over the Wi-Fi keeps connecting to that computer.
  const onLanPage = !!(window.CM_LAN && window.CM_LAN.ws);
  let hostId = params.get('id') || (onLanPage ? localStorage.getItem('cm-remote-host') || '' : '');
  let pin = params.get('pin') || (hostId ? localStorage.getItem('cm-remote-pin:' + hostId) || '' : '');
  if (params.get('id')) localStorage.setItem('cm-remote-host', hostId);
  if (params.get('pin')) history.replaceState(null, '', location.pathname + '#id=' + hostId);   // keep PIN out of the address bar

  let denied = false;
  let peer = null, conn = null, ready = false, reqId = 0, reconnectTimer = null, wakeLock = null;
  let hostV = 1, everConnected = false, lastMsg = 0, lastTick = 0, rev = 0, attempts = 0;
  let setupTimer = null, sigTimer = null, sigTries = 0, downTimer = null, pingTimer = null, downSince = 0, downMsg = '', lastNote = 0;
  const pending = new Map();          // requests waiting for an answer (sent again after a drop: they only read)
  let state = { live: null, schedule: [], mode: 'clear' };
  let tab = 'live', itemView = null;
  // The Bible, for the phone's Bible tab and the tablet's Scripture tab. id2 (tablets): beside the translation, ''
  // (nothing), a second translation's id or 'tithes'. hist: the computer's Scripture history (null = not asked yet).
  const bible = { id: '', id2: '', list: [], books: [], book: 0, chapter: 0, data: null, from: 0, to: 0, results: null, hist: null };
  // 17.5: a tablet gets the computer's layout; 17.5.1: in the computer's proportions — schedule, preview and live side by
  // side, the drawer (Songs, Scripture, Function) below, folded until a tab is tapped. A phone keeps the layout it always
  // had (one panel at a time, tabs at the bottom).
  const tabletQ = window.matchMedia('(min-width: 600px) and (min-height: 560px)');
  let tablet = false, fnAt = 0;
  // This phone's own id, so the computer recognises a press that is sent again after a drop (17.4.2)
  const CID = localStorage.getItem('cm-remote-cid') || (() => {
    const v = 'ph-' + Array.from(crypto.getRandomValues(new Uint32Array(3)), x => x.toString(36)).join('');
    localStorage.setItem('cm-remote-cid', v); return v;
  })();
  const SESSION = Date.now().toString(36);
  // 1.0.0: what this device is, for the computer's list of connected devices (no name, nothing personal)
  const DEV = (() => {
    const a = navigator.userAgent;
    return /iPad/.test(a) || (/Macintosh/.test(a) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(a) ? 'iPhone'
      : /Android/.test(a) ? (/Mobile/.test(a) ? 'Android phone' : 'Android tablet') : /Windows/.test(a) ? 'Windows' : /Mac/.test(a) ? 'Mac'
        : /CrOS/.test(a) ? 'Chromebook' : /Linux/.test(a) ? 'Linux' : 'Device';
  })();

  /* ---------- Connection ----------
     Two links: one to the remote service, only used to find the computer, and the direct one to the computer.
     17.4.2: a drop of the first never touches the second. (Before, every reconnect to the service replaced the working
     link, and every replaced link scheduled one more replacement: "Disconnected / Connected" every 2.5 s, and presses in
     between were refused.) Events of a replaced link are ignored, retries wait longer each time, the link is checked
     every 2.5 s, and presses are confirmed by the computer. */
  function setConn(kind, text) {
    $('#dot').className = 'dot ' + (kind === 'ok' ? 'ok' : kind === 'bad' ? 'bad' : '');
    $('#conn').textContent = text;
    // 1.0.0: connected, it shows how: Wi-Fi (straight to the computer) or Internet
    const c = $('#conn');
    if (kind === 'ok' && via) { c.dataset.via = via; c.title = via === 'wifi' ? 'Connected over the Wi-Fi, straight to the computer' : 'Connected over the internet'; }
    else { delete c.dataset.via; c.title = ''; }
  }
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2600);
  }
  const isUp = () => !!(ready && conn && conn.open);
  // A short drop shows as a grey "Reconnecting…"; only one that lasts 5 s shows in orange, with what is wrong.
  // (Before the first connection the reason shows at once.)
  function quietDown(msg) {
    downMsg = msg;
    if (!everConnected) { setConn(msg === 'Connecting…' ? '' : 'bad', msg); return; }
    if (!downSince) { downSince = Date.now(); setConn('', 'Reconnecting…'); clearTimeout(downTimer); downTimer = setTimeout(showDown, 5000); }
    else if (Date.now() - downSince >= 5000) showDown();
  }
  function showDown() { if (!ready) setConn('bad', downMsg); }

  /* 1.0.0: this page came from the desktop app over the church Wi-Fi (window.CM_LAN, set by the computer's lan.js):
     talk to it straight over the Wi-Fi (a WebSocket), no internet needed. If that link fails three times in a row
     and the internet link is known, that is tried in between (then the Wi-Fi again). */
  const LANW = window.CM_LAN && window.CM_LAN.ws ? window.CM_LAN : null;
  let via = LANW ? 'wifi' : 'internet', lanFails = 0;
  function openLan() {
    let ws;
    try { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + LANW.ws); } catch (e) { lanFails++; retry(1000); return; }
    const h = {};
    const c = conn = { open: false, _lan: true,
      send: t => ws.send(t), close: () => { try { ws.close(); } catch (e) { /* ignore */ } },
      on: (ev, fn) => { (h[ev] = h[ev] || []).push(fn); } };
    const emit = (ev, a) => (h[ev] || []).forEach(fn => fn(a));
    ws.onopen = () => { c.open = true; emit('open'); };
    ws.onmessage = e => emit('data', e.data);
    ws.onclose = () => { const was = c.open; c.open = false; if (!was && c === conn) lanFails++; emit('close'); };
    ws.onerror = () => emit('error');
    via = 'wifi';
    attach(c);
  }
  function connect() {
    if (!hostId) { showPair(); return; }   // opened without a link (also from the shortcut): the QR scanner, and Reconnect for the last computer
    if (!pin) { showPin(); return; }
    clearTimeout(reconnectTimer); reconnectTimer = null;
    if (conn) return;                     // a link is working, or being set up
    if (!everConnected) quietDown('Connecting…');
    if (LANW && (lanFails < 3 || lanFails % 2 === 0 || typeof Peer === 'undefined')) { openLan(); return; }
    via = 'internet';
    const cfg = (window.CM_CONFIG && CM_CONFIG.peer) ? { ...CM_CONFIG.peer, debug: 0 } : { debug: 0 };
    if (!peer || peer.destroyed) {
      const p = peer = new Peer(cfg);
      p.on('open', () => { if (p !== peer) return; sigTries = 0; if (!conn) openConn(); });
      p.on('disconnected', () => {        // only the link to the remote service: reconnect it in the background
        if (p !== peer) return;
        clearTimeout(sigTimer);
        sigTimer = setTimeout(() => { if (p === peer && p.disconnected && !p.destroyed) { try { p.reconnect(); } catch (e) { /* ignore */ } } },
          Math.min(15000, 1000 * Math.pow(2, sigTries++)));
      });
      p.on('error', err => {
        if (p !== peer) return;
        if (err.type === 'peer-unavailable') { linkFailed('Control computer not found — retrying…'); return; }
        if (p.destroyed) linkFailed('No internet — retrying…');   // the remote service could not be reached at all
        // anything else: the link to the service dropped ('disconnected' reconnects it) — the link to the computer carries on
      });
    } else if (peer.open) openConn();
    else if (peer.disconnected) { clearTimeout(sigTimer); try { peer.reconnect(); } catch (e) { /* ignore */ } }   // then 'open' opens the link
  }
  function openConn() {
    if (!peer || !peer.open || conn) return;
    const c = conn = peer.connect(hostId, { reliable: true, serialization: 'raw' });
    if (!c) { conn = null; retry(2000); return; }
    via = 'internet';
    attach(c);
  }
  // The same for both links: the hello with the PIN once open, an answer expected, then the messages.
  function attach(c) {
    // Setting up a direct link takes 1–3 s (a little more through a relay): not open after 10 s, or no answer 5 s after
    // opening = try again.
    const noAnswer = () => { if (c === conn && !ready) linkFailed('No answer from the control computer — retrying…'); };
    clearTimeout(setupTimer); setupTimer = setTimeout(noAnswer, 10000);
    c.on('open', () => {
      if (c !== conn) return;
      clearTimeout(setupTimer); setupTimer = setTimeout(noAnswer, 5000);
      c.send(JSON.stringify({ t: 'hello', id: hostId, pin, v: 2, cid: CID, dev: DEV }));
    });
    c.on('data', raw => { if (c === conn) onData(raw); });
    c.on('close', () => { if (c === conn) linkFailed('Disconnected — reconnecting…'); });
    c.on('error', () => { if (c === conn) linkFailed('Disconnected — reconnecting…'); });
  }
  function closeLink() {                  // forget the link without retrying (pairing, wrong PIN)
    const c = conn; conn = null; ready = false;
    clearTimeout(setupTimer); clearInterval(pingTimer); clearTimeout(reconnectTimer);
    if (c) { try { c.close(); } catch (e) { /* ignore */ } }
  }
  function linkFailed(msg) {
    closeLink();
    if (denied) return;
    quietDown(msg);
    retry(Math.min(8000, 1000 * Math.pow(2, attempts++)));   // 1, 2, 4, 8 s
  }
  function retry(ms) { clearTimeout(reconnectTimer); reconnectTimer = setTimeout(connect, ms); }

  // The check: a ping every 2.5 s (the computer answers, and resends the state if this phone missed some). Nothing
  // heard for 8 s = the link is dead (out of Wi-Fi, computer closed): drop it and connect again.
  function startPing() {
    clearInterval(pingTimer);
    if (hostV < 2) return;                // computers before 17.4.2 don't answer pings
    lastTick = Date.now();
    pingTimer = setInterval(() => {
      if (!isUp()) return;
      const now = Date.now(), slept = now - lastTick > 6000; lastTick = now;
      if (slept) { probe(); return; }     // the phone was asleep: ask first, judge after
      if (now - lastMsg > 8000) { linkFailed('The link stopped — reconnecting…'); return; }
      ping();
    }, 2500);
  }
  let pingAt = 0, rttMs = -1;   // 1.4.2: how long a ping took, there and back (Connect shows it on the computer)
  function ping() { try { conn.send(JSON.stringify(rttMs >= 0 ? { t: 'ping', rev, rtt: rttMs } : { t: 'ping', rev })); pingAt = Date.now(); } catch (e) { /* ignore */ } }
  function probe() {
    const t = Date.now(); ping();
    setTimeout(() => { if (isUp() && lastMsg < t) linkFailed('The link stopped — reconnecting…'); }, 2000);
  }

  function onData(raw) {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    lastMsg = Date.now();
    if (m.t === 'denied' && m.why === 'off') {   // 1.4.2: Connect is turned off on the computer: try again until it is on
      ready = false; outbox.splice(0).forEach(c => busy(c.el, false));
      linkFailed('Connect is turned off on the computer — this connects again by itself when it is turned on.');
      return;
    }
    if (m.t === 'denied') {
      denied = true; ready = false; outbox.splice(0).forEach(c => busy(c.el, false));
      localStorage.removeItem('cm-remote-pin:' + hostId); pin = ''; if (window.CMShortcut) CMShortcut.forget('cm-remote-last');
      showPin('Wrong PIN — check the control computer.'); return;
    }
    if (m.t === 'welcome') {
      ready = true; everConnected = true; attempts = 0; hostV = m.v || 1; if (conn && conn._lan) lanFails = 0;
      clearTimeout(setupTimer); clearTimeout(downTimer); downSince = 0;
      localStorage.setItem('cm-remote-pin:' + hostId, pin);
      // a computer on a very old version sends the old default church name: show WorshipLink instead
      const church = String(m.church || '').trim();
      $('#church').textContent = !church || church === 'Church ' + 'Presenter' ? 'WorshipLink' : church;
      if (church && !conn._lan) try { localStorage.setItem('cm-remote-church', church); } catch (e) { /* ignore */ }
      if (!conn._lan && !onLanPage && window.CMShortcut) CMShortcut.keep('cm-remote-last', { id: hostId, pin, church });   // 1.4.0: for an iPhone shortcut
      setConn('ok', 'Connected');
      $('#pinScreen').hidden = true; $('#pairScreen').hidden = true; showMain(true);
      $('#pairChange').hidden = false;
      keepAwake();
      startPing();
      // presses made while the link was down, or not confirmed before it dropped: sent again (the computer runs each once)
      if (hostV >= 2) outbox.forEach(sendCmd); else outbox.splice(0).forEach(c => busy(c.el, false));
      pending.forEach((p, id) => sendReq(id, p));
      if (!bible.id) loadBibles();
      if (tablet) deskAll();
      return;
    }
    if (m.t === 'pong') { if (pingAt) rttMs = Date.now() - pingAt; pingAt = 0; return; }
    if (m.t === 'ack') { acked(m); return; }
    if (m.t === 'state') {   // computers before 17.4.2: everything, every time
      const hadItem = !!state.live, prevSched = hadItem ? state.live.schedIndex : -1;
      state = m; fnAt = Date.now();
      paint({ newItem: true, hadItem, sched: true, look: true, prevSched });
      return;
    }
    if (m.t === 'state2') { mergeState(m); return; }
    if (m.t === 'reply') { const p = pending.get(m.id); if (p) { pending.delete(m.id); m.error ? p.reject(new Error(m.error)) : p.resolve(m.data); } return; }
    if (m.t === 'toast') toast(m.msg);
  }
  // 17.4.2 computers send only what changed: the slide position always, the slides and the schedule when they change.
  function mergeState(m) {
    const hadItem = !!state.live, newItem = 'live' in m, prevSched = hadItem ? state.live.schedIndex : -1;
    if (newItem) state.live = m.live ? { ...m.live, index: m.pos.index } : null;
    else if (state.live) state.live = { ...state.live, index: m.pos.index };
    if ('schedule' in m) state.schedule = m.schedule;
    state.mode = m.pos.mode; state.bibleId = m.pos.bibleId; rev = m.rev;
    if ('fn' in m.pos) { state.fn = m.pos.fn; fnAt = Date.now(); }   // 17.5 computers: message and timer
    if ('slide' in m.pos) state.slide = m.pos.slide;                 // 17.5.1 computers: the slide on the screen (words only)
    if ('look' in m) state.look = m.look;                            // ... and the text settings, when they change
    paint({ newItem, hadItem, sched: 'schedule' in m, look: 'look' in m, prevSched });
  }
  // What changed is drawn again: on a phone the panel that is open, on a tablet its layout.
  function paint(f) {
    if (f.look) renderCompress();
    if (tablet) { deskPaint(f); return; }
    renderLive();
    if (tab === 'live') { if (f.newItem || !f.hadItem) renderLiveList(); else markOn('#p-live', state.live ? state.live.index : -1); }
    if (tab === 'schedule' && f.sched) renderSchedule();
    if (tab === 'item') { if (f.newItem || f.sched) renderItem(); else markOn('#p-item', itemLiveIndex()); }
    renderFn();
  }
  // (markOn is defined once, further down — 17.7.6 removed an unused duplicate here)

  // Presses: each has an id and waits for the computer's confirmation. Made while the link is down, it is sent as soon
  // as the link is back, if that is within 8 s (later, a slide change would surprise everyone): then it is dropped.
  // Not confirmed within 1.5 s although the link looks fine: the link is checked at once (2 s), not after the usual 8 s.
  const outbox = [], KEEP_MS = 8000;
  let seq = 0;
  // done: called once the computer has done it (17.5.1 — e.g. "Added to the schedule" only when it really was)
  function cmd(op, args, el, done) {
    if (hostV < 2) {                      // a control computer before 17.4.2: as it always was
      if (isUp()) { conn.send(JSON.stringify({ t: 'cmd', op, args })); if (done) done(); } else toast('Not connected');
      return;
    }
    const c = { id: CID + '.' + SESSION + '.' + (++seq), op, args: args || {}, el, sent: false, done };
    outbox.push(c); busy(el, true);
    if (isUp()) sendCmd(c);
    else if (Date.now() - lastNote > 4000) { lastNote = Date.now(); toast('Reconnecting… it is sent as soon as the link is back'); }
    setTimeout(() => expire(c), KEEP_MS);
  }
  function sendCmd(c) {
    if (!isUp()) return;
    try { conn.send(JSON.stringify({ t: 'cmd', id: c.id, op: c.op, args: c.args })); c.sent = true; } catch (e) { return; }
    clearTimeout(c.check); c.check = setTimeout(() => { if (outbox.includes(c) && isUp()) probe(); }, 1500);
  }
  function acked(m) {
    const i = outbox.findIndex(c => c.id === m.id); if (i < 0) return;
    const [c] = outbox.splice(i, 1); busy(c.el, false); clearTimeout(c.check);
    if (m.error) toast(m.error); else if (c.done) c.done();
  }
  function expire(c) {
    const i = outbox.indexOf(c); if (i < 0) return;
    outbox.splice(i, 1); busy(c.el, false); clearTimeout(c.check);
    if (!c.sent) toast('Not sent — the connection was down. Press again.');
  }
  // The pressed button dims while it waits — only when the confirmation is slow, so normally nothing flickers.
  function busy(el, on) {
    if (!el) return;
    el._n = Math.max(0, (el._n || 0) + (on ? 1 : -1));
    clearTimeout(el._busy);
    if (el._n) el._busy = setTimeout(() => el.classList.add('sending'), 300);
    else el.classList.remove('sending');
  }
  function req(op, args) {
    return new Promise((resolve, reject) => {
      const id = ++reqId, p = { op, args, resolve, reject };
      pending.set(id, p);
      if (isUp()) sendReq(id, p);        // otherwise it goes when the link is back
      setTimeout(() => { if (pending.has(id)) { pending.delete(id); reject(new Error(isUp() ? 'No answer from the control computer' : 'Not connected')); } }, 10000);
    });
  }
  function sendReq(id, p) { try { conn.send(JSON.stringify({ t: 'req', id, op: p.op, args: p.args })); } catch (e) { /* ignore */ } }

  /* ---------- Pairing with a control computer: QR code (camera) or the pasted link ---------- */
  // The control computer's link: …/remote.html#id=cmp-…&pin=1234 (Internet), or http://<its address>:<port>/remote#id=…
  // (Wi-Fi, 1.0.0). 1.0.0 (seventh round): a link to another page — the computer's Wi-Fi remote, or the remote page of
  // another WorshipLink website — is opened (url); this page's own link connects here.
  function parseLink(text) {
    try {
      const u = new URL(String(text).trim(), location.href);
      const p = new URLSearchParams(u.hash.slice(1) || u.search.slice(1));
      const id = p.get('id') || '', pn = p.get('pin') || '';
      if (!/^cmp-[a-z0-9]{6,}$/.test(id)) return null;
      // 1.4.2: WorshipLink Connect's code: straight to the remote (the computer's Wi-Fi one, or this website's)
      if (/\/connect(\.html)?\/?$/.test(u.pathname)) {
        const port = /^\d{2,5}$/.test(p.get('p') || '') ? p.get('p') : '';
        if (port) return { id, pin: /^\d{4}$/.test(pn) ? pn : '', url: `http://${u.hostname}:${port}/remote#id=${id}&pin=${pn}`, wifi: true };
        if (u.origin !== location.origin) return { id, pin: pn, url: u.origin + u.pathname.replace(/connect(\.html)?\/?$/, 'remote.html') + `#id=${id}&pin=${pn}`, wifi: false };
        return { id, pin: /^\d{4}$/.test(pn) ? pn : '', url: '', wifi: false };
      }
      const away = /^https?:$/.test(u.protocol) && u.origin !== location.origin;
      return { id, pin: /^\d{4}$/.test(pn) ? pn : '', url: away ? u.href : '', wifi: away && u.protocol === 'http:' };
    } catch (e) { return null; }
  }
  function setHost(link) {
    stopScan();
    // 1.4.2: in the home-screen app too: the computer's Wi-Fi page opens inside it (http), with no internet needed
    if (link.url) {   // the page that link belongs to does the connecting (over the Wi-Fi: no internet needed)
      setConn('', link.wifi ? 'Opening the Wi-Fi remote…' : 'Opening…');
      $('#pairErr').textContent = link.wifi ? 'Not opening? The phone must be on the same Wi-Fi as the computer (not a guest Wi-Fi, not mobile data): scan the Internet code instead.' : '';
      location.href = link.url;
      return;
    }
    closeLink(); outbox.splice(0).forEach(c => busy(c.el, false));
    hostId = link.id; pin = link.pin || localStorage.getItem('cm-remote-pin:' + link.id) || '';
    localStorage.setItem('cm-remote-host', hostId);
    if (link.pin) localStorage.setItem('cm-remote-pin:' + hostId, link.pin);
    try { history.replaceState(null, '', location.pathname + '#id=' + hostId); } catch (e) { /* ignore */ }   // reloaded, it connects again
    denied = false; ready = false;
    $('#pairScreen').hidden = true;
    connect();
  }
  // 1.0.0 (seventh round): the pair screen is the QR scanner: the camera starts at once (where it can: a page served over
  // the Wi-Fi is not https, and browsers give the camera only to https pages — there, the button says so).
  const canScan = () => !!(window.isSecureContext && navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  // 1.4.0: the last computer (over the internet), to connect again with one tap: after "Connect to a different
  // computer", and when the shortcut opens without a link
  const lastLink = () => {
    const id = localStorage.getItem('cm-remote-host') || '', pn = id ? localStorage.getItem('cm-remote-pin:' + id) || '' : '';
    if (/^cmp-/.test(id) && /^\d{4}$/.test(pn)) return { id, pin: pn };
    const c = window.CMShortcut && CMShortcut.recall('cm-remote-last');   // an iPhone shortcut: its own storage, the website's cookies
    if (c && /^cmp-/.test(c.id) && /^\d{4}$/.test(c.pin)) { if (c.church && !localStorage.getItem('cm-remote-church')) try { localStorage.setItem('cm-remote-church', c.church); } catch (e) { /* ignore */ } return { id: c.id, pin: c.pin }; }
    return null;
  };
  function showPair(msg) {
    stopScan();
    const last = !onLanPage && lastLink();
    $('#lastBtn').hidden = !last;
    if (last) $('#lastBtn').textContent = 'Reconnect to ' + (localStorage.getItem('cm-remote-church') || 'the last computer');
    showMain(false); $('#pinScreen').hidden = true; $('#pairScreen').hidden = false;
    $('#pairErr').textContent = msg || '';
    setConn('bad', 'Not connected');
    if (canScan() && !document.hidden) startScan(true);
  }
  let scanStream = null, scanRaf = 0;
  function loadQrReader() {
    if (window.jsQR) return Promise.resolve();
    return new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'vendor/jsqr.js'; s.onload = () => res(); s.onerror = () => rej(new Error('The QR reader did not load — check the internet'));
      document.head.appendChild(s);
    });
  }
  let scanStarting = false;
  async function startScan(keepMsg) {
    if (scanStream || scanStarting) return;
    if (keepMsg !== true) $('#pairErr').textContent = '';
    scanStarting = true;
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This phone browser can’t use the camera here — paste the link instead.');
      await loadQrReader();
      scanStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch (e) {
      $('#pairErr').textContent = e.name === 'NotAllowedError' ? 'The camera was not allowed. Allow it in the phone settings, or paste the link instead.' : (e.message || 'The camera could not start');
      return;
    } finally { scanStarting = false; }
    // the pair screen was left while the camera was starting (a link was pasted, the page was hidden): stop it again
    if ($('#pairScreen').hidden || document.hidden) { stopScan(); return; }
    const v = $('#scanVideo');
    v.srcObject = scanStream; v.setAttribute('playsinline', ''); await v.play().catch(() => {});
    $('#scanBtn').hidden = true; $('#scanBox').hidden = false;
    const c = document.createElement('canvas'), ctx = c.getContext('2d', { willReadFrequently: true });
    const tick = () => {
      if (!scanStream) return;
      if (v.readyState >= 2 && v.videoWidth) {
        const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
        c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
        ctx.drawImage(v, 0, 0, c.width, c.height);
        const code = window.jsQR(ctx.getImageData(0, 0, c.width, c.height).data, c.width, c.height, { inversionAttempts: 'dontInvert' });
        if (code && code.data) {
          const link = parseLink(code.data);
          if (link) { if (navigator.vibrate) navigator.vibrate(60); setHost(link); return; }
          $('#pairErr').textContent = 'That QR code is not a WorshipLink remote code.';
        }
      }
      scanRaf = requestAnimationFrame(tick);
    };
    scanRaf = requestAnimationFrame(tick);
  }
  function stopScan() {
    cancelAnimationFrame(scanRaf);
    if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; }
    const v = $('#scanVideo'); if (v) v.srcObject = null;
    if ($('#scanBox')) { $('#scanBox').hidden = true; $('#scanBtn').hidden = false; }
  }
  $('#scanBtn').onclick = startScan;
  $('#scanStop').onclick = stopScan;
  $('#linkGo').onclick = () => {
    const link = parseLink($('#linkInput').value);
    if (!link) { $('#pairErr').textContent = 'That is not a remote link. On the control computer: Connect → Copy link (under Remote).'; return; }
    setHost(link);
  };
  $('#linkInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('#linkGo').click(); });
  $('#pinRepair').onclick = () => showPair();
  $('#lastBtn').onclick = () => { const l = lastLink(); if (l) setHost({ id: l.id, pin: l.pin, url: '' }); };
  if (window.CMShortcut && !onLanPage) CMShortcut.mount($('#scPair'), 'WorshipLink Remote', 'icons/remote-192.png');
  $('#themeBtn').onclick = () => { const t = CMTheme.next(); toast(t.name + ' colours'); };   // 17.7
  $('#pairChange').onclick = () => { if (confirm('Connect this phone to a different computer?')) { closeLink(); showPair(); } };
  // Installed as an app: keep its own small offline copy of this page (and always the newest one when online)
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('remote-sw.js', { scope: './remote' }).catch(() => {});

  function showPin(msg) {
    showMain(false); $('#pinScreen').hidden = false; $('#pairScreen').hidden = true;
    $('#pinErr').textContent = msg || '';
    setConn('bad', 'PIN needed');
    setTimeout(() => $('#pinInput').focus(), 100);
  }
  $('#pinGo').onclick = () => { pin = $('#pinInput').value.trim(); if (/^\d{4}$/.test(pin)) { denied = false; connect(); } else $('#pinErr').textContent = 'The PIN has 4 digits.'; };
  $('#pinInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('#pinGo').click(); });

  async function keepAwake() {
    try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) { /* ignore */ }
  }
  // Back on screen: check the link at once (a sleeping phone may have lost it); with no link, connect now.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (scanStream) stopScan(); return; }   // 1.0.0 (seventh round): no camera while the page is away
    if (!$('#pairScreen').hidden && canScan()) startScan(true);    // ... and back on the scanner when it is back
    keepAwake();
    if (isUp()) { if (hostV >= 2) probe(); }
    else if (!conn && !denied && hostId && pin) { attempts = 0; connect(); }
  });
  window.addEventListener('online', () => { if (!conn && !denied && hostId && pin) { attempts = 0; connect(); } });

  /* ---------- Rendering helpers ---------- */
  // The main screen: on a phone its panels and tabs, on a tablet the computer's layout (CSS shows the right one).
  function showMain(on) { $('#app').hidden = !on; $('#tabs').hidden = !on; $('#desk').hidden = !on; }
  function secClass(label, bibleSlide) {
    if (bibleSlide) return 'sec-bible';
    const l = String(label || '').toLowerCase();
    if (l.includes('pre')) return 'sec-pre';
    if (l.includes('chorus') || l.includes('refrain')) return 'sec-chorus';
    if (l.includes('bridge')) return 'sec-bridge';
    if (l.includes('verse')) return 'sec-verse';
    if (/intro|outro|ending|tag/.test(l)) return 'sec-end';
    return '';
  }
  const isBibleLabel = l => /^v\d/.test(l);
  const isCustomLabel = l => /^Slide \d+$/.test(l);   // presentation slides
  const tagClass = s => (isCustomLabel(s.label) ? 'sec-custom' : secClass(s.label, isBibleLabel(s.label)));
  // A presentation slide that is only a picture or a video (its pictures stay on the computer)
  const picWord = s => (s.text === '(video)' ? 'Video' : s.text === '(picture)' ? 'Picture' : '');
  function slidesHTML(slides, liveIndex) {
    return '<div class="list">' + slides.map((s, i) => `<button class="slide ${i === liveIndex ? 'on' : ''}" data-i="${i}">
      <span class="tag ${secClass(s.label, isBibleLabel(s.label))}">${esc(s.label)}${s.part ? ' (' + esc(s.part) + ')' : ''}</span>
      <span class="tx">${esc(s.text)}</span></button>`).join('') + '</div>';
  }
  function markOn(sel, idx) {
    $$(sel + ' .slide').forEach(b => b.classList.toggle('on', +b.dataset.i === idx));
    const on = document.querySelector(sel + ' .slide.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  }
  // Scrolls only the list itself (never the page) so that el shows; center: in the middle.
  function scrollInto(box, el, center) {
    if (!box || !el || !box.clientHeight) return;
    const b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
    if (center) box.scrollTop += (r.top + r.height / 2) - (b.top + b.height / 2);
    else if (r.top < b.top) box.scrollTop -= b.top - r.top;
    else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom;
  }
  const pad2 = n => String(n).padStart(2, '0');
  function fmt(ms) {
    const over = ms < 0, s = over ? Math.floor(-ms / 1000) : Math.ceil(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return (over ? '−' : '') + (h ? h + ':' + pad2(m) : m) + ':' + pad2(sec);
  }
  const WHEN_TIME = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  const WHEN_DAY = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
  function when(t) {   // (the formats made once: the history has up to 100 entries)
    const d = new Date(t), now = new Date();
    const time = WHEN_TIME.format(d);
    return d.toDateString() === now.toDateString() ? time : WHEN_DAY.format(d) + ' ' + time;
  }

  /* ---------- Phone: Live ---------- */
  function renderLive() {
    const L = state.live, mode = state.mode;
    $('#liveTitle').textContent = L ? `${L.title} · ${L.index + 1}/${L.slides.length}` : 'Nothing live';
    const badge = $('#modeBadge');
    badge.textContent = !L || mode === 'live' ? (L ? 'LIVE' : 'OFF') : mode.toUpperCase();
    badge.classList.toggle('off', !L);
    $('#liveText').textContent = L && L.slides[L.index] ? L.slides[L.index].text : '';
    $$('#app .modes [data-m]').forEach(b => b.classList.toggle('on', L && mode === b.dataset.m));
  }
  function renderLiveList() {
    const L = state.live;
    $('#p-live').innerHTML = L
      ? `<h3>${esc(L.title)}</h3>` + slidesHTML(L.slides, L.index)
      : '<p class="hint">Nothing is live yet. Pick something in Schedule, Songs or Bible.</p>';
    const on = $('#p-live .slide.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  }
  $('#p-live').addEventListener('click', e => { const b = e.target.closest('.slide'); if (b) cmd('goto', { index: +b.dataset.i, title: state.live ? state.live.title : null }, b); });
  $('#prev').onclick = () => cmd('prev', {}, $('#prev'));
  $('#next').onclick = () => cmd('next', {}, $('#next'));
  $$('#app .modes [data-m]').forEach(b => b.onclick = () => cmd('mode', { m: b.dataset.m }, b));
  // 17.5: another background, picked at random on the computer (a computer before 17.5 says it doesn't know this)
  $('#app .modes [data-bg]').onclick = e => cmd('bgRandom', {}, e.currentTarget);

  /* ---------- Phone: Schedule ---------- */
  function renderSchedule() {
    $('#p-schedule').innerHTML = state.schedule.length
      ? '<h3>Schedule</h3><div class="list">' + state.schedule.map((it, i) => it.type === 'section'
          ? `<div class="sec-head">${esc(it.title)}</div>`
          : `<button class="row ${it.live ? 'on' : ''}" data-i="${i}">
          <span class="ico">${it.type === 'song' ? '♪' : it.type === 'custom' ? '▣' : '✝'}</span><span class="t"><b>${esc(it.title)}</b><small>${esc(it.sub)}</small></span></button>`).join('') + '</div>'
      : '<p class="hint">The schedule is empty. Add songs or verses from the Songs and Bible tabs.</p>';
  }
  $('#p-schedule').addEventListener('click', e => { const r = e.target.closest('.row'); if (r) openItem({ schedIndex: +r.dataset.i }); });

  /* ---------- Item view (slides of a song / passage): the phone's item panel, the tablet's preview ---------- */
  let openSeq = 0, openBusy = false;
  // follow: the tablet's preview following what goes live — never in the way of an item the person just tapped
  async function openItem(ref, follow) {
    if (follow && openBusy) return;
    const my = ++openSeq; openBusy = true;
    try {
      const data = await req('item', ref);
      if (my !== openSeq) return;          // something else was tapped meanwhile
      itemView = { ...ref, ...data, from: tab };
      if (tablet) { dkPreview(); dkSched(); dkMarkSongs(); return; }
      showTab('item');
    } catch (e) { if (!follow && my === openSeq) toast(e.message); }
    finally { if (my === openSeq) openBusy = false; }
  }
  function itemLiveIndex() {
    const v = itemView, L = state.live;
    return v && L && ((v.schedIndex >= 0 && L.schedIndex === v.schedIndex) || (L.title === v.title && L.sub === v.sub)) ? L.index : -1;
  }
  const itemArgs = v => (v.schedIndex >= 0 ? { schedIndex: v.schedIndex } : { item: v.item, schedIndex: -1 });
  function renderItem() {
    const v = itemView;
    if (!v) return;
    const liveIdx = itemLiveIndex();
    $('#p-item').innerHTML = `<button class="back">‹ Back</button>
      <div class="item-title">${esc(v.title)}</div><div class="item-sub">${esc(v.sub || '')}</div>
      <div class="actions"><button class="big primary" data-a="live">Go live</button>${v.schedIndex >= 0 ? '' : '<button class="big" data-a="add">+ Schedule</button>'}</div>
      <p class="hint">Tap a slide to show it.</p>` + slidesHTML(v.slides, liveIdx);
  }
  $('#p-item').addEventListener('click', e => {
    const v = itemView; if (!v) return;
    if (e.target.closest('.back')) { showTab(v.from || 'live'); return; }
    const a = e.target.closest('[data-a]');
    if (a && a.dataset.a === 'live') { cmd('goLive', { ...itemArgs(v), index: 0 }, a); toast('Showing ' + v.title); }
    if (a && a.dataset.a === 'add') cmd('add', { item: v.item }, a, () => toast('Added to schedule'));
    const s = e.target.closest('.slide');
    if (s) cmd('goLive', { ...itemArgs(v), index: +s.dataset.i }, s);
  });

  /* ---------- Phone: Songs ---------- */
  let songTimer;
  async function searchSongs() {
    try {
      const list = await req('songs', { q: $('#songQ').value });
      $('#songList').innerHTML = list.length ? list.map(s => `<button class="row" data-id="${esc(s.id)}"><span class="ico">♪</span>
        <span class="t"><b>${esc(s.title)}</b><small>${esc(s.artist)}</small></span></button>`).join('') : '<p class="hint">No songs found.</p>';
    } catch (e) { toast(e.message); }
  }
  $('#songQ').addEventListener('input', () => { clearTimeout(songTimer); songTimer = setTimeout(searchSongs, 250); });
  $('#songList').addEventListener('click', e => { const r = e.target.closest('.row'); if (r) openItem({ item: { type: 'song', songId: r.dataset.id }, schedIndex: -1 }); });

  /* ---------- Bible (shared by the phone's Bible tab and the tablet's Scripture tab) ---------- */
  async function loadBibles() {
    try {
      const list = await req('bibles', {});
      bible.list = list;
      if (!list.some(b => b.id === bible.id)) bible.id = (list.find(b => b.id === state.bibleId) || list[0] || {}).id || '';
      $('#bibleSel').innerHTML = bibleOpts(list);
      $('#bibleSel').value = bible.id;
      dkBib1(); dkBib2();
      await loadBooks();
    } catch (e) { /* not ready yet */ }
  }
  async function loadBooks() {
    bible.books = await req('books', { bibleId: bible.id });
    if (!bible.books.some(b => b.n === bible.book)) bible.book = (bible.books.find(b => b.n === 43) || bible.books[0]).n;
    fillChapters(); dkBooks();
    await loadChapter(bible.chapter || 1, 0, 0);
  }
  // 1.0.0: the phone has no Book / Chapter lists any more (a reference typed in the search box opens a chapter);
  // the tablet's Scripture tab keeps its book and chapter columns
  function fillChapters() { dkChaps(); }
  async function loadChapter(ch, from, to) {
    try {
      bible.data = await req('chapter', { bibleId: bible.id, book: bible.book, chapter: ch });
      bible.chapter = bible.data.chapter; bible.from = from || 0; bible.to = to || from || 0;
      renderChapter(); dkChaps(); dkVerses(); dkScrollBible();
    } catch (e) { toast(e.message); }
  }
  // second: the tablet's second translation or Tithes beside it (the phone has no such choice)
  function bibleItem(second) {
    const it = { type: 'bible', bibleId: bible.id, book: bible.book, chapter: bible.chapter, from: bible.from, to: bible.to };
    if (second && bible.id2 === 'tithes') it.tithes = true;
    else if (second && bible.id2 && bible.id2 !== bible.id) it.bibleId2 = bible.id2;
    return it;
  }
  // the phone's chapter: tap verses, then Show or + Schedule
  function renderChapter() {
    const d = bible.data; if (!d) return;
    const sel = bible.from ? (bible.from === bible.to ? `${d.bookName} ${d.chapter}:${bible.from}` : `${d.bookName} ${d.chapter}:${bible.from}-${bible.to}`) : '';
    $('#bibleBody').innerHTML = `<p class="hint">Tap a verse to select it; tap another to make a range.</p>
      <div class="verses">${d.verses.map(v => `<div class="vs ${bible.from && v.n >= bible.from && v.n <= bible.to ? 'sel' : ''}" data-v="${v.n}"><span class="vn">${v.n}</span><span class="vt">${esc(v.t)}</span></div>`).join('')}</div>
      <div class="actions"><button class="big primary" data-a="live" ${sel ? '' : 'disabled'}>${sel ? 'Show ' + esc(sel) : 'Select verses'}</button>
        <button class="big" data-a="add" ${sel ? '' : 'disabled'}>+ Schedule</button></div>`;
    if (!tablet) { const first = $('#bibleBody .vs.sel'); if (first) first.scrollIntoView({ block: 'center' }); }
  }
  $('#bibleBody').addEventListener('click', e => {
    const a = e.target.closest('[data-a]');
    if (a && !a.disabled) {
      if (a.dataset.a === 'live') { cmd('goLive', { item: bibleItem(false), schedIndex: -1, index: 0 }, a); toast('Showing scripture'); }
      else cmd('add', { item: bibleItem(false) }, a, () => toast('Added to schedule'));
      return;
    }
    const r = e.target.closest('.result');
    if (r) { bible.book = +r.dataset.b; fillChapters(); dkBooks(); loadChapter(+r.dataset.c, +r.dataset.v, +r.dataset.v); return; }
    const v = e.target.closest('.vs'); if (!v) return;
    const n = +v.dataset.v;
    if (bible.from && bible.from === bible.to && n > bible.from) bible.to = n;
    else { bible.from = n; bible.to = n; }
    renderChapter(); dkMarkVerses();
  });
  $('#bibleSel').onchange = async () => { bible.id = $('#bibleSel').value; dkBib1(); dkBib2(); await loadBooks(); };
  /* 1.0.0: Auto show (this phone or tablet, like the computer's Scripture tab): when it is on, a reference typed in
     the search box goes live as soon as Go (Enter, or Find on a tablet) is pressed. Words searched for never do;
     nothing goes live while typing. */
  const autoShow = {
    get on() { try { return localStorage.getItem('cm-remote-auto') === '1'; } catch (e) { return false; } },
    set on(v) { try { localStorage.setItem('cm-remote-auto', v ? '1' : '0'); } catch (e) { /* ignore */ } }
  };
  function renderAutoShow() {
    const on = autoShow.on;
    ['#refAuto', '#dkAuto'].forEach(id => { const b = $(id); if (b) b.setAttribute('aria-pressed', String(on)); });
    $('#refQ').placeholder = on ? 'Reference, then Go' : 'John 3:16 or words';
    $('#dkRef').placeholder = on ? 'Auto show: a reference, then Enter' : 'John 3:16-18 or words';
  }
  function toggleAutoShow() {
    autoShow.on = !autoShow.on; renderAutoShow();
    toast(autoShow.on ? 'Auto show is on: type a reference and press Go — it goes live straight away.' : 'Auto show is off: a reference opens here first; tap Show to put it live.');
  }
  // the passage that was just opened, live now (second: the tablet's second translation or Tithes beside it)
  function showPassage(second) {
    const d = bible.data;
    cmd('goLive', { item: bibleItem(second), schedIndex: -1, index: 0 }, second ? $('#dkAuto') : $('#refAuto'));
    if (d) toast('Showing ' + d.bookName + ' ' + d.chapter + ':' + bible.from + (bible.to > bible.from ? '-' + bible.to : ''));
  }
  $('#refAuto').onclick = toggleAutoShow;
  $('#dkAuto').onclick = toggleAutoShow;
  renderAutoShow();
  /* 1.0.0: Compress — the computer's setting (Bible and Tithes slides smaller on the screen), switched from here too.
     Shown only when the computer has it (1.0.0 and later). */
  function renderCompress() {
    const k = state.look || {}, has = 'compress' in k;
    ['#refComp', '#dkComp'].forEach(id => { const b = $(id); if (!b) return; b.hidden = !has; b.setAttribute('aria-pressed', String(!!k.compress)); });
  }
  function toggleCompress(e) {
    const on = !(state.look && state.look.compress);
    cmd('compress', { on }, e.currentTarget, () => toast(on ? 'Compress is on: a Bible passage goes on one slide.' : 'Compress is off: passages are split into slides.'));
  }
  $('#refComp').onclick = toggleCompress;
  $('#dkComp').onclick = toggleCompress;
  // 1.0.0: the translation and search row stays in view under the live card while the verses scroll
  function pinBibleBar() {
    const live = $('#app .live');
    if (!live || !live.offsetParent) return;   // hidden (tablet layout, or not connected yet)
    const h = (parseFloat(getComputedStyle(live).top) || 0) + live.getBoundingClientRect().height;   // where the live card ends
    document.documentElement.style.setProperty('--pin-top', Math.round(h - 1) + 'px');
  }
  if (window.ResizeObserver) { const ro = new ResizeObserver(pinBibleBar); [$('.top'), $('#app .live')].forEach(el => { if (el) ro.observe(el); }); }
  window.addEventListener('resize', pinBibleBar);
  pinBibleBar();
  $('#refQ').addEventListener('keydown', async e => {
    if (e.key !== 'Enter') return;
    e.preventDefault(); $('#refQ').blur();
    try {
      const r = await req('ref', { bibleId: bible.id, q: $('#refQ').value });
      if (r.results) {
        $('#bibleBody').innerHTML = `<p class="hint">${r.total} result${r.total === 1 ? '' : 's'}${r.total > r.results.length ? ' (first ' + r.results.length + ')' : ''} — tap one to open it.</p><div class="list">` +
          r.results.map(x => `<button class="result" data-b="${x.book}" data-c="${x.chapter}" data-v="${x.verse}"><b>${esc(x.bookName)} ${x.chapter}:${x.verse}</b>${esc(x.text)}</button>`).join('') + '</div>';
        return;
      }
      bible.book = r.book; fillChapters(); dkBooks();
      await loadChapter(r.chapter, r.from, r.to);
      if (autoShow.on && bible.from) showPassage(false);   // 1.0.0: Auto show: the typed reference goes live at once
    } catch (err) { toast(err.message); }
  });

  /* ---------- Phone: tabs ---------- */
  function showTab(t) {
    if (tablet) return;
    tab = t;
    ['live', 'schedule', 'songs', 'bible', 'item'].forEach(x => { $('#p-' + x).hidden = x !== t; });
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t || (t === 'item' && b.dataset.tab === (itemView && itemView.from))));
    if (t === 'live') renderLiveList();
    if (t === 'schedule') renderSchedule();
    if (t === 'songs' && !$('#songList').innerHTML) searchSongs();
    if (t === 'bible' && !bible.data) loadBibles();
    if (t === 'item') renderItem();
    window.scrollTo(0, 0);
  }
  $$('#tabs button').forEach(b => b.onclick = () => showTab(b.dataset.tab));

  /* ================= Tablet (17.5.1): the computer's layout ================= */
  const ICON = { song: 'music', bible: 'book', custom: 'slides' };
  const svg = id => `<svg class="ic"><use href="#i-${id}"/></svg>`;
  const MODE_BADGE = { black: 'BLACK', clear: 'TEXT CLEARED', logo: 'LOGO' };
  const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
  // The drawer: folded to its tabs until one is tapped; open, it takes h % of the height (dragged; remembered here).
  const DRAWER_KEY = 'cm-remote-drawer', DH_MIN = 20, DH_MAX = 75, DH_START = 33;
  const drawer = { open: false, tab: 'songs', h: (() => { const v = parseFloat(localStorage.getItem(DRAWER_KEY)); return v >= DH_MIN && v <= DH_MAX ? v : DH_START; })() };
  let mon = null;

  function deskAll() {
    dkDrawer();
    deskPaint({ newItem: true, hadItem: false, sched: true, look: true, prevSched: -1 });
    if (drawer.open) dkShowTab();
  }
  function deskPaint(f) {
    if (f.sched) dkCheckPreview();
    dkLiveHead(); dkMonitor();
    if (f.newItem || !f.hadItem) dkLiveList(); else dkMarkLive();
    if (f.sched || f.newItem) dkSched();
    if (f.newItem || f.sched) dkPreview(); else dkMarkPreview();
    dkUpNext();
    renderFn();
    if (f.newItem) dkLiveChanged(f);
    if (f.look) dkBib2();
  }

  /* ---- Schedule ---- */
  function dkSched() {
    const list = state.schedule || [], box = $('#dkSched');
    if (!list.length) { box.innerHTML = '<li class="dk-empty">The schedule is empty.<br>Add songs and scripture from the drawer below, or on the computer.</li>'; return; }
    const sel = itemView ? itemView.schedIndex : -1;
    box.innerHTML = list.map((it, i) => {
      if (it.type === 'section') {
        let n = 0;
        for (let j = i + 1; j < list.length && list[j].type !== 'section'; j++) n++;
        return `<li class="dk-ssec"><b>${esc(it.title || 'Section')}</b><small>${n ? n + ' item' + (n === 1 ? '' : 's') : 'empty'}</small></li>`;
      }
      return `<li class="dk-sitem ${it.live ? 'is-live' : ''} ${sel === i ? 'sel' : ''} ${it.missing ? 'missing' : ''}" data-i="${i}">${svg(ICON[it.type] || 'book').replace('class="ic"', 'class="ic type"')}
        <span class="txt"><b>${esc(it.title)}</b><small>${esc(it.sub || '')}</small></span></li>`;
    }).join('');
  }
  $('#dkSched').addEventListener('click', e => { const r = e.target.closest('.dk-sitem'); if (r) openItem({ schedIndex: +r.dataset.i }); });
  // The schedule changed on the computer: the preview still shows the same item (found again if it moved).
  function dkCheckPreview() {
    const v = itemView;
    if (!v || !(v.schedIndex >= 0)) return;
    const same = it => it && it.type !== 'section' && it.title === v.title && (it.sub || '') === (v.sub || '');
    if (same(state.schedule[v.schedIndex])) return;
    const j = state.schedule.findIndex(same);
    if (j >= 0) v.schedIndex = j; else itemView = null;
  }

  /* ---- Preview: the item's slides, as on the computer ---- */
  function dkThumb(s, i, on) {
    const bibleSlide = isBibleLabel(s.label), w = picWord(s);
    const body = w ? `<span class="ph">${w}</span>` : `<span class="t">${esc(s.text).replace(/\n/g, '<br>')}</span>`;
    const top = !bibleSlide && !isCustomLabel(s.label) && state.look && state.look.songValign === 'top';
    return `<button class="dk-thumb ${on ? 'on' : ''}" data-i="${i}"><span class="tag ${tagClass(s)}">${esc(s.label)}${s.part ? ' <em>(' + esc(s.part) + ')</em>' : ''}</span>
      <span class="num">${i + 1}</span><span class="scr ${bibleSlide ? 'bible' : ''} ${top ? 'vtop' : ''}">${body}</span></button>`;
  }
  function dkPreview() {
    const v = itemView, grid = $('#dkGrid');
    $('#dkPvLive').hidden = !v;
    $('#dkPvAdd').hidden = !v || v.schedIndex >= 0;
    if (!v) {
      $('#dkPvTitle').textContent = 'Preview'; $('#dkPvSub').textContent = '';
      grid.innerHTML = '<div class="dk-empty full">Tap an item in the schedule, a song or a passage to see its slides here.<br>Tap a slide to show it.</div>';
      return;
    }
    $('#dkPvTitle').textContent = v.title; $('#dkPvSub').textContent = v.sub || '';
    const li = itemLiveIndex();
    grid.innerHTML = v.slides.length ? v.slides.map((s, i) => dkThumb(s, i, i === li)).join('') : '<div class="dk-empty full">This item has no slides.</div>';
  }
  function dkMarkPreview() {
    const li = itemLiveIndex();
    $$('#dkGrid .dk-thumb').forEach(b => b.classList.toggle('on', +b.dataset.i === li));
    scrollInto($('#dkGrid'), $('#dkGrid .dk-thumb.on'));
  }
  $('#dkGrid').addEventListener('click', e => { const s = e.target.closest('.dk-thumb'), v = itemView; if (s && v) cmd('goLive', { ...itemArgs(v), index: +s.dataset.i }, s); });
  $('#dkPvLive').onclick = e => { const v = itemView; if (v) cmd('goLive', { ...itemArgs(v), index: 0 }, e.currentTarget); };
  $('#dkPvAdd').onclick = e => { const v = itemView; if (v && v.schedIndex < 0) cmd('add', { item: v.item }, e.currentTarget, () => toast('Added “' + v.title + '” to the schedule')); };

  /* ---- Live: the slide on black, the buttons, the item's slides, what comes next ---- */
  function dkLiveHead() {
    const L = state.live, mode = state.mode;
    $('#dkLiveSub').textContent = L ? `${L.title} · ${L.index + 1}/${L.slides.length}` : 'Nothing live';
    const shownMode = L ? mode : (mode === 'live' || mode === 'clear' ? '' : mode);
    $$('#dkSeg [data-m]').forEach(b => b.classList.toggle('on', shownMode === b.dataset.m));
    const badge = MODE_BADGE[shownMode] || '';
    $('#dkBadge').textContent = badge; $('#dkBadge').hidden = !badge;
  }
  // The computer's own slide drawing (js/output.js), in the computer's fonts and text settings — on black, without the
  // background or any picture (none is sent to the tablet), like the stage window.
  function dkMonitor() {
    if (!window.CMOutput) return;
    if (!mon) mon = new CMOutput.Display($('#dkMon'), { animate: false, muted: true, stillBackground: true });
    const L = state.live, k = state.look || {};
    let slide = state.slide;
    if (slide === undefined) slide = L && L.slides[L.index] ? { lines: String(L.slides[L.index].text || '').split('\n') } : null;   // computers before 17.5.1
    const theme = { bg: '#000000', fg: '#ffffff', bgImage: '', bgVideo: '', dim: 0, shadow: false, fade: 0,
      font: k.font || FONT, maxFont: k.maxFont || 96, align: k.align || 'center', bibleAlign: k.bibleAlign || 'left', songValign: k.songValign || 'center',
      uppercase: !!k.uppercase, verseNumbers: k.verseNumbers !== false, showFooter: k.showFooter !== false, compress: !!k.compress,
      churchName: k.churchName || $('#church').textContent, logoImage: k.logo ? 'none' : '' };
    const mode = L ? state.mode : (state.mode === 'live' ? 'clear' : state.mode);
    const msg = state.fn && state.fn.msg && state.fn.msg.on ? state.fn.msg.text : '';
    mon.render({ slide: slide || null, mode, msg }, theme);
    const c = mode === 'live' && slide && slide.custom;
    const ph = c && (c.layout === 'image' || c.layout === 'video') ? (c.layout === 'video' ? '▶ Video' : 'Picture') : '';
    $('#dkMonPh').textContent = ph; $('#dkMonPh').hidden = !ph;
  }
  function firstLine(s) {
    const w = picWord(s); if (w) return w;
    const t = String(s.text || '');
    return (isBibleLabel(s.label) ? t.replace(/^\d+\s+/, '') : t).split('\n')[0];
  }
  function dkLiveList() {
    const L = state.live, box = $('#dkLive');
    if (!L) { box.innerHTML = '<div class="dk-empty">Tap a slide in the preview to show it.</div>'; return; }
    box.innerHTML = L.slides.map((s, i) => `<button class="dk-lrow ${i === L.index ? 'on' : ''}" data-i="${i}"><span class="tag ${tagClass(s)}">${esc(s.label)}${s.part ? ' (' + esc(s.part) + ')' : ''}</span><span class="first">${esc(firstLine(s))}</span></button>`).join('');
    scrollInto(box, box.querySelector('.dk-lrow.on'));
  }
  function dkMarkLive() {
    const L = state.live, idx = L ? L.index : -1, box = $('#dkLive');
    $$('#dkLive .dk-lrow').forEach(b => b.classList.toggle('on', +b.dataset.i === idx));
    scrollInto(box, box.querySelector('.dk-lrow.on'));
  }
  function dkUpNext() {
    const L = state.live, list = state.schedule || [];
    let next = null;
    if (L && L.schedIndex >= 0) for (let j = L.schedIndex + 1; j < list.length; j++) if (list[j].type !== 'section') { next = list[j]; break; }
    $('#dkUpNext').innerHTML = next ? `Up next: <b>${esc(next.title)}</b>` : '';
  }
  // Something else went live: the preview follows it when it showed the item that was live (as on the computer), or
  // shows it when the preview was empty; Tithes ends when something other than scripture goes live (as on the computer).
  function dkLiveChanged(f) {
    const L = state.live;
    if (L && L.type && L.type !== 'bible' && bible.id2 === 'tithes') { bible.id2 = ''; dkBib2(); }
    if (L && L.type === 'bible') { if (drawer.open && drawer.tab === 'bible') dkLoadHistory(); else if (bible.hist) bible.hist = null; }
    if (L && L.schedIndex >= 0 && (!itemView || (itemView.schedIndex >= 0 && itemView.schedIndex === f.prevSched && L.schedIndex !== f.prevSched))) openItem({ schedIndex: L.schedIndex }, true);
  }
  $('#dkLive').addEventListener('click', e => { const b = e.target.closest('.dk-lrow'); if (b) cmd('goto', { index: +b.dataset.i, title: state.live ? state.live.title : null }, b); });
  $('#dkPrev').onclick = e => cmd('prev', {}, e.currentTarget);
  $('#dkNext').onclick = e => cmd('next', {}, e.currentTarget);
  $$('#dkSeg [data-m]').forEach(b => b.onclick = () => cmd('mode', { m: b.dataset.m }, b));
  $('#dkSeg [data-bg]').onclick = e => cmd('bgRandom', {}, e.currentTarget);

  /* ---- The drawer: Songs, Scripture, Function ---- */
  function dkDrawer() {
    document.body.classList.toggle('dk-open', drawer.open);
    $('#desk').style.setProperty('--dh', drawer.h + '%');
    $$('#dkTabs [data-t]').forEach(b => b.classList.toggle('on', drawer.open && b.dataset.t === drawer.tab));
    ['songs', 'bible', 'fn'].forEach(t => { $('#dk-' + t).hidden = !(drawer.open && drawer.tab === t); });
    $('#dkFold').textContent = drawer.open ? '▾ Fold' : '▴ Open';
  }
  function dkTab(t) {
    if (drawer.open && drawer.tab === t) drawer.open = false;   // the open tab tapped again: fold
    else {
      if (t !== 'bible' && bible.id2 === 'tithes') { bible.id2 = ''; dkBib2(); }   // leaving Scripture ends Tithes (as on the computer)
      drawer.tab = t; drawer.open = true;
    }
    dkDrawer();
    if (drawer.open) dkShowTab();
  }
  function dkShowTab() {
    if (drawer.tab === 'songs' && !$('#dkSongList').dataset.loaded) dkSearchSongs();
    if (drawer.tab === 'bible') {
      if (!bible.list.length) loadBibles(); else { dkBib1(); dkBib2(); dkBooks(); dkChaps(); dkVerses(); dkScrollBible(); }
      if (bible.hist === null) dkLoadHistory(); else dkHist();
    }
    if (drawer.tab === 'fn') renderFn();
  }
  $$('#dkTabs [data-t]').forEach(b => b.onclick = () => dkTab(b.dataset.t));
  $('#dkFold').onclick = () => { if (drawer.open) { drawer.open = false; dkDrawer(); } else dkTab(drawer.tab); };
  // The top edge: dragged up or down (pulled right down, the drawer folds). The size is kept on this tablet.
  (function () {
    const sp = $('#dkSplit');
    let drag = null;
    sp.addEventListener('pointerdown', e => {
      if (!drawer.open) return;
      e.preventDefault();
      try { sp.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      const r = $('#desk').getBoundingClientRect();
      const upright = window.matchMedia('(orientation: portrait)').matches;
      const keep = (upright ? $('.dk-live').offsetHeight : 0) + 170;   // the schedule and preview keep some room
      drag = { r, h: drawer.h, pct: null, max: Math.max(DH_MIN, Math.min(DH_MAX, (r.height - keep) / r.height * 100)) };
      sp.classList.add('drag');
    });
    sp.addEventListener('pointermove', e => {
      if (!drag) return;
      drag.pct = (drag.r.bottom - e.clientY) / drag.r.height * 100;
      drawer.h = Math.round(Math.max(DH_MIN, Math.min(drag.max, drag.pct)) * 10) / 10;
      $('#desk').style.setProperty('--dh', drawer.h + '%');
    });
    const end = () => {
      if (!drag) return;
      sp.classList.remove('drag');
      if (drag.pct !== null && drag.pct < DH_MIN - 8) { drawer.h = drag.h; drawer.open = false; dkDrawer(); }
      drag = null;
      try { localStorage.setItem(DRAWER_KEY, String(drawer.h)); } catch (e) { /* ignore */ }
    };
    sp.addEventListener('pointerup', end);
    sp.addEventListener('pointercancel', end);
  })();

  /* ---- Songs: the computer's song table; tap a song for its slides, + adds it to the schedule ---- */
  let dkSongTimer = 0, dkSongs = [];
  async function dkSearchSongs() {
    const box = $('#dkSongList');
    try {
      const list = await req('songs', { q: $('#dkSongQ').value });
      dkSongs = list; box.dataset.loaded = '1';
      $('#dkSongs').classList.toggle('nofirst', !list.some(s => 'first' in s));   // computers before 17.5.1 send no first line
      box.innerHTML = list.length ? list.map(s => `<div class="dk-srow" data-id="${esc(s.id)}"><span class="t">${esc(s.title)}</span><span class="a">${esc(s.artist)}</span><span class="f">${esc(s.first || '')}</span>
        <span><button class="mini" data-add title="Add to the schedule">${svg('plus')}</button></span></div>`).join('') : '<div class="dk-empty">No songs found.</div>';
      $('#dkSongHint').textContent = list.length >= 80 ? 'The first 80 — type to find others' : '';
      dkMarkSongs();
    } catch (e) { toast(e.message); }
  }
  function dkMarkSongs() {
    const sel = itemView && itemView.item && itemView.item.type === 'song' ? itemView.item.songId : null;
    $$('#dkSongList .dk-srow').forEach(r => r.classList.toggle('sel', r.dataset.id === sel));
  }
  $('#dkSongQ').addEventListener('input', () => { clearTimeout(dkSongTimer); dkSongTimer = setTimeout(dkSearchSongs, 250); });
  $('#dkSongList').addEventListener('click', e => {
    const r = e.target.closest('.dk-srow'); if (!r) return;
    const s = dkSongs.find(x => x.id === r.dataset.id) || {};
    const add = e.target.closest('[data-add]');
    if (add) { cmd('add', { item: { type: 'song', songId: r.dataset.id, title: s.title || '', artist: s.artist || '' } }, add, () => toast('Added “' + (s.title || 'the song') + '” to the schedule')); return; }
    openItem({ item: { type: 'song', songId: r.dataset.id }, schedIndex: -1 });
  });

  /* ---- Scripture: translation (and a second one, or Tithes), books, chapters, verses and the history ---- */
  // 1.4.2: grouped by language when the computer says each translation's language (Settings → Bible)
  function bibleOpts(list) {
    const opt = b => `<option value="${esc(b.id)}">${esc(b.abbr)}</option>`;
    if (!list.some(b => b.lang)) return list.map(opt).join('');
    const groups = [];
    list.forEach(b => { const k = b.lang || 'Other'; let g = groups.find(x => x.k === k); if (!g) { g = { k, list: [] }; groups.push(g); } g.list.push(b); });
    groups.sort((a, b) => (a.k === 'Other') - (b.k === 'Other') || a.k.localeCompare(b.k));
    return groups.map(g => `<optgroup label="${esc(g.k)}">${g.list.map(opt).join('')}</optgroup>`).join('');
  }
  function dkBib1() { $('#dkBib1').innerHTML = bibleOpts(bible.list); $('#dkBib1').value = bible.id; }
  function dkBib2() {
    const sel = $('#dkBib2'), first = bible.list.find(b => b.id === bible.id);
    const can = bible.list.some(b => 'pair' in b);   // 17.5.1 computers say which translations can stand side by side
    const tithes = !!(state.look && state.look.tithes);
    sel.hidden = !can || !bible.list.length;
    const pairs = can && first && first.pair ? bible.list.filter(b => b.pair && b.id !== bible.id) : [];
    if (!can || (bible.id2 && bible.id2 !== 'tithes' && !pairs.some(b => b.id === bible.id2)) || (bible.id2 === 'tithes' && !tithes)) bible.id2 = '';
    sel.innerHTML = '<option value="">None</option>' + bibleOpts(pairs) +
      (tithes ? '<option disabled>──────</option><option value="tithes">Tithes</option>' : '');
    sel.value = bible.id2;
    sel.classList.toggle('set', !!bible.id2);
  }
  function dkBooks() {
    const groups = [['Old Testament', b => b.n <= 39], ['New Testament', b => b.n >= 40 && b.n <= 66], ['Other books', b => b.n > 66]];
    $('#dkBooks').innerHTML = groups.map(g => {
      const bs = bible.books.filter(g[1]);
      return bs.length ? `<h5>${g[0]}</h5>` + bs.map(b => `<button data-b="${b.n}" class="${b.n === bible.book ? 'on' : ''}">${esc(b.name)}</button>`).join('') : '';
    }).join('');
  }
  function dkChaps() {
    const b = bible.books.find(x => x.n === bible.book);
    $('#dkChaps').innerHTML = b ? `<h5>${esc(b.name)}</h5><div class="dk-chgrid">${b.chapters.map(c => `<button data-c="${c}" class="${c === bible.chapter ? 'on' : ''}">${c}</button>`).join('')}</div>` : '';
  }
  function dkVerses() {
    const box = $('#dkVerses'), d = bible.data, r = bible.results;
    if (r) {
      box.innerHTML = `<div class="dk-vhead"><h4>${r.total} result${r.total === 1 ? '' : 's'}</h4><span>${r.total > r.results.length ? 'the first ' + r.results.length + ' · ' : ''}tap one to open it</span><button class="dbtn" data-back>‹ Back</button></div>` +
        r.results.map(x => `<button class="dk-res" data-b="${x.book}" data-c="${x.chapter}" data-v="${x.verse}"><b>${esc(x.bookName)} ${x.chapter}:${x.verse}</b>${esc(x.text)}</button>`).join('');
      return;
    }
    if (!d) { box.innerHTML = '<div class="dk-empty">Loading…</div>'; return; }
    const ab = d.abbr || ((bible.list.find(b => b.id === d.bibleId) || {}).abbr) || '';
    box.innerHTML = `<div class="dk-vhead"><h4>${esc(d.bookName)} ${d.chapter}</h4><span>${esc(ab)} · tap a verse, then another for a range · double-tap to show it</span></div>
      <div class="dk-vlist">${d.verses.map(v => `<div class="vs ${bible.from && v.n >= bible.from && v.n <= bible.to ? 'sel' : ''}" data-v="${v.n}"><span class="vn">${v.n}</span><span class="vt">${esc(v.t)}</span></div>`).join('')}</div>`;
  }
  function dkMarkVerses() { $$('#dkVerses .vs').forEach(x => x.classList.toggle('sel', !!bible.from && +x.dataset.v >= bible.from && +x.dataset.v <= bible.to)); }
  function dkScrollBible() {
    if (!tablet || !drawer.open || drawer.tab !== 'bible') return;
    scrollInto($('#dkBooks'), $('#dkBooks .on'), true);
    scrollInto($('#dkChaps'), $('#dkChaps .on'), true);
    const v = $('#dkVerses .vs.sel');
    if (v) scrollInto($('#dkVerses'), v, true); else $('#dkVerses').scrollTop = 0;
  }
  async function dkLoadHistory() {
    try { bible.hist = await req('history', {}); } catch (e) { bible.hist = false; }   // computers before 17.5.1 keep theirs to themselves
    dkHist();
  }
  function dkHist() {
    const box = $('#dkHist'), list = bible.hist;
    $('#dkScrip').classList.toggle('nohist', list === false);
    if (!list) { box.innerHTML = list === null ? '<div class="dk-hhead">History</div>' : ''; return; }
    const L = state.live, live = L && L.type === 'bible' ? L : null;
    box.innerHTML = `<div class="dk-hhead">History${list.length ? ' · ' + list.length : ''}</div>` + (list.length
      ? list.map((h, i) => `<button class="hrow ${live && live.title === h.label && String(live.sub || '').indexOf(h.abbr) === 0 ? 'is-live' : ''}" data-h="${i}">
          <b>${esc(h.label)}<small>${esc(h.abbr)}</small><span class="hw">${esc(when(h.at))}</span></b><span class="ht">${esc(h.text)}</span></button>`).join('')
      : '<div class="dk-empty left">Passages shown appear here — the last 100, newest first. Tap one to see it again; double-tap to show it.</div>');
  }
  async function dkFind() {
    const q = $('#dkRef').value.trim(); if (!q) return;
    $('#dkRef').blur();
    try {
      const r = await req('ref', { bibleId: bible.id, q });
      if (r.results) { bible.results = r; dkVerses(); $('#dkVerses').scrollTop = 0; return; }
      bible.results = null; bible.book = r.book; dkBooks();
      await loadChapter(r.chapter, r.from, r.to);
      if (bible.from) openItem({ item: bibleItem(true), schedIndex: -1 });
      if (autoShow.on && bible.from) showPassage(true);   // 1.0.0: Auto show
    } catch (err) { toast(err.message); }
  }
  $('#dkFind').onclick = dkFind;
  $('#dkRef').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); dkFind(); } });
  $('#dkBib1').onchange = async () => { bible.id = $('#dkBib1').value; bible.results = null; $('#bibleSel').value = bible.id; dkBib2(); try { await loadBooks(); } catch (e) { toast(e.message); } };
  $('#dkBib2').onchange = () => { bible.id2 = $('#dkBib2').value; dkBib2(); if (bible.from) openItem({ item: bibleItem(true), schedIndex: -1 }); };
  $('#dkBooks').addEventListener('click', e => {
    const b = e.target.closest('[data-b]'); if (!b) return;
    bible.book = +b.dataset.b; bible.results = null;
    dkBooks(); fillChapters(); loadChapter(1, 0, 0);
  });
  $('#dkChaps').addEventListener('click', e => { const c = e.target.closest('[data-c]'); if (c) { bible.results = null; loadChapter(+c.dataset.c, 0, 0); } });
  $('#dkVerses').addEventListener('click', e => {
    if (e.target.closest('[data-back]')) { bible.results = null; dkVerses(); dkScrollBible(); return; }
    const r = e.target.closest('.dk-res');
    if (r) {
      bible.results = null; bible.book = +r.dataset.b; dkBooks(); fillChapters();
      loadChapter(+r.dataset.c, +r.dataset.v, +r.dataset.v).then(() => { if (bible.from) openItem({ item: bibleItem(true), schedIndex: -1 }); });
      return;
    }
    const v = e.target.closest('.vs'); if (!v) return;
    const n = +v.dataset.v;
    if (bible.from && bible.from === bible.to && n > bible.from) bible.to = n;   // a second verse after one: the range
    else { bible.from = n; bible.to = n; }
    dkMarkVerses(); renderChapter();
    openItem({ item: bibleItem(true), schedIndex: -1 });   // the passage in the preview
  });
  $('#dkVerses').addEventListener('dblclick', e => { const v = e.target.closest('.vs'); if (v && bible.from) cmd('goLive', { item: bibleItem(true), schedIndex: -1, index: 0 }, v); });
  $('#dkHist').addEventListener('click', e => { const h = e.target.closest('.hrow'); if (h && bible.hist && bible.hist[+h.dataset.h]) openItem({ item: bible.hist[+h.dataset.h].item, schedIndex: -1 }); });
  $('#dkHist').addEventListener('dblclick', e => { const h = e.target.closest('.hrow'); if (h && bible.hist && bible.hist[+h.dataset.h]) cmd('goLive', { item: bible.hist[+h.dataset.h].item, schedIndex: -1, index: 0 }, h); });

  /* ---------- Function (17.5): the computer's message and countdown timer — the tablet's drawer ---------- */
  function renderFn() {
    const f = state.fn;
    $('#app .modes [data-bg]').hidden = !f;   // a computer before 17.5 has no Function tab, and no random background
    $('#dkSeg [data-bg]').hidden = !f; $('#dkSeg').classList.toggle('nobg', !f);
    $('#dkTabFn').hidden = !f;
    if (!f && drawer.tab === 'fn') { drawer.tab = 'songs'; if (tablet) { dkDrawer(); if (drawer.open) dkShowTab(); } }
    if (!f) return;
    const msg = f.msg || {}, t = f.timer || {}, on = !!(t.run || t.dur);
    const left = on ? (t.run ? t.left - (Date.now() - fnAt) : t.left) : 0;
    // the tab's badge (seen with the drawer folded too): the message and the timer at a glance, as on the computer
    const badge = [msg.on || (f.stageMsg && f.stageMsg.on) ? 'MSG' : '', on ? fmt(left) : ''].filter(Boolean).join(' · ');
    const bd = $('#dkFnBadge'); bd.hidden = !badge; bd.textContent = badge; bd.classList.toggle('over', on && left < 0);
    if (!tablet || !drawer.open || drawer.tab !== 'fn') return;
    const box = $('#fnMsg');
    if (document.activeElement !== box && box._shown !== msg.text) { box.value = msg.text || ''; box._shown = msg.text; }
    $('#fnMsgState').textContent = msg.on ? '● On screen' : '';
    $('#fnShow').textContent = msg.on ? 'Update message' : 'Show message';
    $('#fnHide').disabled = !msg.on;
    // 1.4.2: the Stage's own message (computers before it don't send one: the card stays hidden)
    const sm = f.stageMsg, sbox = $('#fnStageMsg');
    $('#fnStageCard').hidden = !sm;
    if (sm) {
      if (document.activeElement !== sbox && sbox._shown !== sm.text) { sbox.value = sm.text || ''; sbox._shown = sm.text; }
      $('#fnStageState').textContent = sm.on ? '● On the Stage' : '';
      $('#fnStageShow').textContent = sm.on ? 'Update message' : 'Show on the Stage';
      $('#fnStageHide').disabled = !sm.on;
    }
    $('#fnClock').textContent = on ? fmt(left) : '0:00';
    $('#fnClock').className = 'fn-clock' + (!on ? ' idle' : left < 0 ? ' over' : left <= 60000 ? ' warn' : '') + (on && !t.run ? ' paused' : '');
    $('#fnTimerState').textContent = !on ? '' : t.run ? (left < 0 ? '● Over time' : '● Running') : 'Paused';
    $('#fnPause').textContent = on && !t.run ? 'Resume' : 'Pause';
    $('#fnPause').disabled = $('#fnReset').disabled = !on;
  }
  // the countdown on the tablet ticks only while it runs (17.5.2: nothing is redrawn twice a second for nothing)
  setInterval(() => { const t = state.fn && state.fn.timer; if (tablet && t && t.run) renderFn(); }, 500);
  $('#fnShow').onclick = e => { const text = $('#fnMsg').value.replace(/\s+/g, ' ').trim(); if (!text) { toast('Type the message first'); return; } $('#fnMsg')._shown = text; cmd('msg', { on: true, text }, e.currentTarget); };
  $('#fnHide').onclick = e => cmd('msg', { on: false }, e.currentTarget);
  $('#fnStageShow').onclick = e => { const text = $('#fnStageMsg').value.replace(/\s+/g, ' ').trim(); if (!text) { toast('Type the message for the Stage first'); return; } $('#fnStageMsg')._shown = text; cmd('msg', { on: true, text, to: 'stage' }, e.currentTarget); };
  $('#fnStageHide').onclick = e => cmd('msg', { on: false, to: 'stage' }, e.currentTarget);
  $('#fnPresets').addEventListener('click', e => { const b = e.target.closest('[data-min]'); if (b) cmd('timer', { op: 'start', ms: +b.dataset.min * 60000 }, b); });
  $('#fnPause').onclick = e => cmd('timer', { op: 'pause' }, e.currentTarget);
  $('#fnReset').onclick = e => cmd('timer', { op: 'reset' }, e.currentTarget);
  $$('#dk-fn [data-add]').forEach(b => b.onclick = () => cmd('timer', { op: 'add', ms: +b.dataset.add * 1000 }, b));

  /* ---------- Phone or tablet layout ---------- */
  function applyLayout() {
    const was = tablet;
    tablet = tabletQ.matches;
    document.body.classList.toggle('tablet', tablet);
    if (tablet === was) return;
    if (tablet) { if (ready) deskAll(); else dkDrawer(); }
    else { const t = tab === 'item' && !itemView ? 'live' : tab; tab = ''; showTab(t || 'live'); }
  }
  // 17.7.4: the version of the remote page (it comes from the website)
  document.querySelectorAll('.app-ver').forEach(p => { p.textContent = 'WorshipLink ' + (window.CM_VERSION || ''); });
  $('#church').title = 'WorshipLink ' + (window.CM_VERSION || '');
  applyLayout();
  if (tabletQ.addEventListener) tabletQ.addEventListener('change', applyLayout); else tabletQ.addListener(applyLayout);

  connect();
})();
