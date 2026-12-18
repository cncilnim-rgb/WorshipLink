/* 1.4.0: Cameras for the live stream — control-computer side.
   Five cameras. Camera 1 is always there: the computer's own camera by default (USB or built-in), or a phone. Cameras
   2–5 are phones by default — they scan one QR code, take a free camera and send their picture peer to peer (the internet
   only introduces them: the picture itself comes straight over the Wi-Fi) — or other cameras on this computer, or Off.
   The stream window shows the one chosen in Stream → Background → Camera, and each camera has its own camera link
   (camlink.html) for OBS, vMix, Streamlabs or any program that takes a browser source: the camera with the lower third
   on top (none while Hide lower third is on). The desktop app also gives camera links for OBS on this computer
   (http://localhost:…/camlink): those talk to it through its own small server, with no internet in the way.
   A phone that drops off (Wi-Fi blip, screen locked, page reloaded) keeps its camera for 5 minutes and takes it back by
   itself — unless another phone takes it over meanwhile (a phone whose battery ran out, replaced: its camera keeps
   its name, settings, place on the stream and camera link). The phones' link (PeerJS) runs only once Cameras has been
   used for a phone.
   1.4.1: in the desktop app, phones can also come the Wi-Fi way (its Wi-Fi QR code, shown first): they open the camera
   page straight from this computer (its own secure server, lan.js) and talk to it there, with no internet at all — no
   website, no connection service. Everything else is the same (PIN, take-over, settings, standby, camera links).
   1.4.2: phones join with WorshipLink Connect (remote-host.js: one QR code for everything; its page passes the camera's
   number on), so the Cameras window has no QR code of its own any more. The stream window can be watched elsewhere too:
   a camera link for "the stream" (cam=stream) follows the camera (or the green or black background) chosen for it.
   1.5.0: the cameras are part of Connect (its Cameras, under the parts: the Cameras window and its button under Stream
   are gone), and the stream shows on the Stream Screen as well as in the stream window. A camera of this computer runs
   while its card can be seen in Connect (scrolled to), while the stream shows it, or for a camera link. */
