/* Phone / tablet remote — control-computer side.
   Phones open remote.html (QR code), connect peer-to-peer (WebRTC via PeerJS) and send commands.
   A 4-digit PIN is required, so only people who can see the control screen can connect.
   1.4.2: screens showing the output (TV page, tv.html) connect the same way, as watchers: a phone or tablet that scanned
   the TV window's QR code (then mirrored to the TV), or a smart TV's browser at this computer's short address (desktop
   app, Wi-Fi). They get the theme, its pictures and the slide, as the 6-digit TV code and Chromecast did before.
   1.4.2 (Connect): the TV and Phone remote windows became one, WorshipLink Connect: one QR code, link and PIN that opens
   connect.html, where a phone, tablet or TV chooses what it is for (Main Screen, Stage, Remote, the stream window, a
   phone camera); then each part with its own link, the devices connected and how fast they answer (the pings carry the
   time a ping took, rtt). The Stage screens get the Stage's own message, and the Tithes slide without the giving details. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const LS = { on: 'cm-remote-on', id: 'cm-remote-id', pin: 'cm-remote-pin' };
  let api = null, peer = null, status = 'off', statusMsg = '', retries = 0, retryTimer = null;
  let reTimer = null, reTries = 0, idWaitSince = 0;
  const clients = new Set();       // authorised DataConnections (phones)
  const ltClients = new Set();     // lower-third pages (OBS Browser Source): they only receive the live slide
  const tvClients = new Set();     // 1.4.2: screens showing the output (TV page): they only receive it
  const TV = { on: 'cm-tv-on', via: 'cm-tv-via' };
  let tvLast = null;               // the output now ({ st, th }), for a screen that joins
  // the internet link runs for the phone remote, and (1.4.2) for screens when the TV is on
  const tvOn = () => localStorage.getItem(TV.on) === '1';
  const wantPeer = () => localStorage.getItem(LS.on) === '1' || (tvOn() && CMOutput.hasSite());
  let notifyTimer = null, rev = 0;
  /* 17.4.2 — phones that say v:2 in their hello get:
       ping/pong every few seconds (both sides notice a dead link; the pong says which state they should have),
       button presses with an id, confirmed with an ack and run once even when the phone sends them again after a drop,
       and state as parts: the slide position always (tiny), the live item's slides and the schedule only when changed.
     Older phones get what they always got. */
  const seen = new Map();          // phone id → ids of its recent presses

  const rnd = (n, chars) => Array.from(crypto.getRandomValues(new Uint32Array(n)), x => chars[x % chars.length]).join('');
  const newId = () => 'cmp-' + rnd(14, 'abcdefghijkmnpqrstuvwxyz23456789');
  const newPin = () => rnd(4, '0123456789');
  function ids() {
    let id = localStorage.getItem(LS.id), pin = localStorage.getItem(LS.pin);
    if (!id) { id = newId(); localStorage.setItem(LS.id, id); }
    if (!pin) { pin = newPin(); localStorage.setItem(LS.pin, pin); }
    return { id, pin };
  }
  const remoteUrl = () => { const { id, pin } = ids(); return CMOutput.siteURL('remote.html').split('#')[0] + `#id=${id}&pin=${pin}`; };

  /* 1.0.0: the desktop app also answers phones straight over the church Wi-Fi (its lan.js: a small web server on this
     computer). A phone opens http://<this computer>:<port>/remote and stays connected when the internet drops. Those
     phones arrive here as connections like the internet ones (same hello, PIN, commands); `_lan` marks them. The
     website can't do this (a web page can't be reached on the Wi-Fi), so it keeps the internet link only. */
  const LAN = window.cmDesktop && window.cmDesktop.lan;
  let lanInfo = null, lanStarting = false;
  const lanConns = new Map();
  const viaKey = 'cm-remote-via';
  const showVia = () => (LAN && lanInfo && lanInfo.addresses && lanInfo.addresses.length && localStorage.getItem(viaKey) !== 'internet' ? 'wifi' : 'internet');
  // 1.0.0 (sixth round): the address in the link — the first one (the one this computer uses), or another chosen in the
  // dialog when the phones are on a different network than that
  const addrKey = 'cm-remote-addr';
  const lanAddr = () => { const list = (lanInfo && lanInfo.addresses) || [], pick = localStorage.getItem(addrKey); return list.includes(pick) ? pick : list[0]; };
  const lanUrl = () => { const { id, pin } = ids(); return `http://${lanAddr()}:${lanInfo.port}/remote#id=${id}&pin=${pin}`; };
  const shownUrl = () => (showVia() === 'wifi' ? lanUrl() : remoteUrl());
  function devName(agent) {
    const a = String(agent || '');
    return /iPad/.test(a) || (/Macintosh/.test(a) && /Mobile/.test(a)) ? 'iPad' : /iPhone/.test(a) ? 'iPhone'
      : /Android/.test(a) ? (/Mobile/.test(a) ? 'Android phone' : 'Android tablet') : /Windows/.test(a) ? 'Windows' : /Mac/.test(a) ? 'Mac'
        : /CrOS/.test(a) ? 'Chromebook' : /Linux/.test(a) ? 'Linux' : 'Device';
  }
  function startLan() {
    if (!LAN || lanStarting || lanInfo) return;
    lanStarting = true;
    LAN.start().then(i => { lanInfo = i; }, () => { lanInfo = null; }).then(() => { lanStarting = false; render(); });
  }
  function stopLan() {
    // 1.4.0: the lower third for OBS (and its server) carries on when the phone remote is turned off; 1.4.2: so do the
    // screens (TV) while the TV is on. Phones on the Wi-Fi go.
    lanConns.forEach((c, id) => { if (c._lt || (c._tv && tvOn())) return; try { c.close(); } catch (e) { /* ignore */ } drop(c); lanConns.delete(id); });
    stopLanIfIdle();
  }
  // the app's server stops when nothing uses it any more (phone remote, TV, cameras, the lower third for OBS)
  function stopLanIfIdle() {
    if (LAN && localStorage.getItem(LS.on) !== '1' && !tvOn() && !(window.CMCameras && CMCameras.usesLan) && localStorage.getItem(LT_LAN) !== '1') { LAN.stop(); lanInfo = null; }
  }
  if (LAN) {
    LAN.onOpen((id, meta) => {
      if (meta && (meta.path === '/camws' || meta.path === '/camio')) return;   // 1.4.0: a camera link (1.4.1: or a phone camera the Wi-Fi way) (cameras.js)
      const h = {};
      const c = { open: true, _lan: true, _local: /^(127\.|::1$|::ffff:127\.)/.test(String((meta && meta.address) || '')), _dev: devName(meta && meta.agent),
        send: t => LAN.send(id, t), close: () => { c.open = false; LAN.drop(id); },
        on: (ev, fn) => { (h[ev] = h[ev] || []).push(fn); }, _emit: (ev, a) => (h[ev] || []).forEach(fn => fn(a)) };
      lanConns.set(id, c);
      // 1.4.2: what it may do is decided by its hello (phones: the remote on; screens: the TV on; the lower third: the PIN)
      handle(c);
    });
    LAN.onMessage((id, text) => { const c = lanConns.get(id); if (c) c._emit('data', text); });
    LAN.onClose(id => { const c = lanConns.get(id); if (!c) return; lanConns.delete(id); c.open = false; c._emit('close'); });
  }

  function setStatus(s, msg) { status = s; statusMsg = msg || ''; render(); }

  function start() {
    startLan();
    if (typeof Peer === 'undefined') { setStatus('error', 'Remote library failed to load'); return; }
    stopPeer();
    const { id } = ids();
    const cfg = (window.CM_CONFIG && CM_CONFIG.peer) ? { ...CM_CONFIG.peer, debug: 0 } : { debug: 0 };
    setStatus('starting', 'Connecting to the remote service…');
    const p = peer = new Peer(id, cfg);
    p.on('open', () => { if (p !== peer) return; retries = 0; reTries = 0; idWaitSince = 0; setStatus('ready', ''); });
    p.on('connection', conn => { if (p === peer) handle(conn); });
    // The remote service only introduces phones to this computer; once connected, a phone talks to it directly. So when
    // the link to the service drops (it does, on the free service and on mobile networks), connected phones carry on:
    // reconnect quietly so that new phones can join, and never close the phones for it (before 17.4.2 the peer was
    // destroyed and started again, which disconnected every phone).
    p.on('disconnected', () => { if (p !== peer || !wantPeer()) return; setStatus('starting', 'Reconnecting to the remote service…'); reconnectSoon(p); });
    // 1.4.1: PeerJS reports an error before it gives up (closes itself): whether it did is looked at a moment later.
    // Before, it never had yet, so a link refused at the start (in use a moment ago) was never tried again.
    p.on('error', err => setTimeout(() => {
      if (p !== peer) return;
      if (err.type === 'unavailable-id') {
        if (!p.destroyed) return;   // a reconnect was refused: 'disconnected' tries again later; connected phones carry on
        // Usually this computer's own earlier link, which the service keeps for up to a minute after a drop: wait for it.
        if (!idWaitSince) idWaitSince = Date.now();
        const long = Date.now() - idWaitSince > 75000;
        setStatus('error', long ? 'The remote is already running in another window of this app. Close the other window, then click “Restart”.'
          : 'Waiting for the remote service to free this computer’s link (in use a moment ago)…');
        scheduleRetry(long ? 15000 : 4000);
        return;
      }
      if (!p.destroyed) return;   // a phone's connection failed, or only the link to the service dropped ('disconnected' handles that)
      setStatus('error', err.type === 'network' || err.type === 'server-error' || err.type === 'socket-error' || err.type === 'socket-closed'
        ? 'Cannot reach the remote service (internet needed for phones to find this computer). Retrying…'
        : 'Remote error: ' + (err.message || err.type));
      scheduleRetry();
    }, 0));
  }
  function reconnectSoon(p) {
    clearTimeout(reTimer);
    reTimer = setTimeout(() => {
      if (p !== peer || p.destroyed || !p.disconnected || !wantPeer()) return;
      try { p.reconnect(); } catch (e) { scheduleRetry(); }
    }, Math.min(15000, 1000 * Math.pow(2, reTries++)));   // 1, 2, 4, 8, 15 s…
  }
  function scheduleRetry(ms) {
    clearTimeout(retryTimer);
    if (!wantPeer()) return;
    retries++;
    retryTimer = setTimeout(start, ms || Math.min(30000, 2000 * retries));
  }
  function stopPeer() {
    clearTimeout(retryTimer); clearTimeout(reTimer);
    // the internet link's phones go with it; those on the Wi-Fi (1.0.0) don't depend on it and stay
    [...clients].forEach(c => { if (!c._lan) clients.delete(c); });
    [...ltClients].forEach(c => { if (!c._lan) ltClients.delete(c); });
    [...tvClients].forEach(c => { if (!c._lan) drop(c); });
    if (peer) { const p = peer; peer = null; try { p.destroy(); } catch (e) { /* ignore */ } }
  }

  function send(conn, obj) { try { if (conn.open) conn.send(JSON.stringify(obj)); } catch (e) { /* ignore */ } }
  // 17.5: a presentation slide shown whole on the stream needs its picture on the lower-third page. It is sent once per
  // page, in 30 KB pieces (a message on this link must stay small), and the state then names it '@<key>' — as the TV link does.
  const CHUNK = 30000;
  function picKey(v) { let h = 5381; for (let i = 0; i < v.length; i += 7) h = ((h * 33) ^ v.charCodeAt(i)) >>> 0; return 'p' + v.length.toString(36) + h.toString(36); }
  function sendLt(c, lt) {
    let msg = { t: 'lt', ...lt };
    const cu = lt.state && lt.state.slide && lt.state.slide.custom;
    if (cu && cu.image && cu.image.charAt(0) !== '@') {
      const key = picKey(cu.image);
      if (c._pic !== key) {
        const n = Math.ceil(cu.image.length / CHUNK);
        send(c, { t: 'img', key, n });
        for (let i = 0; i < n; i++) send(c, { t: 'chunk', key, i, d: cu.image.slice(i * CHUNK, (i + 1) * CHUNK) });
        c._pic = key;
      }
      msg = { ...msg, state: { ...lt.state, slide: { ...lt.state.slide, custom: { ...cu, image: '@' + key } } } };
    }
    send(c, msg);
  }
  function drop(conn) {
    ltClients.delete(conn);
    const was = tvClients.delete(conn) | clients.delete(conn);
    if (was) { render(); api.onClients(clients.size); }
  }

  /* ---------- 1.4.2: screens showing the output (TV page) ----------
     Each screen gets the theme, its pictures (in 30 KB pieces, only when they change) and the state — what it already
     has is noted on the connection, as the TV link did. A video slide shows its first picture (a screen can't fetch the
     video from Google Drive). */
  function sendPieces(c, key, val) {
    const n = Math.ceil(val.length / CHUNK);
    send(c, { t: 'img', key, n });
    for (let i = 0; i < n; i++) send(c, { t: 'chunk', key, i, d: val.slice(i * CHUNK, (i + 1) * CHUNK) });
  }
  function sendTVTo(c, st, th) {
    const had = c._tvs || (c._tvs = {});
    const { bgImage, logoImage, bgVideo, ...rest } = th;   // bgVideo: this computer's copy; a screen shows its picture
    const t = JSON.stringify(rest);
    if (had.theme !== t) { send(c, { t: 'theme', theme: rest }); had.theme = t; }
    for (const [key, val] of [['bgImage', bgImage || ''], ['logoImage', logoImage || '']]) {
      if (had[key] === val) continue;
      sendPieces(c, key, val); had[key] = val;
    }
    let state = st, cu = st.slide && st.slide.custom, pk = '';
    if (cu && cu.layout === 'video') { cu = { layout: 'image', heading: '', text: '', image: cu.poster || '' }; state = { ...st, slide: { ...st.slide, custom: cu } }; }
    if (cu && cu.image && cu.image.charAt(0) !== '@') {
      pk = 's:' + picKey(cu.image);
      if (had.pic !== pk) sendPieces(c, pk, cu.image);
      state = { ...state, slide: { ...state.slide, custom: { ...cu, image: '@' + pk } } };
    }
    const j = JSON.stringify(state);
    if (had.state !== j) { send(c, { t: 'state', state }); had.state = j; had.pic = pk; }
  }
  // 1.4.2: a Stage screen shows what the Stage window shows: the words in white on black (no background), no countdown
  // on screen (that is for the projector), the time and the countdown timer in its bar
  const stageTheme = th => ({ ...th, bg: '#000000', fg: '#ffffff', bgImage: '', bgVideo: '', dim: 0, shadow: false });
  // 1.4.2: the Stage's own message, and the Tithes slide with the verse only (CMOutput.forStage); the Main Screen's
  // screens never get the Stage's message
  // 1.4.2: and the Slide shape of its part (▾ beside Main Screen or Stage on this computer): with Match screen a phone,
  // tablet or TV fills its own screen (a tablet's 4:3, a phone's long screen); a TV page from before this ignores it
  const SHAPES = ['auto', '16:9', '16:10', '4:3'];
  const shapeOf = v => { let x = ''; try { x = localStorage.getItem(v === 'stage' ? 'cm-stage-shape' : 'cm-output-shape'); } catch (e) { /* ignore */ } return SHAPES.includes(x) ? x : 'auto'; };
  const sendView = (c, st, th) => (c._view === 'stage' ? sendTVTo(c, CMOutput.forStage(st), { ...stageTheme(th), shape: shapeOf('stage') })
    : sendTVTo(c, CMOutput.forMain(st), { ...th, shape: shapeOf('main') }));
  // the app calls this whenever the output changes (as it did for the TV link)
  function sendTV(st, th) { if (!st || !th) return; tvLast = { st, th }; tvClients.forEach(c => sendView(c, st, th)); }
  // 1.4.2: a Slide shape chosen on this computer reaches the screens at once
  function shapesChanged() { if (tvLast) tvClients.forEach(c => sendView(c, tvLast.st, tvLast.th)); }
  // the countdown timer (Function tab), for the Stage screens: how long is left, not the time it ends (a screen's
  // clock can be off by a minute; the time of day on a screen is its own)
  let tvTimer = null;
  function sendTimerTo(c) {
    const t = tvTimer || {}, left = t.run ? (t.end || 0) - Date.now() : (t.left || 0);
    send(c, { t: 'timer', run: !!t.run, left: Math.round(left), dur: t.dur || 0 });
  }
  function sendTimer(t) { tvTimer = t ? { ...t } : null; tvClients.forEach(c => { if (c._view === 'stage') sendTimerTo(c); }); }

  // State for a v2 phone: the parts that changed since the last message to it (everything when `full`).
  function parts() {
    const s = api.snapshot(), live = s.live ? { ...s.live } : null;
    if (live) delete live.index;
    // pos goes with every message (small): the position, since 17.5 the message and timer of the Function tab, and since
    // 17.5.1 the slide on the screen (its words) for a tablet's live monitor. look (the text settings) goes when it changes.
    return { s, pos: { mode: s.mode, index: s.live ? s.live.index : -1, bibleId: s.bibleId, fn: s.fn, slide: s.slide }, live, liveKey: JSON.stringify(live),
      schedKey: JSON.stringify(s.schedule), lookKey: JSON.stringify(s.look) };
  }
  function sendState(c, p, full) {
    if (!c._v2) { send(c, { t: 'state', ...p.s }); return; }
    const m = { t: 'state2', rev: ++rev, pos: p.pos };
    if (full || c._live !== p.liveKey) { m.live = p.live; c._live = p.liveKey; }
    if (full || c._sched !== p.schedKey) { m.schedule = p.s.schedule; c._sched = p.schedKey; }
    if (p.s.look && (full || c._look !== p.lookKey)) { m.look = p.s.look; c._look = p.lookKey; }
    c._rev = m.rev;
    send(c, m);
  }
  function ranBefore(cid, id) {
    let list = seen.get(cid);
    if (!list) { list = []; seen.set(cid, list); }
    if (list.includes(id)) return true;
    list.push(id); if (list.length > 64) list.shift();
    return false;
  }

  function handle(conn) {
    let authed = false;
    conn._seen = Date.now();
    // 1.4.2: a link that doesn't say who it is soon is let go (Wi-Fi links are no longer refused before their hello)
    setTimeout(() => { if (!authed && conn.open) { try { conn.close(); } catch (e) { /* ignore */ } } }, 15000);
    conn.on('data', async raw => {
      let m;
      try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return; }
      if (!m) return;
      conn._seen = Date.now();
      if (!authed) {
        // 1.4.2: a screen showing the output (TV page), while the TV is on. On the Wi-Fi no code is needed (a smart TV
        // types only the short address; it shows what is on the projector anyway); over the internet the PIN, as in
        // the QR code's link.
        if (m.t === 'hello' && m.role === 'tv') {
          if (tvOn() && (conn._lan || String(m.pin) === ids().pin)) {
            authed = true; conn._tv = true; conn._tvs = {}; tvClients.add(conn);
            conn._view = m.view === 'stage' ? 'stage' : 'projector';   // 1.4.2: the Projector code, or the Stage code
            // the page's own name for itself (a smart TV's browser reads as "Linux" to the Wi-Fi link)
            conn._dev = String(m.dev || '').slice(0, 30) || (conn._dev !== 'Device' && conn._dev) || 'Screen';
            send(conn, { t: 'welcome', church: api.churchName(), v: 2 });
            if (!tvLast && api.outputNow) tvLast = api.outputNow();
            if (tvLast) sendView(conn, tvLast.st, tvLast.th);
            if (conn._view === 'stage') sendTimerTo(conn);
            render();
          } else {
            send(conn, { t: 'denied', why: tvOn() ? 'pin' : 'off' });
            setTimeout(() => { try { conn.close(); } catch (e) { /* ignore */ } }, 400);
          }
          return;
        }
        // 1.4.1: over the Wi-Fi the id in the link is needed as well as the PIN (over the internet a phone needs it to reach
        // this computer at all; on the Wi-Fi, the PIN alone could be found by trying its 10,000 values)
        if (m.t === 'hello' && conn._lan && !conn._local && String(m.id || '') !== ids().id) { send(conn, { t: 'denied' }); setTimeout(() => { try { conn.close(); } catch (e) { /* ignore */ } }, 400); return; }
        if (m.t === 'hello' && (String(m.pin) === ids().pin || conn._local) && m.role === 'lowerthird') {
          conn._lt = true;
          authed = true; ltClients.add(conn);
          send(conn, { t: 'welcome', church: api.churchName(), v: 2 });
          sendLt(conn, api.lowerThird());
          return;
        }
        if (m.t === 'hello' && String(m.pin) === ids().pin && localStorage.getItem(LS.on) === '1') {
          authed = true; clients.add(conn);
          conn._v2 = m.v >= 2; conn._cid = String(m.cid || '').slice(0, 40);
          if (!conn._dev) conn._dev = String(m.dev || '').slice(0, 30) || 'Device';   // 1.0.0: for the list in the dialog
          send(conn, { t: 'welcome', church: api.churchName(), v: 2 });
          sendState(conn, parts(), true);
          render(); api.onClients(clients.size);
        } else {
          // 1.4.2: the right PIN while Connect is turned off: the phone waits, and comes back by itself when it is on again
          // (the app's server can stay on for the phone cameras, so a phone reaches it; before, it was told "wrong PIN")
          send(conn, { t: 'denied', why: m.t === 'hello' && String(m.pin) === ids().pin && localStorage.getItem(LS.on) !== '1' ? 'off' : 'pin' });
          setTimeout(() => conn.close(), 400);
        }
        return;
      }
      if (m.t === 'ping') {   // the phone checks the link; it gets its state again if it missed something
        if (typeof m.rtt === 'number' && m.rtt >= 0 && m.rtt < 60000) conn._rtt = Math.round(m.rtt);   // 1.4.2: for Connect
        send(conn, { t: 'pong', rev: conn._rev || 0 });
        if (clients.has(conn) && conn._v2 && m.rev !== conn._rev) sendState(conn, parts(), true);
        return;
      }
      if (ltClients.has(conn) || tvClients.has(conn)) return;   // the lower-third page and the screens (TV) only watch
      if (m.t === 'cmd') {
        if (m.id && conn._cid && ranBefore(conn._cid, m.id)) { send(conn, { t: 'ack', id: m.id }); return; }   // sent again after a drop: already done
        let error;
        try { api.command(m.op, m.args || {}); } catch (e) { error = e.message; }
        if (m.id) send(conn, { t: 'ack', id: m.id, error });
        else if (error) send(conn, { t: 'toast', msg: error });
      } else if (m.t === 'req') {
        let data, error;
        try { data = await api.request(m.op, m.args || {}); } catch (e) { error = e.message; }
        send(conn, { t: 'reply', id: m.id, data, error });
      }
    });
    conn.on('close', () => drop(conn));
    conn.on('error', () => drop(conn));
  }
  // v2 phones ping every few seconds: one that has gone quiet (phone off, out of Wi-Fi) is let go, so the count is right
  // and nothing is sent into a dead link. It connects again by itself when it comes back.
  setInterval(() => {
    const now = Date.now();
    clients.forEach(c => { if (c._v2 && now - c._seen > 15000) { try { c.close(); } catch (e) { /* ignore */ } drop(c); } });
    tvClients.forEach(c => { if (now - c._seen > 20000) { try { c.close(); } catch (e) { /* ignore */ } drop(c); } });   // screens ping too
  }, 5000);

  // Called by the app whenever live / schedule / mode changes.
  function notify() {
    if (!clients.size && !ltClients.size) return;
    clearTimeout(notifyTimer);
    notifyTimer = setTimeout(() => {
      if (clients.size) { const p = parts(); clients.forEach(c => sendState(c, p, false)); }
      if (ltClients.size) { const lt = api.lowerThird(); ltClients.forEach(c => sendLt(c, lt)); }
    }, 60);
  }
  // The lower-third link for OBS / vMix: same computer id and PIN as the phone remote. Turns the connection on if needed.
  const lowerThirdUrl = () => { const { id, pin } = ids(); return CMOutput.siteURL('lowerthird.html').split('#')[0] + `#id=${id}&pin=${pin}`; };
  function ensureOn() { if (localStorage.getItem(LS.on) !== '1') { localStorage.setItem(LS.on, '1'); start(); render(); } }
  // 1.4.0 (desktop app): the lower third link for OBS on this computer, through the app's own small server
  // no PIN and the phone remote on or off: only programs on this computer reach it there, so it is set up once in OBS
  const lowerThirdLocalUrl = () => (lanInfo ? `http://localhost:${lanInfo.port}/lowerthird` : '');
  // 1.4.2: for OBS on another computer on the same network (Wi-Fi or cable): the id and PIN are needed from there
  const lowerThirdWifiUrl = () => { const { id, pin } = ids(); return lanInfo && lanAddr() ? `http://${lanAddr()}:${lanInfo.port}/lowerthird#id=${id}&pin=${pin}` : ''; };
  const LT_LAN = 'cm-lt-lan';   // it was copied: the app opens its server at start, so OBS finds the lower third again
  // resolves with the server's details once it is running (null on the website, or if it can't start); from then on the
  // app opens it at every start (desktop.json), so OBS finds the lower third again by itself
  function lanReady() {
    if (!LAN) return Promise.resolve(null);
    localStorage.setItem(LT_LAN, '1');
    return LAN.start(true).then(i => { if (i && !lanInfo) lanInfo = i; render(); return lanInfo; }, () => lanInfo);
  }

  /* ---------- 1.4.2: WorshipLink Connect (the TV and Phone remote windows before) ----------
     One QR code, link and PIN for every phone, tablet and TV: it opens connect.html, where the device chooses what it
     is for — Main Screen or Stage (a TV, a tablet on a music stand), Remote, the stream window, a phone camera. The
     desktop app's Wi-Fi code opens it from this computer's own secure server (lan.js, https), so a phone that becomes
     a camera asks for the camera once (the same secure address every time); the parts then come from this computer
     over the Wi-Fi, no internet needed. The Internet code opens it on the website (a device on another network).
     Under the code: each part with its link (Copy link: a smart TV's browser, OBS on another computer), how many devices
     are connected and how fast they answer. Opening Connect turns it on; it stays on (after restarts too) until Turn off.
     1.5.0: everything outside this computer is here: the lower third links for OBS (were in the Live stream output window)
     and, under the parts, the cameras (js/cameras.js; were Stream → Cameras…). */
  const WIFI_IC = '<svg class="ic" viewBox="0 0 24 24"><path d="M2 8.5a15 15 0 0 1 20 0M5.5 12.5a10 10 0 0 1 13 0M9 16.2a5 5 0 0 1 6 0" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="12" cy="19.5" r="1.3" fill="currentColor"/></svg>';
  const GLOBE_IC = '<svg class="ic" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"/></g></svg>';
  const esc = s => CMOutput.esc(s);
  const isOnAll = () => localStorage.getItem(LS.on) === '1' && tvOn();
  const wifiUp = () => !!(LAN && lanInfo && lanInfo.addresses && lanInfo.addresses.length);
  // the Wi-Fi way first in the desktop app (it works without the internet); the website has the internet way only
  const cxVia = () => (LAN && localStorage.getItem(viaKey) !== 'internet' ? 'wifi' : 'internet');
  const camIds = () => (window.CMCameras && CMCameras.linkIds ? CMCameras.linkIds() : { id: '', pin: '' });
  const phoneCams = () => (window.CMCameras && CMCameras.phoneSlots ? CMCameras.phoneSlots() : []);
  // what the QR code and its link carry: this computer's link and PIN, the cameras' link and PIN, the church's name, the
  // phone cameras' numbers, and (Wi-Fi) the port of the app's ordinary server, where the remote and the TV pages are
  function connectHash() {
    const { id, pin } = ids(), c = camIds(), cams = phoneCams().map(x => x.n).join(',');
    const name = String((api && api.churchName()) || '').slice(0, 40);
    return `#id=${id}&pin=${pin}&cid=${c.id}&cpin=${c.pin}` + (cams ? `&cams=${cams}` : '') + (name && name !== 'WorshipLink' ? `&n=${encodeURIComponent(name)}` : '');
  }
  function connectUrl() {
    if (cxVia() === 'wifi') {
      if (!wifiUp()) return '';
      const secure = lanInfo.camPort > 0;
      return `${secure ? 'https' : 'http'}://${lanAddr()}:${secure ? lanInfo.camPort : lanInfo.port}/connect${connectHash()}&p=${lanInfo.port}`;
    }
    return CMOutput.hasSite() ? CMOutput.siteURL('connect.html').split('#')[0] + connectHash() : '';
  }
  // Each part's link: { show: what is written under it (no PIN), copy: the whole link (with the PIN, where one is needed) }
  function partLinks() {
    const { id, pin } = ids(), c = camIds(), out = {};
    if (cxVia() === 'wifi') {
      if (!wifiUp()) return out;
      const base = `http://${lanAddr()}:${lanInfo.port}`, short = `${lanAddr()}:${lanInfo.port}`;
      out.main = { show: short + '/main', copy: `${base}/main#id=${id}&pin=${pin}` };     // a smart TV types the short address (no PIN on the Wi-Fi)
      out.stage = { show: short + '/stage', copy: `${base}/stage#id=${id}&pin=${pin}` };
      out.remote = { show: base + '/remote', copy: `${base}/remote#id=${id}&pin=${pin}` };
      out.window = { show: base + '/camlink', copy: `${base}/camlink#cam=stream&id=${c.id}&pin=${c.pin}` };
      // 1.5.0: the lower third for OBS: on this computer (no PIN: only programs on this computer reach it there), and on
      // another computer on this network
      out.ltLocal = { show: `http://localhost:${lanInfo.port}/lowerthird`, copy: lowerThirdLocalUrl() };
      out.ltWifi = { show: base + '/lowerthird', copy: lowerThirdWifiUrl() };
      return out;
    }
    if (!CMOutput.hasSite()) return out;
    const site = f => CMOutput.siteURL(f).split('#')[0];
    out.main = { show: site('tv.html'), copy: site('tv.html') + `#id=${id}&pin=${pin}` };
    out.stage = { show: site('tv.html') + ' (Stage)', copy: site('tv.html') + `#id=${id}&pin=${pin}&view=stage` };
    out.remote = { show: site('remote.html'), copy: site('remote.html') + `#id=${id}&pin=${pin}` };
    out.window = { show: site('camlink.html'), copy: site('camlink.html') + `#id=${c.id}&pin=${c.pin}&cam=stream` };
    out.lt = { show: site('lowerthird.html'), copy: lowerThirdUrl() };   // 1.5.0: the lower third for OBS anywhere
    return out;
  }
  // "1 device connected · 10 ms", "3 devices connected · 10–25 ms" (how long a ping took, there and back)
  function devState(list) {
    if (!list.length) return { text: 'No device', on: false, names: '' };
    const ms = list.map(d => d.rtt).filter(x => typeof x === 'number');
    const lo = Math.min(...ms), hi = Math.max(...ms);
    const t = `${list.length} device${list.length > 1 ? 's' : ''} connected` + (ms.length ? ` · ${lo === hi ? lo : lo + '–' + hi} ms` : '');
    return { text: t, on: true, names: list.map(d => `${d.dev || 'Device'} (${d.lan ? 'Wi-Fi' : 'Internet'})`).join(' · ') };
  }
  const connInfo = c => ({ dev: c._dev, rtt: c._rtt, lan: !!c._lan });
  function rowHTML(key, name, link, st, extra) {
    return `<div class="cx-row" data-part="${key}" data-link="${link ? esc(link.copy) : ''}">
      <div class="cx-name"><b>${esc(name)}</b>${link ? `<span class="cx-link">${esc(link.show)}</span>` : ''}${st.names ? `<small class="cx-devs">${esc(st.names)}</small>` : ''}${extra || ''}</div>
      <div class="cx-st${st.on ? ' on' : ''}"><span class="cx-dot"></span>${esc(st.text)}</div>
      <button type="button" class="btn sm" data-copy="${key}" ${link ? '' : 'disabled'}>Copy link</button>
    </div>`;
  }
  function renderConnect() {
    const box = $('#connectBox'), d = $('#connectDialog');
    if (!box || !d || !d.open) return;
    const via = cxVia(), url = connectUrl(), { pin } = ids(), L = partLinks();
    $('#connectOff').hidden = !isOnAll();
    // the state of the link shown, and its address (Wi-Fi: this computer's; with several networks, which one)
    let state = '', cls = '', msg = '';
    if (via === 'wifi') {
      if (url) { cls = 'ok'; state = `● Ready on the Wi-Fi · no internet needed`; }
      else msg = lanStarting ? 'Starting the Wi-Fi link…' : 'This computer isn’t on a network (or the Wi-Fi link couldn’t start): connect it to the church Wi-Fi, or use <b>Internet</b>.';
    } else if (!url) msg = 'Connect over the internet needs your WorshipLink website, which isn’t set up on this computer yet: add its address in <b>Settings → Library</b> (WorshipLink Setup Guide).' + (LAN ? ' Devices on the church Wi-Fi can use <b>Wi-Fi</b> meanwhile.' : '');
    else if (status === 'ready') { cls = 'ok'; state = '● Ready · for devices on any network'; }
    else if (status === 'error') { cls = 'bad'; state = '● ' + esc(statusMsg) + ' <button type="button" class="btn sm ghost" data-c="restart">Restart</button>'; }
    else state = esc(statusMsg || 'Starting…') + ' <button type="button" class="btn sm ghost" data-c="restart">Restart</button>';   // (as the remote window had it: a stuck link can be started again)
    const list = (lanInfo && lanInfo.addresses) || [];
    const nm = a => esc(a) + (lanInfo.names && lanInfo.names[a] ? ` (${esc(lanInfo.names[a])})` : '');
    const addr = via === 'wifi' && url && list.length > 1
      ? `<label class="cx-addr">This computer’s address <select id="cxAddr">${list.map(a => `<option value="${esc(a)}"${a === lanAddr() ? ' selected' : ''}>${nm(a)}</option>`).join('')}</select></label>` : '';
    const tabs = LAN ? `<div class="via-tabs" role="tablist" aria-label="How devices connect">
        <button type="button" role="tab" data-c="via-wifi" aria-selected="${via === 'wifi'}">${WIFI_IC} Wi-Fi <small>· works without internet</small></button>
        <button type="button" role="tab" data-c="via-internet" aria-selected="${via === 'internet'}">${GLOBE_IC} Internet</button></div>` : '';
    // the QR code: made again only when its link changes
    const qr = url ? (() => { if (box._qu !== url) { try { const q = qrcode(0, 'M'); q.addData(url); q.make(); box._qs = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (e) { box._qs = ''; } box._qu = url; } return box._qs; })() : '';
    const top = url ? `<div class="cx-top">
        <div class="qr" title="Scan with a phone or tablet camera" data-link="${esc(url)}">${qr}</div>
        <div class="cx-key">
          <p class="cx-cap">Link</p><div class="link cx-main-link">${esc(url.split('#')[0])}</div>
          <div class="btn-row"><button type="button" class="btn sm" data-c="copy">Copy link</button></div>
          <p class="cx-cap">PIN</p><div class="pin">${pin}</div>
          <div class="btn-row"><button type="button" class="btn sm ghost" data-c="newpin" title="Disconnects every device and makes a new link and PIN">New link and PIN</button></div>
        </div></div>
        <p class="hint cx-how">${via === 'wifi' ? 'On the <b>same Wi-Fi</b> as this computer (not a guest Wi-Fi): scan with the phone’s camera, then choose what the phone, tablet or TV is for.' : 'Scan with the phone’s camera (any network), then choose what the phone, tablet or TV is for.'} The link holds the PIN.</p>`
      : `<p class="hint">${msg}</p>`;
    // the parts
    const tvs = v => [...tvClients].filter(c => (c._view === 'stage') === (v === 'stage')).map(connInfo);
    const viewers = window.CMCameras && CMCameras.streamViewers ? CMCameras.streamViewers() : [];
    const lts = f => devState([...ltClients].filter(f).map(connInfo));   // 1.5.0: the lower third pages (OBS)
    const parts = url ? `
      <section class="cx-sec"><h4>Monitor</h4><div class="cx-box">
        ${rowHTML('main', 'Main Screen', L.main, devState(tvs('main')))}
        ${rowHTML('stage', 'Stage', L.stage, devState(tvs('stage')))}
      </div><p class="hint cx-tv">${via === 'wifi' ? 'A <b>smart TV</b>: open its browser and type the address under Main Screen or Stage, once — bookmark it, and it shows the slides whenever WorshipLink runs.' : 'A <b>smart TV</b>: open the link (Copy link) in its browser, once, and bookmark it.'}</p></section>
      <section class="cx-sec"><h4>Control</h4><div class="cx-box">
        ${rowHTML('remote', 'Remote', L.remote, devState([...clients].map(connInfo)))}
      </div></section>
      <section class="cx-sec"><div class="cx-sec-h"><h4>Stream</h4><button type="button" class="btn sm" data-c="streamhelp">Set up streaming…</button></div><div class="cx-box">
        ${rowHTML('window', 'Stream picture', L.window, devState(viewers), '<small class="cx-sub">The camera with the lower third and its sound, as on the Zoom/OBS window: for a TV or tablet (in the kids room, say), or OBS on another computer</small>')}
        ${via === 'wifi' ? rowHTML('ltLocal', 'Lower third · OBS on this computer', L.ltLocal, lts(c => c._local), '<small class="cx-sub">The words alone on a see-through background, for a Browser source in OBS, vMix or Streamlabs (1920 × 1080): no internet, set up once</small>')
          + rowHTML('ltWifi', 'Lower third · OBS on another computer', L.ltWifi, lts(c => c._lan && !c._local), '<small class="cx-sub">The same, for OBS on another computer on this network (Wi-Fi or cable)</small>')
          : rowHTML('lt', 'Lower third', L.lt, lts(c => !c._lan), '<small class="cx-sub">The words alone on a see-through background, for a Browser source in OBS, vMix or Streamlabs (1920 × 1080), on any computer</small>')}
      </div></section>` : '';
    const help = via === 'wifi' && url ? `<p class="hint cx-help"><b>The first time on each phone</b>, it may warn that the connection isn’t private (this computer made its own certificate): Android — <b>Advanced → Proceed</b>; iPhone — <b>Show Details → visit this website</b>. It asks once, and remembers the camera too.</p>
      <p class="hint cx-help wifi-help"><b>Phone can’t open the link?</b> It must be on this Wi-Fi (not a guest Wi-Fi, not mobile data). ${lanInfo && lanInfo.firewall ? 'Windows may also be blocking it: <button type="button" class="btn sm" data-c="firewall">Allow through Windows Firewall</button> (asks for an administrator’s OK once).' : 'If the computer asks whether to allow WorshipLink on the network, allow it.'}</p>` : '';
    const html = `${tabs}<div class="state cx-state ${cls}">${state}</div>${addr}${top}${parts}`;
    if (box._h !== html && !(document.activeElement && document.activeElement.id === 'cxAddr')) { box.innerHTML = html; box._h = html; }
    const hb = $('#connectHelp');   // 1.5.0: under the cameras
    if (hb && hb._h !== help) { hb.innerHTML = help; hb._h = help; }
  }
  function renderButton() {
    const b = $('#btnConnect'), t = $('#btnConnectText');
    const viewers = window.CMCameras && CMCameras.streamViewers ? CMCameras.streamViewers().length : 0;
    const camsOn = phoneCams().filter(x => x.state === 'live' || x.state === 'connected').length;
    const n = clients.size + tvClients.size + viewers + camsOn;
    if (b && t) {
      b.classList.toggle('on-air', n > 0);
      t.textContent = n ? `Connect · ${n}` : 'Connect';
      b.title = n ? `WorshipLink Connect — connected: ${[clients.size ? clients.size + ' remote' : '', tvClients.size ? tvClients.size + ' screen' + (tvClients.size > 1 ? 's' : '') : '', viewers ? viewers + ' stream' : '', camsOn ? camsOn + ' camera' + (camsOn > 1 ? 's' : '') : ''].filter(Boolean).join(', ')}`
        : 'WorshipLink Connect: one QR code for phones, tablets and TVs — the remote, the Main Screen or Stage on a TV, the stream, phone cameras';
    }
    const tn = tvClients.size;
    if (api && api.onScreens && renderButton._n !== tn) { renderButton._n = tn; api.onScreens(tn); }
  }
  function render() { renderButton(); renderConnect(); }

  // Turned on by opening Connect: the phone remote, the screens (TV) and the phone cameras' link
  function turnOnAll() {
    localStorage.setItem(LS.on, '1'); localStorage.setItem(TV.on, '1');
    if (LAN) LAN.start(true).then(i => { if (i) lanInfo = i; render(); }, () => render());   // and at every start from now on
    if (!peer || peer.destroyed) start(); else startLan();
    if (window.CMCameras && CMCameras.turnOn) CMCameras.turnOn();
  }
  function turnOffAll() {
    localStorage.setItem(LS.on, '0'); localStorage.setItem(TV.on, '0');
    // phones (remote) and screens are told, then let go; the phone cameras carry on (each camera's Disconnect lets it go)
    [...clients].forEach(c => { try { c.close(); } catch (e) { /* ignore */ } drop(c); });
    [...tvClients].forEach(c => { send(c, { t: 'denied', why: 'off' }); drop(c); setTimeout(() => { try { c.close(); } catch (e) { /* ignore */ } }, 400); });
    setTimeout(() => { if (!wantPeer()) { stopPeer(); setStatus('off'); } stopLan(); }, 600);
    api.onClients(0); render();
  }
  function openConnect() {
    const d = $('#connectDialog');
    if (!d.open) d.showModal();
    if (!isOnAll()) turnOnAll();
    else { if (LAN) LAN.start(true).then(i => { if (i) lanInfo = i; render(); }, () => {}); if (CMOutput.hasSite() && (!peer || peer.destroyed)) start(); }
    if (window.CMCameras && CMCameras.turnOn) CMCameras.turnOn();
    if (window.CMCameras && CMCameras.shownNow) CMCameras.shownNow();   // 1.5.0: the cameras, under the parts
    render();
  }
  function copyText(url, what, more) {
    navigator.clipboard.writeText(url).then(() => api.toast(`${what} link copied${/pin=/.test(url) ? ' (the PIN is in it)' : ''}.${more || ''}`, '', 'cxcopy', more ? 8000 : 5000),
      () => api.toast('Copy failed. The link: ' + url, 'warn', 'cxcopy', 20000));
  }
  function bindConnect() {
    const d = $('#connectDialog');
    if (!d) return;
    d.addEventListener('click', e => {
      const cp = e.target.closest('[data-copy]');
      if (cp) {
        const k = cp.dataset.copy;
        if (k === 'ltLocal' || k === 'ltWifi') {   // 1.5.0: from now on the app opens its server at every start, so OBS finds it again
          lanReady().then(() => {
            const u = k === 'ltLocal' ? lowerThirdLocalUrl() : lowerThirdWifiUrl();
            if (!u) { api.toast(k === 'ltLocal' ? 'The link for this computer could not start. Use the link for another computer.' : 'This computer isn’t on a network (or its link could not start). Use Internet.', 'warn', 'cxcopy', 9000); return; }
            copyText(u, k === 'ltLocal' ? 'Lower third (OBS on this computer)' : 'Lower third (OBS on another computer)', ' In OBS: Sources → + → Browser → paste it, width 1920, height 1080.');
          });
          return;
        }
        if (k === 'lt') { ensureOn(); copyText(lowerThirdUrl(), 'Lower third', ' In OBS: Sources → + → Browser → paste it, width 1920, height 1080.'); return; }
        const l = partLinks()[k];
        if (l) copyText(l.copy, k === 'main' ? 'Main Screen' : k === 'stage' ? 'Stage' : k === 'remote' ? 'Remote' : k === 'window' ? 'Stream picture' : 'Camera ' + k.slice(3));
        return;
      }
      const b = e.target.closest('[data-c]'); if (!b) return;
      const a = b.dataset.c;
      if (a === 'via-wifi' || a === 'via-internet') { localStorage.setItem(viaKey, a.slice(4)); if (a === 'via-internet' && CMOutput.hasSite() && (!peer || peer.destroyed)) start(); }
      else if (a === 'copy') { const u = connectUrl(); if (u) copyText(u, 'Connect'); }
      else if (a === 'streamhelp') { if (api.openStreamHelp) api.openStreamHelp(); return; }   // 1.5.0 (second round)
      else if (a === 'restart') { retries = 0; start(); }
      else if (a === 'newpin') {
        if (!confirm('Make a new link and PIN? Every phone, tablet and TV is disconnected and the old QR code and links stop working; they scan the new code. Links used on this computer itself (OBS here) carry on.')) return;
        const pin = newPin();
        localStorage.setItem(LS.id, newId()); localStorage.setItem(LS.pin, pin);
        [...tvClients].forEach(c => { if (!c._local) send(c, { t: 'denied', why: 'pin' }); });
        // the Wi-Fi ones too; those on this computer (OBS's lower third, a screen) need no PIN, so they stay
        lanConns.forEach(c => { if (c._local) return; try { c.close(); } catch (e) { /* ignore */ } drop(c); });
        if (window.CMCameras && CMCameras.newLink) CMCameras.newLink(pin);   // the cameras' link: new too, with the same PIN
        start();
      } else if (a === 'firewall' && LAN && LAN.allowFirewall) {
        b.disabled = true;
        LAN.allowFirewall().then(r => api.toast(r && r.ok ? 'Done: devices on this network can now reach WorshipLink. Scan the code again.'
          : r && r.cancelled ? 'Nothing changed: Windows needs an administrator’s OK for this. Or set this Wi-Fi to Private in Windows Settings → Network & internet.'
            : 'Windows Firewall could not be changed (' + ((r && r.error) || 'unknown') + '). Set this Wi-Fi to Private in Windows Settings → Network & internet, or ask whoever looks after this computer.', r && r.ok ? '' : 'warn', 'firewall', 12000),
        () => api.toast('Windows Firewall could not be changed.', 'warn', 'firewall', 9000)).then(() => { b.disabled = false; });
        return;
      }
      render();
    });
    d.addEventListener('change', e => { if (e.target.id === 'cxAddr') { localStorage.setItem(addrKey, e.target.value); e.target.blur(); render(); } });
    $('#connectOff').addEventListener('click', () => {
      if (!confirm('Turn off Connect? Phones (the remote) and TVs are disconnected and can’t connect until Connect is opened again. Phone cameras carry on (Disconnect, on each camera, lets one go).')) return;
      turnOffAll();
      d.close();
    });
    // the devices, their times and the internet state change while it is open
    setInterval(() => { if (d.open) render(); else renderButton(); }, 2000);
  }

  function init(appApi) {
    api = appApi;
    bindConnect();
    if (wantPeer()) start(); else render();
    if (tvOn() && LAN) LAN.start(true).then(i => { if (i) lanInfo = i; render(); }, () => {});   // 1.4.2: screens find this computer again after a restart
    renderButton();
    if (LAN) LAN.info().then(i => { if (i && !lanInfo) { lanInfo = i; render(); } }, () => {});   // 1.4.0: opened at start for OBS
  }

  window.CMRemoteHost = {
    init, notify, lowerThirdUrl, ensureOn, lowerThirdLocalUrl, lowerThirdWifiUrl, lanReady, sendTimer,
    openConnect, openDialog: openConnect, openTV: openConnect,   // 1.4.2: one window, WorshipLink Connect (was Phone remote and TV)
    sendLowerThird: (c, lt) => sendLt(c, lt),   // 1.4.0: the camera links show the lower third too (cameras.js)
    sendTV,                                      // 1.4.2: screens showing the output (Connect: Main Screen, Stage)
    shapesChanged,                               // 1.4.2: the Slide shapes, sent to those screens again
    render,                                      // 1.4.2: the cameras module, when a phone camera or a stream window comes or goes
    get tvCount() { return tvClients.size; },
    get tvOn() { return tvOn(); },
    get hasLan() { return !!LAN; },
    get count() { return clients.size; },
    get lowerThirds() { return ltClients.size; },
    get ready() { return status === 'ready'; },
    get on() { return localStorage.getItem(LS.on) === '1'; }
  };
})();