(function () {
  'use strict';
  const N = 5;
  const HOLD = 5 * 60 * 1000;          // a phone that dropped keeps its camera this long
  const DEAD = 12000;                  // nothing heard for this long = the link is gone
  const LS = { cfg: 'cm-cams', id: 'cm-cam-id', pin: 'cm-cam-pin', on: 'cm-cam-on', lan: 'cm-cam-lan', via: 'cm-cam-via' };
  const RES = { '480p': [854, 480], '720p': [1280, 720], '1080p': [1920, 1080] };
  // 1.4.2: one type for this computer's cameras (built-in, USB, an HDMI capture dongle…), with its list to pick which.
  // The settings keep 'usb' and 'builtin' (as before 1.4.2): both mean a camera of this computer.
  const TYPES = [['phone', 'Phone (QR)'], ['computer', 'Computer camera'], ['off', 'Off']];
  const TYPE_SHORT = { phone: 'phone', usb: 'computer', builtin: 'computer', off: 'off' };
  // mic (1.4.2): the microphone for Sound — '' is automatic (the phone's own choice, or the computer's default)
  const DEF = { name: '', type: 'phone', res: '720p', fps: 30, face: 'back', mirror: false, sound: false, dev: '', mic: '' };
  const MUSIC = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
  const $ = s => document.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rnd = (n, chars) => Array.from(crypto.getRandomValues(new Uint32Array(n)), x => chars[x % chars.length]).join('');

  let api = null, peer = null, status = 'off', statusMsg = '', retries = 0, retryTimer = null, reTimer = null, reTries = 0;
  let devices = [], mics = [], built = false, ltTimer = null;   // this computer's cameras and (1.4.2) microphones
  const listeners = new Set();
  const viewers = new Set();           // camera-link pages: { conn, n, call }
  const phones = new Set();            // phones connected (choosing a camera or sending)
  const slots = Array.from({ length: N }, (_, i) => ({ n: i + 1, stream: null, conn: null, call: null, pid: '', dev: '',
    holdUntil: 0, bat: null, q: '', fps: 0, path: '', rtt: null, local: null, localKey: '', err: '', stats: null }));

  /* ---------- Settings (this computer only) ---------- */
  // Camera 1 is the computer's own camera unless set otherwise, and is never Off.
  const fresh = i => Object.assign({}, DEF, i === 0 ? { type: 'builtin' } : {});
  function loadCfg() {
    let a = null;
    try { a = JSON.parse(localStorage.getItem(LS.cfg)); } catch (e) { /* ignore */ }
    const c = Array.from({ length: N }, (_, i) => Object.assign(fresh(i), (a && a[i]) || {}));
    if (c[0].type === 'off') c[0].type = 'builtin';
    return c;
  }
  let cfg = loadCfg();
  const saveCfg = () => { try { localStorage.setItem(LS.cfg, JSON.stringify(cfg)); } catch (e) { /* ignore */ } };
  const label = n => 'Camera ' + n + (cfg[n - 1].name ? ' · ' + cfg[n - 1].name : '');
  const isLocal = i => cfg[i].type === 'usb' || cfg[i].type === 'builtin';

  // Before 1.4.0 the stream window used one of this computer's cameras directly: that camera becomes one of the five
  // (Camera 1, the computer's camera), so the stream shows the same after the update. Returns its number.
  function adoptDevice(id) {
    if (!id) return 1;
    let i = cfg.findIndex((c, k) => isLocal(k) && c.dev === id);
    if (i < 0) i = cfg.findIndex((c, k) => isLocal(k) && !c.dev);
    if (i < 0) { i = cfg.findIndex((c, k) => k > 0 && c.type === 'off'); if (i < 0) i = 0; cfg[i].type = 'builtin'; }
    cfg[i].dev = id; saveCfg();
    return i + 1;
  }

  function ids() {
    let id = localStorage.getItem(LS.id), pin = localStorage.getItem(LS.pin);
    if (!id) { id = 'cmc-' + rnd(14, 'abcdefghijkmnpqrstuvwxyz23456789'); localStorage.setItem(LS.id, id); }
    if (!pin) { pin = rnd(4, '0123456789'); localStorage.setItem(LS.pin, pin); }
    return { id, pin };
  }
  const phoneUrl = () => { const { id, pin } = ids(); return CMOutput.siteURL('camera.html').split('#')[0] + `#id=${id}&pin=${pin}`; };
  const camUrl = n => { const { id, pin } = ids(); return CMOutput.siteURL('camlink.html').split('#')[0] + `#id=${id}&pin=${pin}&cam=${n}`; };
  const isOn = () => localStorage.getItem(LS.on) === '1';

  /* ---------- The phones' link (PeerJS), as the phone remote's ---------- */
  function setStatus(s, msg) { status = s; statusMsg = msg || ''; render(); }
  function start() {
    if (!CMOutput.hasSite()) { setStatus('nosite'); return; }
    if (typeof Peer === 'undefined') { setStatus('error', 'The connection library did not load'); return; }
    stopPeer();
    const conf = (window.CM_CONFIG && CM_CONFIG.peer) ? Object.assign({}, CM_CONFIG.peer, { debug: 0 }) : { debug: 0 };
    setStatus('starting', 'Connecting…');
    const p = peer = new Peer(ids().id, conf);
    p.on('open', () => {
      if (p !== peer) return;
      retries = 0; reTries = 0; setStatus('ready');
      // back after a drop: internet camera links that missed their picture get it
      viewers.forEach(v => { if (!v.conn._lan && slots[v.n - 1].stream && !(v.call && v.call.open)) feedViewer(v); });
    });
    p.on('connection', c => { if (p === peer) handle(c); });
    p.on('call', call => { if (p === peer) onCall(call); });
    // the service only introduces phones; once connected they talk to this computer directly and carry on without it
    p.on('disconnected', () => { if (p !== peer) return; setStatus('starting', 'Reconnecting…'); reconnectSoon(p); });
    // 1.4.1: PeerJS reports an error before it gives up (closes itself), so whether it did is looked at a moment later.
    // Before, it never had yet: a link refused at the start (in use a moment ago, after a restart) was never tried again.
    p.on('error', err => setTimeout(() => {
      if (p !== peer) return;
      if (err.type === 'unavailable-id') {
        if (!p.destroyed) return;
        setStatus('error', 'Waiting for the camera link to be free (it was in use a moment ago)…'); scheduleRetry(5000); return;
      }
      if (!p.destroyed) return;   // one phone's or viewer's link failed, or only the service link dropped
      setStatus('error', /network|server-error|socket-error|socket-closed/.test(err.type) ? 'Cannot reach the connection service (internet needed for phones to find this computer). Retrying…'
        : 'Camera link error: ' + (err.message || err.type));
      scheduleRetry();
    }, 0));
  }
  function reconnectSoon(p) {
    clearTimeout(reTimer);
    reTimer = setTimeout(() => {
      if (p !== peer || p.destroyed || !p.disconnected) return;
      try { p.reconnect(); } catch (e) { scheduleRetry(); }
    }, Math.min(15000, 1000 * Math.pow(2, reTries++)));
  }
  function scheduleRetry(ms) {
    clearTimeout(retryTimer);
    if (!isOn()) return;
    retries++;
    retryTimer = setTimeout(start, ms || Math.min(30000, 2000 * retries));
  }
  function stopPeer() {
    clearTimeout(retryTimer); clearTimeout(reTimer);
    // the phones keep their cameras and come back by themselves. 1.4.1: the Wi-Fi way's don't use this link: they carry on
    // (before, every restart of it — e.g. each retry while the internet was down — would have dropped them)
    slots.forEach(s => { if (!s.conn) closeCall(s); else if (!s.conn._lan) lost(s); });
    phones.forEach(c => { if (c._lan) return; try { c.close(); } catch (e) { /* ignore */ } phones.delete(c); });
    viewers.forEach(v => { if (!v.conn._lan) { try { v.conn.close(); } catch (e) { /* ignore */ } closeCall(v); viewers.delete(v); } });
    if (peer) { const p = peer; peer = null; try { p.destroy(); } catch (e) { /* ignore */ } }
  }
  function turnOn() {
    if (!isOn()) localStorage.setItem(LS.on, '1');
    if (!peer || peer.destroyed) start();   // not running yet (or the website was added since): start it
  }

  /* ---------- The desktop app: camera links for OBS on this computer (its own small server, lan.js) ----------
     1.4.1: and the phones' Wi-Fi way, through the same app's secure server (lan.js: https, its own certificate) */
  const LAN = window.cmDesktop && window.cmDesktop.lan;
  const lanConns = new Map();
  let lanInfo = null, lanStarting = null;
  // keep: a link for OBS on this computer was copied, or a phone came the Wi-Fi way — the app then opens its server at
  // every start (desktop.json), so they find it again by themselves
  function startLan(keep) {
    if (!LAN) return Promise.resolve(null);
    // running: its details again (this computer may have joined another network since)
    if (lanInfo && !keep) return LAN.info().then(i => { if (!i) { lanInfo = null; return startLan(); } lanInfo = i; render(); return i; }, () => lanInfo);
    if (!lanStarting) lanStarting = LAN.start(!!keep).then(i => { lanInfo = i; lanStarting = null; render(); return i; }, () => { lanStarting = null; render(); return null; });
    return lanStarting;
  }
  // 1.4.1: the Wi-Fi code: https://<this computer>:<port>/camera#id=…&pin=… — on the address chosen for the phones
  // (shared with the phone remote: the first one, the one this computer uses, unless another was picked)
  const ADDR = 'cm-remote-addr';
  const wifiAddr = () => { const list = (lanInfo && lanInfo.addresses) || [], pick = localStorage.getItem(ADDR); return list.includes(pick) ? pick : list[0] || ''; };
  const wifiUp = () => !!(lanInfo && lanInfo.camPort && wifiAddr());
  const wifiUrl = () => { if (!wifiUp()) return ''; const { id, pin } = ids(); return `https://${wifiAddr()}:${lanInfo.camPort}/camera#id=${id}&pin=${pin}`; };
  const via = () => (LAN && localStorage.getItem(LS.via) !== 'internet' ? 'wifi' : 'internet');
  // no PIN: only programs on this computer reach it from there — so the link set up once in OBS never changes (New PIN
  // for the phones leaves it working)
  const localUrl = n => (lanInfo ? `http://localhost:${lanInfo.port}/camlink#cam=${n}` : '');
  const isLoopback = a => /^(127\.|::1$|::ffff:127\.)/.test(String(a || ''));
  if (LAN) {
    LAN.onOpen((id, meta) => {
      const way = meta && meta.path;
      if (way !== '/camws' && way !== '/camio') return;   // the remote's and the lower third's (remote-host.js)
      const wifi = way === '/camio';                       // 1.4.1: a phone the Wi-Fi way (the PIN is needed, as always)
      const h = {};
      const c = { open: true, _lan: true, _wifi: wifi, _local: !wifi && isLoopback(meta.address), peer: id,
        send: t => LAN.send(id, t), close: () => { if (!c.open) return; c.open = false; LAN.drop(id); },
        on: (ev, fn) => { (h[ev] = h[ev] || []).push(fn); }, _emit: (ev, a) => (h[ev] || []).forEach(fn => fn(a)) };
      lanConns.set(id, c);
      handle(c);
    });
    LAN.onMessage((id, text) => { const c = lanConns.get(id); if (c) c._emit('data', text); });
    LAN.onClose(id => { const c = lanConns.get(id); if (!c) return; lanConns.delete(id); c.open = false; c._emit('close'); });
  }

  /* ---------- Phones and camera links ---------- */
  const send = (c, o) => { try { if (c && c.open) c.send(JSON.stringify(o)); } catch (e) { /* ignore */ } };
  function stateOf(i, pid) {
    const t = cfg[i].type, s = slots[i];
    if (t === 'off') return 'off';
    if (t !== 'phone') return 'computer';
    if (s.pid && s.pid === pid) return 'mine';
    if (s.pid && s.conn) return 'busy';
    if (s.pid && Date.now() < s.holdUntil) return 'away';   // its phone dropped off: kept for it, or another can take it over
    return 'free';
  }
  const slotList = pid => slots.map((s, i) => { const st = stateOf(i, pid); return { n: s.n, name: cfg[i].name, state: st, dev: st === 'busy' || st === 'away' ? s.dev : '' }; });
  const phoneSet = i => ({ res: cfg[i].res, fps: +cfg[i].fps || 30, face: cfg[i].face, sound: !!cfg[i].sound, mic: cfg[i].mic || '' });
  const slotOf = conn => slots.find(s => s.conn === conn);
  function broadcastSlots() { phones.forEach(c => { if (!slotOf(c)) send(c, { t: 'slots', slots: slotList(c._pid) }); }); }

  function handle(conn) {
    let role = '';
    conn._seen = Date.now();
    setTimeout(() => { if (!role) try { conn.close(); } catch (e) { /* ignore */ } }, 15000);   // never said hello
    conn.on('data', raw => {
      let m;
      try { m = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (e) { return; }
      if (!m) return;
      conn._seen = Date.now();
      if (!role) {
        // camera links for OBS on this computer come on /camws, phones the Wi-Fi way on /camio (1.4.1)
        const wrongWay = conn._wifi ? m.role === 'view' : conn._lan && m.role !== 'view';
        // 1.4.1: over the Wi-Fi the id in the link is needed as well as the PIN. Over the internet a phone needs it to
        // reach this computer at all, but anything on the church Wi-Fi reaches it straight: with the PIN alone, its
        // 10,000 possible values could be tried in a few minutes (and a dropped phone's camera taken over, live).
        const wrongId = conn._lan && !conn._local && String(m.id || '') !== ids().id;
        if (m.t !== 'hello' || (String(m.pin) !== ids().pin && !conn._local) || wrongWay || wrongId) {
          send(conn, { t: 'denied' }); setTimeout(() => { try { conn.close(); } catch (e) { /* ignore */ } }, 400); return;
        }
        if (m.role === 'view') {
          const follow = m.cam === 'stream';   // 1.4.2: the stream window's picture (Connect → Stream → Window)
          const n = follow ? (api.chosenSlot() || 0) : +m.cam;
          if (!follow && !(n >= 1 && n <= N)) { try { conn.close(); } catch (e) { /* ignore */ } return; }
          role = 'view';
          conn._dev = conn._dev || String(m.dev || '').slice(0, 30) || 'Device';
          const v = { conn, n, call: null, follow, bg: follow ? api.streamBg() : 'camera' }; conn._v = v; viewers.add(v);
          sendLt(v, api.lowerThird());
          feedViewer(v); reconcile(); render();
          return;
        }
        role = 'phone';
        conn._pid = String(m.pid || '').slice(0, 40); conn._dev = String(m.dev || 'Phone').slice(0, 30);
        phones.add(conn);
        send(conn, { t: 'welcome', church: api.churchName(), slots: slotList(conn._pid) });
        // 1.4.1: Wi-Fi phones in use: from now on the app opens its server at every start, so they come back by themselves
        if (conn._wifi && localStorage.getItem(LS.lan) !== '1') { localStorage.setItem(LS.lan, '1'); startLan(true); }
        return;
      }
      if (m.t === 'ping') {
        send(conn, { t: 'pong' });
        if (typeof m.rtt === 'number' && m.rtt >= 0 && m.rtt < 60000) conn._rtt = Math.round(m.rtt);   // 1.4.2: for Connect
        const s = role === 'phone' && slotOf(conn);
        if (s && typeof m.bat === 'number') s.bat = m.bat;
        return;
      }
      if (role === 'view') {
        const v = conn._v;
        if (m.t === 'again') feedViewer(v);   // a camera link that got no picture asks again
        else if (m.t === 'answer' && v.call && v.call.pc && m.g === v.call.g) v.call.pc.setRemoteDescription({ type: 'answer', sdp: String(m.sdp) }).catch(() => {});
        else if (m.t === 'ice' && v.call && v.call.pc && m.g === v.call.g && m.c) v.call.pc.addIceCandidate(m.c).catch(() => {});
        return;
      }
      if (role !== 'phone') return;
      if (m.t === 'take') take(conn, +m.n);
      else if (m.t === 'offer' && conn._wifi) wifiCall(conn, m);   // 1.4.1: its picture, the Wi-Fi way
      else if (m.t === 'ice' && conn._wifi) { const s = slotOf(conn), c = s && s.call; if (c && c.wifi && c.g === m.g && m.c) c.peerConnection.addIceCandidate(m.c).catch(() => {}); }
      else if (m.t === 'stop') { const s = slotOf(conn); if (s) { free(s, false); send(conn, { t: 'slots', slots: slotList(conn._pid) }); } }
      else if (m.t === 'face') { const s = slotOf(conn); if (s) { cfg[s.n - 1].face = m.face === 'front' ? 'front' : 'back'; saveCfg(); render(); } }
      // 1.4.2: the phone's microphones (once it sends sound), and one picked on the phone
      else if (m.t === 'mics') {
        const s = slotOf(conn);
        if (s) { s.mics = (Array.isArray(m.list) ? m.list : []).slice(0, 12).map(x => ({ id: String((x && x.id) || '').slice(0, 200), label: String((x && x.label) || '').slice(0, 60) })).filter(x => x.id); s.micLabel = String(m.label || '').slice(0, 60); render(); }
      }
      else if (m.t === 'mic') { const s = slotOf(conn); if (s) { cfg[s.n - 1].mic = String(m.mic || '').slice(0, 200); saveCfg(); render(); } }
    });
    const gone = () => {
      if (role === 'phone') { phones.delete(conn); const s = slotOf(conn); if (s) lost(s); }
      else if (role === 'view') { const v = conn._v; viewers.delete(v); closeCall(v); reconcile(); render(); }
    };
    conn.on('close', gone); conn.on('error', gone);
  }
  function take(conn, n) {
    const i = n - 1, s = slots[i];
    const st = s ? stateOf(i, conn._pid) : 'off';
    if (st !== 'free' && st !== 'mine' && st !== 'away') {   // 'away': taking over from a phone that dropped off
      send(conn, { t: 'refused', msg: !s || st === 'off' || st === 'computer' ? `Camera ${n} isn’t a phone camera now.` : `${label(n)} is in use by another phone.`, slots: slotList(conn._pid) });
      return;
    }
    slots.forEach(o => { if (o !== s && (o.conn === conn || (o.pid && o.pid === conn._pid))) free(o, false, true); });   // one camera per phone
    if (s.conn && s.conn !== conn) { const old = s.conn; s.conn = null; try { old.close(); } catch (e) { /* ignore */ } }   // its own old link
    closeCall(s);
    s.conn = conn; s.pid = conn._pid; s.dev = conn._dev; s.holdUntil = 0; s.bat = null; s.q = ''; s.err = ''; s.path = ''; s.rtt = null;
    send(conn, { t: 'granted', n, name: cfg[i].name, set: phoneSet(i) });
    s._idle = undefined; reconcile();
    broadcastSlots(); render();
  }
  function onCall(call) {
    const md = call.metadata || {}, s = slots[(+md.n) - 1];
    if (!s || !s.conn || s.pid !== md.pid || call.peer !== s.conn.peer) { try { call.close(); } catch (e) { /* ignore */ } return; }
    if (s.call && s.call !== call) closeCall(s);
    s.call = call; s.stats = null; s.path = ''; s.rtt = null;
    call.answer();   // this computer only receives
    call.on('stream', st => { if (s.call !== call || s.stream === st) return; s.stream = st; s.err = ''; changed(s); });
    const end = () => { if (s.call !== call) return; s.call = null; if (s.stream) { s.stream = null; changed(s); } };
    call.on('close', end); call.on('error', end);
  }
  // 1.4.1: a Wi-Fi phone's picture: a plain WebRTC link set up through this computer's own server — straight over the
  // Wi-Fi, nothing in between. Shaped like a PeerJS call (peerConnection, close) for the rest of this file.
  function wifiCall(conn, m) {
    const s = slotOf(conn);
    if (!s || s.n !== +m.n || s.pid !== String(m.pid || '')) return;   // not (or no longer) its camera
    closeCall(s);
    const pc = new RTCPeerConnection({ iceServers: [] }), g = m.g;
    const call = { wifi: true, g, peerConnection: pc, close: () => { try { pc.close(); } catch (e) { /* ignore */ } } };
    s.call = call; s.stats = null; s.path = ''; s.rtt = null;
    const end = () => { if (s.call !== call) return; s.call = null; call.close(); if (s.stream) { s.stream = null; changed(s); } };
    pc.ontrack = e => { const st = e.streams[0] || new MediaStream([e.track]); if (s.call !== call || s.stream === st) return; s.stream = st; s.err = ''; changed(s); };
    pc.onicecandidate = e => { if (e.candidate && s.call === call) send(conn, { t: 'ice', g, c: e.candidate.toJSON() }); };
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') end(); };   // the phone places it again
    pc.setRemoteDescription({ type: 'offer', sdp: String(m.sdp) })
      .then(() => pc.createAnswer()).then(a => pc.setLocalDescription(a))
      .then(() => { if (s.call === call) send(conn, { t: 'answer', g, sdp: pc.localDescription.sdp }); })
      .catch(end);
  }
  function closeCall(o) { const c = o.call; o.call = null; if (c) try { c.close(); } catch (e) { /* ignore */ } }
  // the phone's link dropped: its camera waits for it (the phone takes it back by itself)
  function lost(s) {
    s.conn = null; s.holdUntil = Date.now() + HOLD;
    closeCall(s);
    if (s.stream) { s.stream = null; changed(s); }
    broadcastSlots(); render();
  }
  function free(s, kick, quiet) {
    if (kick && s.conn) { send(s.conn, { t: 'kick' }); }
    closeCall(s);
    s.conn = null; s.pid = ''; s.dev = ''; s.holdUntil = 0; s.bat = null; s.q = ''; s.path = ''; s.rtt = null; s.mics = null; s.micLabel = '';
    if (s.stream && !s.local) { s.stream = null; changed(s); }
    if (!quiet) { broadcastSlots(); render(); }
  }

  // What a camera link shows: the camera's picture (again whenever it changes, e.g. a phone back after a drop), with the
  // lower third drawn on top by the page itself (sharp, not part of the video).
  function feedViewer(v) {
    closeCall(v);
    if (v.follow && (!v.n || v.bg !== 'camera')) { send(v.conn, { t: 'cam', name: 'Stream', mirror: false, live: false, bg: v.bg === 'camera' ? 'black' : v.bg }); return; }   // 1.4.2
    const i = v.n - 1, s = slots[i];
    send(v.conn, { t: 'cam', name: v.follow ? 'Stream · ' + label(v.n) : label(v.n), mirror: !!cfg[i].mirror, live: !!s.stream, bg: 'camera' });
    if (!s.stream) return;
    if (v.conn._lan) { lanFeed(v, s.stream); return; }
    if (!peer || peer.destroyed) return;
    try { v.call = peer.call(v.conn.peer, s.stream, { metadata: { cam: v.n } }); } catch (e) { v.call = null; }
  }
  // OBS on this computer: a plain WebRTC link set up through the app's own server (no internet, nothing in between)
  function lanFeed(v, stream) {
    const pc = new RTCPeerConnection({ iceServers: [] }), g = (v.g = (v.g || 0) + 1);
    const call = { pc, g, close: () => { try { pc.close(); } catch (e) { /* ignore */ } }, get open() { return /connected|completed/.test(pc.iceConnectionState); } };
    v.call = call;
    stream.getTracks().forEach(t => pc.addTrack(t, stream));
    pc.onicecandidate = e => { if (e.candidate && v.call === call) send(v.conn, { t: 'ice', g, c: e.candidate.toJSON() }); };
    pc.createOffer().then(o => pc.setLocalDescription(o)).then(() => {
      if (v.call !== call) return;
      send(v.conn, { t: 'offer', g, sdp: pc.localDescription.sdp });
      // on the computer itself there is room for a sharp picture
      pc.getSenders().forEach(sn => {
        if (!sn.track || sn.track.kind !== 'video') return;
        const p = sn.getParameters();
        if (p.encodings && p.encodings[0]) { p.encodings[0].maxBitrate = 8000000; sn.setParameters(p).catch(() => {}); }
      });
    }).catch(() => {});
  }
  // The lower third for the camera links: the same as the stream window's (hidden with Hide lower third, Clear, Black…)
  function sendLt(v, lt) {
    if (window.CMRemoteHost && CMRemoteHost.sendLowerThird) CMRemoteHost.sendLowerThird(v.conn, lt);
    else send(v.conn, Object.assign({ t: 'lt' }, lt));
  }
  function notify() {
    if (!viewers.size) return;
    clearTimeout(ltTimer);
    ltTimer = setTimeout(() => { const lt = api.lowerThird(); viewers.forEach(v => sendLt(v, lt)); }, 60);
  }

  // dead links: a phone or camera link not heard from (they ping every 3 s)
  setInterval(() => {
    const now = Date.now();
    phones.forEach(c => { if (now - c._seen > DEAD) { try { c.close(); } catch (e) { /* ignore */ } phones.delete(c); const s = slotOf(c); if (s) lost(s); } });
    viewers.forEach(v => { if (now - v.conn._seen > DEAD) { try { v.conn.close(); } catch (e) { /* ignore */ } viewers.delete(v); closeCall(v); reconcile(); } });
    slots.forEach(s => { if (s.pid && !s.conn && s.holdUntil && now > s.holdUntil) free(s, false); });
  }, 4000);
  // 1.5.0: the cameras are shown in Connect
  const shown = () => !!($('#connectDialog') && $('#connectDialog').open);
  // How each phone is arriving, for Connect (only while it is open): frames a second, lost packets, and the way the
  // picture comes — straight over the Wi-Fi, straight over the internet, or round through a relay server (slow).
  setInterval(async () => {
    if (!shown()) return;
    for (const s of slots) {
      const pc = s.call && s.call.peerConnection;
      if (!pc || !s.stream) continue;
      try {
        const all = await pc.getStats();
        let rtp = null, pair = null;
        all.forEach(r => {
          if (r.type === 'inbound-rtp' && (r.kind === 'video' || r.mediaType === 'video')) rtp = r;
          if (r.type === 'transport' && r.selectedCandidatePairId) pair = all.get(r.selectedCandidatePairId);
        });
        if (!pair) all.forEach(r => { if (r.type === 'candidate-pair' && r.nominated && r.state === 'succeeded') pair = r; });
        if (pair) {
          const lc = all.get(pair.localCandidateId) || {}, rc = all.get(pair.remoteCandidateId) || {};
          const types = [lc.candidateType, rc.candidateType];
          s.path = s.conn && s.conn._wifi ? 'lan' : types.includes('relay') ? 'relay' : types.includes('srflx') ? 'internet' : 'wifi';
          s.rtt = typeof pair.currentRoundTripTime === 'number' ? Math.round(pair.currentRoundTripTime * 1000) : s.rtt;
        }
        if (!rtp) continue;
        const prev = s.stats; s.stats = { t: Date.now(), f: rtp.framesDecoded || 0, lost: rtp.packetsLost || 0, got: rtp.packetsReceived || 0 };
        if (prev) {
          const dt = (s.stats.t - prev.t) / 1000, lostN = s.stats.lost - prev.lost, gotN = s.stats.got - prev.got;
          s.fps = Math.round((s.stats.f - prev.f) / dt);
          const loss = gotN + lostN > 0 ? lostN / (gotN + lostN) : 0;
          s.q = loss > 0.04 || s.fps < Math.min(15, (+cfg[s.n - 1].fps || 30) / 2) ? 'weak' : 'good';
        }
      } catch (e) { /* ignore */ }
    }
    renderStatus();
  }, 3000);

  /* ---------- Cameras on this computer (USB / built-in) ----------
     They run only while something uses them: their card in Connect, when it can be seen (1.5.0: so opening Connect for
     its QR code doesn't turn the computer's camera on), the stream or a camera link. */
  const seen = new Set();   // the cards scrolled into view in Connect
  let seer = null;
  function needed(i) {
    return (shown() && seen.has(i + 1)) || (api && api.streamSlot() === i + 1) || [...viewers].some(v => v.n === i + 1);
  }
  /* 1.4.2: the camera of this computer each computer camera uses: the one picked in its list; otherwise Camera 1 (and
     one saved as built-in) the built-in camera, and the others a camera that no other camera uses — so two cameras
     never show the same picture by mistake (picked in the list, they can). '' when there is none left (or before the
     computer has listed its cameras: then its first one). */
  const BUILT_IN = /integrated|built-?in|facetime|internal/i, NOT_FIRST = /integrated|built-?in|facetime|internal|virtual|obs/i;
  function assignDevices() {
    const known = devices.filter(d => d.id), out = [], used = new Set();
    cfg.forEach((c, i) => { if (isLocal(i) && c.dev && (!known.length || known.some(d => d.id === c.dev))) { out[i] = c.dev; used.add(c.dev); } });
    cfg.forEach((c, i) => {
      if (!isLocal(i) || out[i] !== undefined) return;
      const free = known.filter(d => !used.has(d.id)), first = i === 0 || c.type === 'builtin';
      const d = first ? free.find(x => BUILT_IN.test(x.label)) || free[0] : free.find(x => !NOT_FIRST.test(x.label)) || free[0];
      out[i] = d ? d.id : '';
      if (d) used.add(d.id);
    });
    return out;
  }
  const pickDevice = i => assignDevices()[i] || '';
  // which other camera uses a camera of this computer (for its name in the lists)
  const usedBy = (id, i) => { const a = assignDevices(); const k = a.findIndex((x, j) => j !== i && x === id && isLocal(j)); return k < 0 ? 0 : k + 1; };
  async function startLocal(i) {
    const c = cfg[i], s = slots[i], dev = pickDevice(i);
    const key = JSON.stringify([c.type, dev, c.res, c.fps, c.sound, c.sound ? c.mic || '' : '']);
    // 1.4.2: every camera of this computer is used by another camera (none picked in its list): not the same one twice
    if (!dev && devices.some(d => d.id)) {
      if (s.localKey === key) return;
      stopLocal(i, true); s.localKey = key;
      s.err = 'No other camera on this computer: plug one in, or pick one in its list.'; changed(s); return;
    }
    if (s.localKey === key) return;   // running, starting, or failed with these settings (tried again when Cameras is opened)
    // 1.4.2: started before the list of cameras was known (the computer's first camera): kept if that is the one picked
    const run = s.local && s.local.getVideoTracks()[0];
    if (dev && run && run.readyState === 'live' && s.localKey === JSON.stringify([c.type, '', c.res, c.fps, c.sound, c.sound ? c.mic || '' : ''])
      && run.getSettings && run.getSettings().deviceId === dev) { s.localKey = key; return; }
    stopLocal(i, true);
    s.localKey = key;
    const tok = s.tok = {};           // a newer start (or a stop) makes this one give up
    const [w, h] = RES[c.res] || RES['720p'];
    const video = { width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: +c.fps || 30 } };
    if (dev) video.deviceId = { exact: dev };
    // 1.4.2: the microphone picked for it (else the computer's default)
    const audio = c.sound ? Object.assign({}, MUSIC, c.mic ? { deviceId: { exact: c.mic } } : {}) : false;
    try {
      let st;
      try { st = await navigator.mediaDevices.getUserMedia({ video, audio }); }
      catch (e) {
        if (!c.sound || !/NotAllowed|NotFound|NotReadable|Overconstrained/.test(e.name)) throw e;
        if (c.mic && /NotFound|NotReadable|Overconstrained/.test(e.name)) {   // that microphone isn't plugged in: the default one
          try { st = await navigator.mediaDevices.getUserMedia({ video, audio: MUSIC }); api.toast(`${label(i + 1)}: its microphone isn’t plugged in, so the computer’s default microphone is used.`, 'warn', 'cammic', 8000); }
          catch (e2) { /* below */ }
        }
        if (!st) {
          st = await navigator.mediaDevices.getUserMedia({ video, audio: false });   // the microphone refused: the picture anyway
          api.toast(`${label(i + 1)}: the microphone was not allowed (or not found), so it has no sound.`, 'warn', 'cammic', 8000);
        }
      }
      if (s.tok !== tok) { st.getTracks().forEach(t => t.stop()); return; }
      s.local = st; s.stream = st; s.err = '';
      if (!devices.some(d => d.label)) refreshDevices();   // names show once a camera is allowed
    } catch (e) {
      if (s.tok !== tok) return;
      s.err = api.cameraErrorText(e);
    }
    changed(s);
  }
  function stopLocal(i, quiet) {
    const s = slots[i];
    s.localKey = ''; s.tok = null;
    if (s.local) { s.local.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* ignore */ } }); s.local = null; s.stream = null; if (!quiet) changed(s); }
  }
  function reconcile() {
    // 1.4.2: the stream window's viewers follow its camera (or its green / black background) when it changes
    viewers.forEach(v => {
      if (!v.follow) return;
      const n = api.chosenSlot() || 0, bg = api.streamBg();
      if (v.n !== n || v.bg !== bg) { v.n = n; v.bg = bg; feedViewer(v); }
    });
    cfg.forEach((c, i) => {
      if (isLocal(i) && needed(i)) startLocal(i); else stopLocal(i);
      // a phone whose picture isn't shown anywhere goes on standby: it keeps its link but sends no picture (less
      // battery, less Wi-Fi), and is back at once when it is needed
      const s = slots[i], idle = !needed(i);
      if (c.type === 'phone' && s.conn && s._idle !== idle) { s._idle = idle; s.stats = null; s.q = ''; send(s.conn, { t: 'idle', on: idle }); }
    });
  }
  async function refreshDevices() {
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      devices = all.filter(d => d.kind === 'videoinput').map((d, i) => ({ id: d.deviceId, label: d.label || '', name: d.label || 'Camera ' + (i + 1) }));
      // 1.4.2: the microphones, for Sound ('default' and 'communications' are Windows' names for one of the others)
      mics = all.filter(d => d.kind === 'audioinput' && d.deviceId && !/^(default|communications)$/.test(d.deviceId)).map((d, i) => ({ id: d.deviceId, label: d.label || 'Microphone ' + (i + 1) }));
    } catch (e) { devices = []; mics = []; }
    render();
    // 1.4.2 (fix): a camera started before the list was known (or before its names were) may be the wrong one — a
    // "USB camera" showing the built-in one until the app was restarted: started again on the camera picked now
    reconcile();
    if (api) api.camerasChanged();
  }

  /* ---------- Changes ---------- */
  function changed(s) {
    viewers.forEach(v => { if (v.n === s.n) feedViewer(v); });
    listeners.forEach(fn => { try { fn(s.n); } catch (e) { /* ignore */ } });
    render();
  }
  function setCfg(i, patch) {
    const was = Object.assign({}, cfg[i]);
    Object.assign(cfg[i], patch);
    if (i === 0 && cfg[0].type === 'off') cfg[0].type = was.type;   // Camera 1 is never Off
    saveCfg();
    const s = slots[i], c = cfg[i];
    if (was.type !== c.type) {
      if (was.type === 'phone') free(s, true);
      stopLocal(i);
      if (c.type === 'phone') turnOn();
    }
    if (c.type === 'phone' && s.conn && ['res', 'fps', 'face', 'sound', 'mic'].some(k => was[k] !== c[k])) send(s.conn, { t: 'set', set: phoneSet(i) });
    if (was.mirror !== c.mirror || was.name !== c.name) viewers.forEach(v => { if (v.n === i + 1) send(v.conn, { t: 'cam', name: label(v.n), mirror: !!c.mirror, live: !!s.stream }); });
    if (was.name !== c.name) broadcastSlots();
    listeners.forEach(fn => { try { fn(i + 1); } catch (e) { /* ignore */ } });
    reconcile(); render();
  }

  /* ---------- The cameras, in Connect (1.5.0; were the Cameras window) ---------- */
  const sel = (k, opts, cur, title) => `<select data-k="${k}" title="${title}">${opts.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
  function build() {
    const list = $('#camList');
    list.innerHTML = slots.map(s => `<div class="cam-card" data-n="${s.n}">
      <div class="cam-prev"><video muted autoplay playsinline></video><span class="cam-live">● LIVE</span><span class="cam-wait"></span></div>
      <div class="cam-main">
        <div class="cam-top"><span class="cam-title"><b>Camera ${s.n}</b><input type="text" data-k="name" maxlength="24" placeholder="Name (e.g. Pulpit)"></span><span class="cam-st"></span></div>
        <div class="cam-sets"></div>
        <p class="hint cam-note"></p>
        <div class="cam-btns"><button type="button" class="btn sm" data-a="stream">Show on stream</button><button type="button" class="btn sm ghost danger" data-a="kick">Disconnect</button><button type="button" class="btn sm" data-a="copy">Copy camera link</button></div>
      </div></div>`).join('');
    built = true;
    // 1.5.0: a camera of this computer runs while its card can be seen
    if (window.IntersectionObserver) {
      seer = new IntersectionObserver(list => {
        list.forEach(en => { const n = +en.target.dataset.n; if (en.isIntersecting) seen.add(n); else seen.delete(n); });
        reconcile();
      });
      document.querySelectorAll('#camList .cam-card').forEach(c => seer.observe(c));
    } else slots.forEach(x => seen.add(x.n));
  }
  const PATH = {
    lan: '<span class="g">📶 Wi-Fi · no internet needed</span>',   // 1.4.1: the Wi-Fi code
    wifi: '<span class="g">📶 Wi-Fi direct</span>',
    internet: '<span class="m">🌐 Direct over the internet</span>',
    relay: '<span class="warn">⚠ Through the internet</span>'
  };
  function renderStatus() {
    if (!built || !shown()) return;
    slots.forEach((s, i) => {
      const card = $(`#camList .cam-card[data-n="${s.n}"]`), c = cfg[i], st = card.querySelector('.cam-st');
      const live = !!s.stream;
      let html;
      if (c.type === 'off') html = '<span class="o">○</span> Off';
      else if (isLocal(i)) html = s.err ? `<span class="warn">● ${esc(s.err)}</span>` : live ? `<span class="g">●</span> ${esc(((s.local && s.local.getVideoTracks()[0]) || {}).label || 'Camera')} · live` : '<span class="o">○</span> Starting…';
      else if (live) html = `<span class="g">●</span> ${esc(s.dev)} · ${s._idle ? 'standby' : 'live'}` + (s.bat != null ? ` <span class="m">🔋 ${Math.round(s.bat * 100)}%</span>` : '')
        + (s.path ? ' · ' + PATH[s.path] + (s.rtt != null ? ` <span class="${s.path === 'relay' ? 'warn' : 'm'}">· ${s.rtt} ms</span>` : '') : '')
        + (s.q === 'weak' ? ' <span class="warn">· weak signal</span>' : '');
      else if (s.conn) html = `<span class="y">●</span> ${esc(s.dev)} · starting its camera…`;
      else if (s.pid && s.holdUntil) html = `<span class="y">●</span> ${esc(s.dev)} dropped off · kept for it ${Math.max(1, Math.ceil((s.holdUntil - Date.now()) / 60000))} min <span class="m">(another phone can take it over)</span>`;
      else html = '<span class="o">○</span> Free: a phone scans the Connect code';
      if (st._h !== html) { st.innerHTML = html; st._h = html; }
      renderNote(card, i);
    });
  }
  function renderNote(card, i) {
    const c = cfg[i], s = slots[i], note = card.querySelector('.cam-note');
    let text = '', warn = false;
    if (c.type === 'off') text = 'Not used.';
    else if (c.type === 'phone' && s.stream && s.path === 'relay') {
      warn = true;
      text = 'Slow: this phone can’t reach the computer over the Wi-Fi, so its picture goes round through a relay server on the internet. Is it on the same Wi-Fi as the computer? A guest Wi-Fi or “client isolation” blocks it.';
    } else if (c.type === 'phone' && s.stream && s.path === 'internet') text = 'This phone reaches the computer over the internet, not the Wi-Fi: is it on mobile data, or another Wi-Fi?';
    else if (c.type === 'phone' && s.stream && s.q === 'weak') { warn = true; text = 'Weak signal: move the phone closer to the Wi-Fi, or choose a lower resolution.'; }
    else if (c.sound) text = 'Sound: echo and noise cancelling are off (best for music). It goes to the camera link, and to the Stream Screen when a speaker is chosen for it; not to the Zoom/OBS window.';
    if (note.textContent !== text) note.textContent = text;
    note.classList.toggle('warn', warn);
  }
  function render() {
    renderButton();
    if (window.CMRemoteHost && CMRemoteHost.render) CMRemoteHost.render();   // 1.4.2: Connect lists the phone cameras and stream windows
    if (!shown()) return;
    if (!built) build();
    const site = CMOutput.hasSite();
    renderSide(site);
    const streamN = api.chosenSlot();
    slots.forEach((s, i) => {
      const c = cfg[i], card = $(`#camList .cam-card[data-n="${s.n}"]`);
      const name = card.querySelector('[data-k="name"]');
      if (document.activeElement !== name) name.value = c.name;
      const local = isLocal(i), assigned = local ? assignDevices() : [];
      const key = JSON.stringify([c, devices.map(d => d.id + d.label), assigned, mics.map(m => m.id + m.label), s.mics || null]);
      if (card._k !== key) {
        card._k = key;
        // 1.4.2: which camera — the ones another camera uses are named so
        const devOpts = [['', 'Choose a camera…']].concat(devices.map(d => { const k = usedBy(d.id, i); return [d.id, d.name + (k ? ' — Camera ' + k : '')]; }));
        // 1.4.2: which microphone, with Sound: the phone's own list (once it sends sound), or this computer's
        const micOpts = local ? [['', 'Default microphone']].concat(mics.map(m => [m.id, m.label]))
          : [['', 'Automatic' + (s.micLabel && !c.mic ? ' · ' + s.micLabel : '')]].concat((s.mics || []).map(m => [m.id, m.label]));
        const micSel = c.sound && (local || (s.mics && s.mics.length)) ? sel('mic', micOpts, micOpts.some(o => o[0] === c.mic) ? c.mic : '', local ? 'Which microphone of this computer' : 'Which microphone of the phone (a plugged-in one takes over by itself while this is Automatic)') : '';
        card.querySelector('.cam-sets').innerHTML = sel('type', i === 0 ? TYPES.filter(t => t[0] !== 'off') : TYPES, local ? 'computer' : c.type, i === 0 ? 'Type (Camera 1 is always there)' : 'Type')
          + (c.type === 'off' ? '' : sel('res', [['480p', '480p'], ['720p', '720p'], ['1080p', '1080p']], c.res, 'Resolution')
            + sel('fps', [[24, '24 fps'], [30, '30 fps'], [60, '60 fps']], c.fps, 'Frames a second')
            + (local ? sel('dev', devOpts, assigned[i] || '', 'Which camera') : sel('face', [['back', 'Back camera'], ['front', 'Front camera']], c.face, 'Which camera of the phone'))
            + micSel
            + `<label class="check"><input type="checkbox" data-k="mirror"${c.mirror ? ' checked' : ''}> Mirror</label>`
            // 1.4.2: which microphone, and when to leave it off
            + `<label class="check" title="${local ? 'The computer’s own microphone (the one set as its default in the computer’s sound settings).' : 'The phone’s microphone — or one plugged into the phone, which takes over by itself (plug it in before Start).'}"><input type="checkbox" data-k="sound"${c.sound ? ' checked' : ''}> Sound</label>`);
      }
      renderNote(card, i);
      card.classList.toggle('off', c.type === 'off');
      const v = card.querySelector('video');
      if (v.srcObject !== s.stream) { v.srcObject = s.stream || null; if (s.stream) v.play().catch(() => {}); }
      v.style.transform = c.mirror ? 'scaleX(-1)' : '';
      card.querySelector('.cam-live').hidden = !s.stream;
      card.querySelector('.cam-wait').textContent = s.stream ? '' : c.type === 'off' ? 'Off' : 'Waiting…';
      card.querySelector('[data-a="kick"]').hidden = !(c.type === 'phone' && (s.conn || s.pid));
      const onStream = streamN === s.n;
      const sb = card.querySelector('[data-a="stream"]');
      sb.hidden = c.type === 'off'; sb.textContent = onStream ? 'On the stream ✓' : 'Show on stream'; sb.classList.toggle('primary', onStream);
      const cb = card.querySelector('[data-a="copy"]');
      cb.disabled = (!site && !LAN) || c.type === 'off';
      cb.textContent = LAN ? 'Copy camera link ▾' : 'Copy camera link';
      card.classList.toggle('on-stream', onStream);
    });
    renderStatus();
  }
  // Left: the QR code for phones. 1.4.1, the desktop app: two codes — Wi-Fi (first: straight to this computer, no
  // internet) and Internet (phones on mobile data or a guest Wi-Fi; needs the website)
  const setHtml = (el, html) => { if (el && el._h !== html) { el.innerHTML = html; el._h = html; } };
  function renderSide(site) {
    // 1.4.2: phones join with Connect (one QR code for everything): here only the state of the cameras' link
    const st = $('#camLinkState');
    if (!st) return;
    const wifi = !!(LAN && lanInfo && lanInfo.camPort && wifiAddr());
    const html = wifi ? '● Ready for phones on the Wi-Fi (no internet needed)' + (site ? (status === 'ready' ? ' and over the internet' : status === 'error' || status === 'starting' ? ' · the internet link: ' + esc(statusMsg) : '') : '')
      : site ? (status === 'ready' ? '● Ready for phones' : status === 'error' ? '● ' + esc(statusMsg) : 'Starting…')
      : LAN ? 'Starting the Wi-Fi link…' : 'Phone cameras over the internet need your WorshipLink website (Settings → Library).';
    setHtml(st, html);
    st.className = 'hint cam-link-st ' + (wifi || (site && status === 'ready') ? 'ok' : status === 'error' ? 'bad' : '');
  }
  function renderButton() { /* 1.5.0: (the Cameras… button is gone: Connect's button counts the phones sending) */ }
  // 1.5.0: Connect opened (remote-host.js): the cameras are shown — get the list of this computer's cameras again
  function shownNow() {
    if (LAN) startLan();   // 1.4.1: the Wi-Fi code needs the app's server (and its address now)
    slots.forEach(s => { if (s.err && !s.local) { s.err = ''; s.localKey = ''; s.tok = null; } });   // try again
    if (cfg.some(c => c.type === 'phone')) turnOn();
    render(); reconcile(); refreshDevices();
  }
  // (1.4.x: opened the Cameras window) Connect, at its cameras
  function openDialog() {
    if (window.CMRemoteHost) CMRemoteHost.openConnect();
    setTimeout(() => { const c = $('#cxCams'); if (c) c.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60);
  }

  // Copy camera link: on the website, the internet link. In the desktop app, a small menu: for OBS on this computer
  // (localhost: no internet, the fastest) or on another computer (the internet link, which needs the website).
  function copyText(url, what, n) {
    navigator.clipboard.writeText(url).then(() => api.toast(`${label(n)}: ${what} copied. Add it as a Browser source (OBS, vMix, Streamlabs…), 1920 × 1080.`, '', 'camlink', 8000),
      () => api.toast('Copy failed. The camera link: ' + url, 'warn', 'camlink', 20000));
  }
  async function copyLocal(n) {
    const i = await startLan(true);   // from now on the app opens its server at every start, so OBS finds the camera again
    if (!i) { api.toast('The link for this computer could not start (no free port). Use the link for another computer.', 'warn', 'camlink', 9000); return; }
    localStorage.setItem(LS.lan, '1');
    copyText(localUrl(n), 'camera link for OBS on this computer', n);
  }
  // 1.4.2: for OBS on another computer on the same network (Wi-Fi or cable): straight from this app, no internet
  const wifiCamUrl = n => { const { id, pin } = ids(); return lanInfo && wifiAddr() ? `http://${wifiAddr()}:${lanInfo.port}/camlink#cam=${n}&id=${id}&pin=${pin}` : ''; };
  async function copyWifi(n) {
    const i = await startLan(true);
    if (!i || !wifiUp()) { api.toast('This computer isn’t on a network (or its link could not start). Use the link for another computer through the internet.', 'warn', 'camlink', 9000); return; }
    localStorage.setItem(LS.lan, '1');   // from now on the app opens its server at every start, so OBS finds the camera again
    copyText(wifiCamUrl(n), 'camera link for OBS on another computer on this network', n);
  }
  function copyInternet(n) {
    if (!CMOutput.hasSite()) { api.toast('The link for another computer comes from your WorshipLink website: add its address in Settings → Library.', 'warn', 'camlink', 9000); return; }
    turnOn();
    copyText(camUrl(n), 'camera link', n);
  }
  function closeMenu() { const m = $('#camLinkMenu'); if (m) m.remove(); }
  function openMenu(btn, n) {
    closeMenu();
    const site = CMOutput.hasSite();
    const m = document.createElement('div');
    m.id = 'camLinkMenu'; m.className = 'cam-menu'; m.setAttribute('role', 'menu');
    const wu = wifiUp();
    m.innerHTML = `<button type="button" role="menuitem" data-m="local"><b>For OBS on this computer</b> <span class="g">· fastest, no internet, set up once</span><small>${esc(localUrl(n) || 'http://localhost:…/camlink')}</small></button>
      <button type="button" role="menuitem" data-m="wifi"${wu ? '' : ' disabled'}><b>For OBS on another computer, on this network</b> <span class="g">· Wi-Fi or cable, no internet</span><small>${wu ? esc(`http://${wifiAddr()}:${lanInfo.port}/camlink`) + '…' : 'This computer isn’t on a network'}</small></button>
      <button type="button" role="menuitem" data-m="net"${site ? '' : ' disabled'}><b>For OBS on another computer, anywhere</b> <span class="m">· through the internet</span><small>${site ? esc(CMOutput.siteURL('camlink.html').split('#')[0]) + '…' : 'Needs your WorshipLink website (Settings → Library)'}</small></button>`;
    $('#connectDialog').appendChild(m);
    const r = btn.getBoundingClientRect(), w = m.offsetWidth, hgt = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
    m.style.top = (r.bottom + 4 + hgt > innerHeight - 8 ? r.top - 4 - hgt : r.bottom + 4) + 'px';
    m.addEventListener('click', e => {
      const b = e.target.closest('[data-m]');
      if (!b || b.disabled) return;
      closeMenu();
      if (b.dataset.m === 'local') copyLocal(n); else if (b.dataset.m === 'wifi') copyWifi(n); else copyInternet(n);
    });
    setTimeout(() => document.addEventListener('pointerdown', function off(e) { if (!m.contains(e.target)) { closeMenu(); document.removeEventListener('pointerdown', off, true); } }, true), 0);
    const first = m.querySelector('button:not([disabled])'); if (first) first.focus();
  }

  function bind() {
    const d = $('#connectDialog');
    d.addEventListener('close', () => { closeMenu(); seen.clear(); reconcile(); slots.forEach(s => { const v = $(`#camList .cam-card[data-n="${s.n}"] video`); if (v) v.srcObject = null; }); });
    d.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#camLinkMenu')) { e.preventDefault(); closeMenu(); } });
    $('#camList').addEventListener('change', e => {
      const el = e.target.closest('[data-k]'), card = e.target.closest('.cam-card');
      if (!el || !card) return;
      const i = +card.dataset.n - 1, k = el.dataset.k;
      let v = el.type === 'checkbox' ? el.checked : k === 'fps' ? +el.value : k === 'name' ? el.value.trim().slice(0, 24) : el.value;
      // 1.4.2: "Computer camera" is saved as before ('builtin' for Camera 1, else 'usb'; one already of the computer stays)
      if (k === 'type' && v === 'computer') v = isLocal(i) ? cfg[i].type : i === 0 ? 'builtin' : 'usb';
      setCfg(i, { [k]: v });
    });
    $('#camList').addEventListener('click', e => {
      const b = e.target.closest('[data-a]'), card = e.target.closest('.cam-card');
      if (!b || !card) return;
      const n = +card.dataset.n, a = b.dataset.a;
      if (a === 'kick') { if (confirm(`Disconnect the phone on ${label(n)}? It stops sending; it can choose a camera again.`)) free(slots[n - 1], true); }
      else if (a === 'copy') { if (LAN) startLan().then(() => openMenu(b, n)); else copyInternet(n); }
      else if (a === 'stream') { api.showOnStream(n); render(); }
    });
    if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', () => { refreshDevices().then(reconcile); });
  }

  function init(appApi) {
    api = appApi;
    bind();
    if (isOn()) start();
    // camera links for OBS on this computer: the app opened its server at start (desktop.json); learn its details
    if (LAN) LAN.info().then(i => { if (i && !lanInfo) { lanInfo = i; render(); } }, () => {});
    renderButton();
  }

  // 1.4.2, for Connect (remote-host.js): a new link and PIN (the same PIN as Connect's) — every phone and camera link
  // is disconnected and the old ones stop working (OBS on this computer carries on, as before)
  function newLink(pin) {
    localStorage.setItem(LS.id, 'cmc-' + rnd(14, 'abcdefghijkmnpqrstuvwxyz23456789')); localStorage.setItem(LS.pin, /^\d{4}$/.test(pin || '') ? pin : rnd(4, '0123456789'));
    phones.forEach(c => send(c, { t: 'denied' })); viewers.forEach(v => { if (!v.conn._local) send(v.conn, { t: 'denied' }); });
    slots.forEach(s => { if (s.pid || s.conn) free(s, false, true); });
    setTimeout(() => {
      viewers.forEach(v => { if (v.conn._lan && !v.conn._local) { try { v.conn.close(); } catch (e) { /* ignore */ } } });
      phones.forEach(c => { if (c._wifi) { try { c.close(); } catch (e) { /* ignore */ } phones.delete(c); } });
      if (isOn()) start(); else { stopPeer(); render(); }
    }, 500);
  }
  // the phone cameras (cameras set to Phone), for Connect's list: live (sending), connected, away (dropped off: kept), free
  function phoneSlots() {
    return slots.filter((s, i) => cfg[i].type === 'phone').map(s => ({ n: s.n, label: label(s.n),
      state: s.stream && s.conn ? 'live' : s.conn ? 'connected' : s.pid && s.holdUntil > Date.now() ? 'away' : 'free',
      dev: s.dev, lan: !!(s.conn && s.conn._lan), rtt: s.conn && typeof s.conn._rtt === 'number' ? s.conn._rtt : s.rtt }));
  }
  window.CMCameras = {
    init, openDialog, shownNow, label, reconcile, notify, adoptDevice, N, newLink, phoneSlots,
    linkIds: () => ids(),                                   // 1.4.2: Connect's code carries the cameras' link and PIN
    turnOn: () => { if (cfg.some(c => c.type === 'phone')) turnOn(); if (LAN) startLan(true); },   // 1.4.2: opening Connect
    // 1.4.2: the stream-window viewers (Connect → Stream → Window), not the OBS ones on this computer
    // 1.5.0 (second round): all: OBS on this computer too (Set up streaming waits for it)
    streamViewers: all => [...viewers].filter(v => v.follow && (all || !v.conn._local)).map(v => ({ dev: v.conn._dev || 'Device', lan: !!v.conn._lan, local: !!v.conn._local, rtt: v.conn._rtt })),
    // 1.5.0 (second round): the stream picture's link (the camera with the lower third) for Set up streaming: 'local' (OBS on
    // this computer, the desktop app: no network needed), 'wifi' (another computer on this network), 'internet' (anywhere,
    // through the website). Starts what the link needs; '' when that way isn't possible here.
    async streamLink(kind) {
      if (kind === 'local' || kind === 'wifi') {
        if (!LAN) return '';
        const i = await startLan(true);
        return !i ? '' : kind === 'local' ? localUrl('stream') : wifiCamUrl('stream');
      }
      if (!CMOutput.hasSite()) return '';
      turnOn();
      return camUrl('stream');
    },
    stream: n => (slots[n - 1] ? slots[n - 1].stream : null),
    mirror: n => !!(cfg[n - 1] && cfg[n - 1].mirror),
    list: () => cfg.map((c, i) => ({ n: i + 1, name: c.name, type: c.type, typeName: TYPE_SHORT[c.type], live: !!slots[i].stream, label: label(i + 1) })),
    onChange: fn => listeners.add(fn),
    get usesLan() { return !!lanInfo || localStorage.getItem(LS.lan) === '1'; },
    get status() { return status; }
  };
})();
