/* 1.4.0: Phone camera — runs on the phone (camera.html). Connects to the control computer (js/cameras.js), takes a
   free camera (2–5; Camera 1 is usually the computer's own) and sends its picture peer to peer: the internet only
   introduces the phone to the computer, the picture itself comes straight over the Wi-Fi.
   Opened from the QR code, it connects. Opened without a link — from its home-screen shortcut, like the remote — it
   starts on the QR scanner, with Reconnect for the last computer. Recovery: a phone that was sending takes its camera
   back by itself after a drop — Wi-Fi blip, screen locked, page reloaded or the app reopened — for 5 minutes (the
   computer keeps the camera for it that long).
   1.4.1: the Wi-Fi way (the desktop app's Wi-Fi QR code, as iVCam): this page then comes straight from the computer
   (https://<computer>:<port>/camera, its own certificate: the phone warns the first time, Advanced → Proceed), with no
   internet at all — no connection service: it talks to the computer over plain requests (/camio, lan.js), and the
   picture is a WebRTC link between the two set up over that, straight over the Wi-Fi. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const LANMODE = !!(window.CM_LAN && window.CM_LAN.cam);   // 1.4.1: opened from the computer's Wi-Fi code
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const RES = { '480p': [854, 480], '720p': [1280, 720], '1080p': [1920, 1080] };
  const HOLD = 5 * 60 * 1000;
  const MUSIC = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };
  // this phone's own id: the computer keeps its slot for it after a drop
  const PID = (() => {
    let v = store.get('cm-cam-pid');
    if (!v && window.CMShortcut) { const c = CMShortcut.recall('cm-cam-link'); if (c && /^cp-[a-z0-9]+$/.test(c.pid || '')) { v = c.pid; store.set('cm-cam-pid', v); } }   // an iPhone shortcut: the same phone
    if (!v) { v = 'cp-' + Array.from(crypto.getRandomValues(new Uint32Array(3)), x => x.toString(36)).join(''); store.set('cm-cam-pid', v); } return v; })();
  const DEV = (() => {
    const a = navigator.userAgent;
    return /iPad/.test(a) || (/Macintosh/.test(a) && navigator.maxTouchPoints > 1) ? 'iPad' : /iPhone/.test(a) ? 'iPhone'
      : /Android/.test(a) ? (/Mobile/.test(a) ? 'Android phone' : 'Android tablet') : /Windows/.test(a) ? 'Windows' : /Mac/.test(a) ? 'Mac' : 'Device';
  })();

  /* ---------- The link: …/camera.html#id=cmc-…&pin=1234 ----------
     Kept on the phone for Reconnect and for taking the camera back after a drop. An iPhone shortcut has its own
     storage: it finds the link (and this phone's id) in a cookie instead. In the browser the link also stays in the
     address (a reload connects again); a newer code scanned here wins over the one in the address. */
  function parseLink(text) {
    try {
      const u = new URL(String(text).trim(), location.href);
      const p = new URLSearchParams(u.hash.slice(1) || u.search.slice(1));
      let id = p.get('id') || '', pin = p.get('pin') || '';
      // 1.4.2: WorshipLink Connect's code: the cameras' link and PIN are in it (cid, cpin); the camera page is next to it
      if (/\/connect(\.html)?\/?$/.test(u.pathname)) {
        id = p.get('cid') || ''; pin = p.get('cpin') || '';
        if (!/^cmc-[a-z0-9]{6,}$/.test(id) || !/^\d{4}$/.test(pin)) return null;
        const away2 = /^https?:$/.test(u.protocol) && u.origin !== location.origin, port = p.get('p');
        // the Wi-Fi code from a computer without its secure server (http): no camera that way
        if (away2 && u.protocol === 'http:' && port) return null;
        const page = u.origin + u.pathname.replace(/connect(\.html)?\/?$/, port ? 'camera' : 'camera.html') + `#id=${id}&pin=${pin}`;
        return { id, pin, url: away2 ? page : '', wifi: away2 && !!port };
      }
      if (!/^cmc-[a-z0-9]{6,}$/.test(id) || !/^\d{4}$/.test(pin)) return null;
      const away = /^https?:$/.test(u.protocol) && u.origin !== location.origin;
      // 1.4.2: a desktop app's Wi-Fi code: the computer's own address (192.168.1.20, a name ending in .local)
      return { id, pin, url: away ? u.href : '', wifi: away && (/^\d{1,3}(\.\d{1,3}){3}$/.test(u.hostname) || /\.local\.?$/i.test(u.hostname) || u.hostname.charAt(0) === '[') };
    } catch (e) { return null; }
  }
  // kept on the phone (and in a cookie, for an iPhone shortcut: js/shortcut.js)
  const SC = window.CMShortcut;
  const standalone = !!(SC && SC.standalone());   // opened from the home-screen shortcut
  function saveLink(v) { store.set('cm-cam-link', v); if (SC) SC.keep('cm-cam-link', { id: v.id, pin: v.pin, pid: PID, church: v.church || '' }); }
  function dropLink() { store.del('cm-cam-link'); if (SC) SC.forget('cm-cam-link'); }
  function lastLink() {   // the computer this phone used last
    let v = store.get('cm-cam-link');
    if (!(v && v.id) && SC) { const c = SC.recall('cm-cam-link'); if (c && /^cmc-/.test(c.id) && /^\d{4}$/.test(c.pin)) v = { id: c.id, pin: c.pin, from: '', church: c.church || '' }; }
    return v && v.id ? v : null;
  }
  let link = null;
  const live = store.get('cm-cam-live');   // it was sending a moment ago (reloaded, reopened)
  (() => {
    const fromHash = location.hash.length > 1 ? parseLink(location.href) : null, saved = lastLink();
    if (fromHash) link = saved && saved.from === location.hash ? saved : Object.assign(fromHash, { from: location.hash, church: saved && saved.id === fromHash.id ? saved.church : '' });
    // no link in the address (the shortcut): only to take the camera back after a drop; otherwise the QR scanner
    else if (saved && live && live.id === saved.id && Date.now() - live.t < HOLD) link = saved;
    if (link) saveLink({ id: link.id, pin: link.pin, from: link.from || '', church: link.church || '' });
  })();

  let peer = null, conn = null, call = null, stream = null, ready = false, denied = false;
  let n = 0, name = '', set = { res: '720p', fps: 30, face: 'back', sound: false, mic: '' };   // mic (1.4.2): '' = automatic
  let mics = [];   // 1.4.2: this phone's microphones (known once it has sent sound)
  let idle = false;                 // the computer doesn't show this camera anywhere just now: no picture sent
  let want = 0;                     // the camera this phone is sending as (or should take back): 0 = not sending
  let slots = [], choice = 0, tries = 0, retryTimer = null, setupTimer = null, lastMsg = 0, wakeLock = null, iceTimer = null, connTimer = null, starting = false;
  if (link && live && live.id === link.id && Date.now() - live.t < HOLD) want = live.n;   // take its camera back
  // 1.4.2: WorshipLink Connect passes the camera chosen there (…&cam=3): this phone asks for it (taking it over from a
  // phone that dropped off, too)
  let wantFromLink = false;
  if (link && !want) { const c = +new URLSearchParams(location.hash.slice(1)).get('cam'); if (c >= 1 && c <= 5) { want = c; wantFromLink = true; } }
  let pingAt = 0, rtt = -1;          // 1.4.2: how long a ping took (Connect shows it on the computer)

  /* ---------- Screens ---------- */
  function screen(id) { ['startScreen', 'pickScreen', 'liveScreen'].forEach(s => { $('#' + s).hidden = s !== id; }); document.body.classList.toggle('is-live', id === 'liveScreen'); }
  function setConn(kind, text) { $('#dot').className = 'dot ' + kind; $('#conn').textContent = text; }
  function toast(msg, ms) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), ms || 3000); }
  // The start screen: the QR scanner starts by itself (like the remote), with Reconnect for the last computer.
  function showStart(msg, noScan) {
    stopScan(); screen('startScreen'); $('#startErr').textContent = msg || ''; setConn('bad', 'Not connected');
    const last = lastLink();
    $('#lastBtn').hidden = !last;
    if (last) $('#lastBtn').textContent = 'Reconnect to ' + (last.church || 'the last computer');
    updateTip();
    if (!noScan) startScan();
  }
  function renderPick() {
    if (!slots.length) return;
    const mine = slots.find(s => s.state === 'mine'), last = store.get('cm-cam-last');
    // free (or this phone's own) cameras are offered first; one whose phone dropped off can be taken over (a phone whose
    // battery ran out, replaced): chosen by default only when no camera is free
    const ok = s => s.state === 'free' || s.state === 'mine' || s.state === 'away';
    const pref = s => s.state === 'free' || s.state === 'mine';
    if (!slots.some(s => s.n === choice && ok(s))) {
      choice = mine ? mine.n : last && last.id === link.id && slots.some(s => s.n === last.n && pref(s)) ? last.n : (slots.find(pref) || slots.find(ok) || {}).n || 0;
    }
    const what = s => s.state === 'mine' ? 'yours' : s.state === 'free' ? 'free' : s.state === 'away' ? 'its phone dropped off · tap to take over'
      : s.state === 'busy' ? 'in use' + (s.dev ? ' · ' + esc(s.dev) : '') : s.state === 'computer' ? 'camera on the computer' : 'off';
    $('#slotList').innerHTML = slots.map(s => `<button type="button" class="slot ${ok(s) ? '' : 'busy'} ${s.state === 'away' ? 'away' : ''} ${s.n === choice ? 'on' : ''}" data-n="${s.n}" ${ok(s) ? '' : 'disabled'}><b>Camera ${s.n}${s.name ? ' · ' + esc(s.name) : ''}</b><span>${what(s)}</span></button>`).join('');
    const c = slots.find(s => s.n === choice);
    $('#startBtn').disabled = !c;
    $('#startBtn').textContent = !c ? 'All cameras are in use' : (c.state === 'away' ? 'Take over Camera ' : 'Start Camera ') + c.n + (c.name ? ' · ' + c.name : '');
    $('#pickErr').textContent = c ? '' : 'Ask whoever runs the computer to free a camera (Cameras → Disconnect, or set one to Phone).';
  }
  function showPick(note) {
    screen('pickScreen');
    $('#pickNote').hidden = !note; $('#pickNote').textContent = note || '';
    renderPick();
  }
  $('#slotList').addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b && !b.disabled) { choice = +b.dataset.n; renderPick(); } });
  $('#startBtn').onclick = () => { if (choice) take(choice); };
  $('#otherBtn').onclick = () => { if (!confirm('Connect this phone to a different computer?')) return; stopSending(true); closeLink(); link = null; showStart(); };
  $('#lastBtn').onclick = () => {
    const l = lastLink();
    if (!l) return;
    stopScan(); link = l; denied = false; tries = 0; want = 0;
    screen('pickScreen'); $('#slotList').innerHTML = '<p class="hint">Connecting to the computer…</p>';
    connect();
  };

  /* ---------- Connection ---------- */
  let viaSite = false;   // 1.4.2: a Wi-Fi code used in the home-screen app (through the internet)
  const NOT_ANSWERING_ = LANMODE ? 'The computer isn’t answering — is WorshipLink open on it, and this phone on the same Wi-Fi?'
    : 'The computer isn’t answering — is WorshipLink open, with the internet?';
  const notAnswering = () => (viaSite ? 'The computer isn’t answering through the internet. No internet there? Scan the Wi-Fi code with the phone’s own Camera app instead.' : NOT_ANSWERING_);
  const conf = () => (window.CM_CONFIG && CM_CONFIG.peer ? Object.assign({}, CM_CONFIG.peer, { debug: 0 }) : { debug: 0 });
  function send(o) { try { if (conn && conn.open) conn.send(JSON.stringify(o)); } catch (e) { /* ignore */ } }
  function getPeer() {
    return new Promise((resolve, reject) => {
      if (peer && !peer.destroyed && !peer.disconnected && peer.open) { resolve(peer); return; }
      if (!peer || peer.destroyed) {
        peer = new Peer(conf());
        const p = peer;
        // Only the link to the connection service dropped (it does, now and then): the phone keeps talking to the computer
        // directly, so a working link is left alone (the service is reconnected below). Only while connecting, or when
        // everything is gone, does an error end the link.
        p.on('error', err => {
          if (p !== peer || (ready && !p.destroyed)) return;
          linkDown(err.type === 'peer-unavailable' ? notAnswering() : 'No internet connection — check the Wi-Fi.');
        });
        p.on('disconnected', () => { if (p === peer && !p.destroyed) setTimeout(() => { try { if (p === peer && p.disconnected && !p.destroyed) p.reconnect(); } catch (e) { /* ignore */ } }, 1500); });
      } else if (peer.disconnected) { try { peer.reconnect(); } catch (e) { /* ignore */ } }
      const p = peer, t = setTimeout(() => reject(new Error('timeout')), 15000);
      if (p.open && !p.disconnected) { clearTimeout(t); resolve(p); return; }
      p.once('open', () => { clearTimeout(t); resolve(p); });
    });
  }
  function connect() {
    if (!link || denied) return;
    clearTimeout(retryTimer); clearTimeout(setupTimer);
    closeLink();
    setConn('', tries ? 'Reconnecting…' : 'Connecting…');
    const wire = c => {
      c.on('open', () => { if (c === conn) send({ t: 'hello', id: link.id, pin: link.pin, pid: PID, dev: DEV, v: 1 }); });
      c.on('data', raw => { if (c === conn) onData(raw); });
      c.on('close', () => { if (c === conn) linkDown(); });
      c.on('error', msg => { if (c === conn) linkDown(typeof msg === 'string' ? msg : ''); });
      setupTimer = setTimeout(() => { if (c === conn && !ready) linkDown(notAnswering()); }, 12000);
    };
    if (LANMODE) { wire(conn = lanLink()); return; }
    getPeer().then(p => { wire(conn = p.connect(link.id, { reliable: true })); }, () => linkDown('No internet connection — check the Wi-Fi.'));
  }
  /* 1.4.1: the link to the computer the Wi-Fi way, shaped like a PeerJS one (open / data / close / error, send, close):
     a request that waits for what the computer says (it answers at once when there is something), and what this phone
     says sent in order, a few together. The computer forgets a link not asked about for 15 s. */
  function lanLink() {
    const CAM = window.CM_LAN.cam, h = {}, out = [];
    let key = '', sending = false, ended = false;
    const emit = (ev, a) => (h[ev] || []).slice().forEach(fn => { try { fn(a); } catch (e) { /* ignore */ } });
    const end = (ev, a) => { if (ended) return; ended = true; c.open = false; emit(ev, a); };
    const url = q => CAM + '?' + q + (key ? '&c=' + encodeURIComponent(key) : '');
    const c = {
      open: false,
      on(ev, fn) { (h[ev] = h[ev] || []).push(fn); },
      send(text) { if (ended) return; out.push(String(text)); flush(); },
      close() {
        if (ended) return;
        ended = true; c.open = false;
        if (key) fetch(url('close=1'), { method: 'POST', keepalive: true, cache: 'no-store' }).catch(() => {});
      }
    };
    async function flush() {
      if (sending || !c.open || !out.length) return;
      sending = true;
      const batch = out.splice(0, out.length);
      try {
        const r = await fetch(url('s=1'), { method: 'POST', body: JSON.stringify(batch), headers: { 'Content-Type': 'text/plain' }, cache: 'no-store' });
        if (r.status === 410) { end('close'); return; }
        if (!r.ok) throw new Error(String(r.status));
      } catch (e) {   // a blip: again in a moment (a link that is really gone is noticed by the silence check)
        if (ended) return;
        out.unshift(...batch);
        setTimeout(() => { sending = false; flush(); }, 700);
        return;
      }
      sending = false; flush();
    }
    async function poll() {
      let fails = 0;
      while (!ended) {
        try {
          const r = await fetch(url('w=1'), { cache: 'no-store' });
          if (r.status === 410) { end('close'); return; }
          if (!r.ok) throw new Error(String(r.status));
          const list = await r.json();
          fails = 0;
          for (const m of list) { if (ended) return; emit('data', m); }
        } catch (e) {
          if (ended) return;
          if (++fails >= 3) { end('error', notAnswering()); return; }
          await new Promise(res => setTimeout(res, 800));
        }
      }
    }
    fetch(url('open=1'), { method: 'POST', cache: 'no-store' })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(j => {
        key = String(j.c || '');
        if (ended) { if (key) fetch(url('close=1'), { method: 'POST', keepalive: true }).catch(() => {}); return; }
        c.open = true; emit('open'); poll(); flush();
      }, () => end('error', notAnswering()));
    return c;
  }
  // the page closed or reloaded: the computer hears it at once (it keeps the camera for this phone, as after a drop)
  if (LANMODE) window.addEventListener('pagehide', () => { if (conn && conn.open) conn.close(); });
  function closeLink() {
    ready = false;
    hangUp();
    const c = conn; conn = null;
    if (c) try { c.close(); } catch (e) { /* ignore */ }
  }
  // the link dropped: try again, sooner at first (1, 2, 4, 8, 10 s …); the camera keeps running for a quick comeback
  function linkDown(msg) {
    if (denied) return;
    const was = ready;
    closeLink();
    if (!link) return;
    tries++;
    setConn(was || tries < 3 ? '' : 'bad', tries < 3 ? 'Reconnecting…' : (msg || 'Reconnecting…'));
    banner(want ? 'Reconnecting… the camera comes back by itself' + (tries >= 3 && msg ? ' — ' + msg : '') : '');
    if (tries >= 3 && !$('#pickScreen').hidden) $('#pickErr').textContent = (msg || 'Not connected.') + ' If the computer made a new PIN: “Connect to a different computer” below, and scan the new code.';
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, Math.min(10000, 1000 * Math.pow(2, Math.min(tries - 1, 4))));
  }
  function onData(raw) {
    let m;
    try { m = JSON.parse(raw); } catch (e) { return; }
    lastMsg = Date.now();
    if (denied) return;
    if (m.t === 'denied') {
      denied = true; closeLink(); stopSending(true);
      dropLink(); link = null;
      showStart('This QR code is out of date (the computer made a new link and PIN). Scan the new one: Connect on the computer.');
      return;
    }
    if (m.t === 'welcome') {
      ready = true; tries = 0; clearTimeout(setupTimer); $('#pickErr').textContent = '';
      const church = String(m.church || '').trim();
      $('#church').textContent = church ? church + ' · camera' : 'WorshipLink camera';
      if (church && church !== link.church) { link.church = church; saveLink(link); }
      setConn('ok', 'Connected');
      slots = m.slots || [];
      const back = want && slots.find(s => s.n === want && (s.state === 'mine' || s.state === 'free' || (wantFromLink && s.state === 'away')));
      if (back) take(want);
      else { if (want) { stopSending(true); showPick(wantFromLink ? `Camera ${want} is in use by another phone. Choose a camera.` : `Camera ${want} was taken by another phone. Choose a camera.`); } else showPick(); }
      wantFromLink = false;
      return;
    }
    if (m.t === 'pong') { if (pingAt) rtt = Date.now() - pingAt; pingAt = 0; return; }
    // 1.4.1, the Wi-Fi way: the computer's answer to this phone's picture link, and its network addresses
    if (m.t === 'answer' && call && call.lan && m.g === call.g) { call.peerConnection.setRemoteDescription({ type: 'answer', sdp: String(m.sdp) }).catch(() => {}); return; }
    if (m.t === 'ice' && call && call.lan && m.g === call.g && m.c) { call.peerConnection.addIceCandidate(m.c).catch(() => {}); return; }
    if (m.t === 'slots') { slots = m.slots || []; if (!$('#pickScreen').hidden) renderPick(); return; }
    if (m.t === 'refused') { slots = m.slots || slots; stopSending(true); showPick(m.msg); return; }
    if (m.t === 'granted') {
      n = m.n; name = m.name || ''; set = Object.assign(set, m.set || {});
      want = n; store.set('cm-cam-last', { id: link.id, n });
      startSending();
      return;
    }
    if (m.t === 'idle') { idle = !!m.on; applyIdle(); return; }
    if (m.t === 'set') { set = Object.assign(set, m.set || {}); if (want) restartCamera(); return; }
    if (m.t === 'kick') { stopSending(true); showPick('The computer disconnected this phone. Choose a camera to start again.'); }
  }
  function take(k) { choice = k; send({ t: 'take', n: k }); }
  // every 3 s: the battery, and a check of the link (nothing heard for 10 s = gone)
  setInterval(async () => {
    if (!ready) return;
    if (Date.now() - lastMsg > 10000) { linkDown(); return; }
    let bat;
    try { if (navigator.getBattery) bat = (await navigator.getBattery()).level; } catch (e) { /* ignore */ }
    send(rtt >= 0 ? { t: 'ping', bat, rtt } : { t: 'ping', bat }); pingAt = Date.now();
    if (want) store.set('cm-cam-live', { id: link.id, n: want, t: Date.now() });
  }, 3000);

  /* ---------- The camera ---------- */
  function cameraError(e) {
    const k = e && e.name;
    return k === 'NotAllowedError' || k === 'SecurityError' ? 'The camera was not allowed. Allow the camera (and microphone, for sound) for this page in the phone’s settings, then tap Start again.'
      : k === 'NotReadableError' || k === 'AbortError' ? 'The camera is in use by another app. Close it, then tap Start again.'
        : 'The camera could not start (' + ((e && e.message) || k || 'unknown') + ').';
  }
  async function getCamera() {
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }   // iPhone: one camera at a time
    const [w, h] = RES[set.res] || RES['720p'];
    const video = { facingMode: set.face === 'front' ? 'user' : 'environment', width: { ideal: w }, height: { ideal: h }, frameRate: { ideal: +set.fps || 30 } };
    // 1.4.2: the microphone picked (on the computer or here); automatic = the phone's own choice (one plugged in takes over)
    const audio = set.sound ? Object.assign({}, MUSIC, set.mic ? { deviceId: { exact: set.mic } } : {}) : false;
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({ video, audio }); }
    catch (e) {
      if (set.sound && set.mic && /NotFound|NotReadable|Overconstrained/.test(e.name)) {   // that microphone isn't plugged in
        try { s = await navigator.mediaDevices.getUserMedia({ video, audio: MUSIC }); toast('That microphone isn’t plugged in: using the phone’s own choice.', 5000); }
        catch (e2) { /* as below */ }
      }
      if (s) { /* got it */ }
      else if (set.sound && (e.name === 'NotAllowedError' || e.name === 'NotFoundError')) {   // no microphone: the picture anyway
        s = await navigator.mediaDevices.getUserMedia({ video, audio: false });
        toast('The microphone was not allowed: sending the picture without sound.', 5000);
      } else if (e.name === 'OverconstrainedError') s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: video.facingMode }, audio: set.sound ? MUSIC : false });
      else throw e;
    }
    stream = s;
    s.getTracks().forEach(t => { t.enabled = !idle; });
    s.getVideoTracks().forEach(t => { t.onended = () => { if (stream === s && want && !document.hidden) restartCamera(); }; });
    const v = $('#preview');
    v.srcObject = s; v.style.transform = set.face === 'front' ? 'scaleX(-1)' : '';
    v.play().catch(() => {});
    sendMics();
    return s;
  }
  // 1.4.2: the phone's microphones and the one in use, for the computer's Cameras window (names show once allowed)
  async function sendMics() {
    const tr = stream && stream.getAudioTracks()[0];
    if (!tr) { mics = []; renderMic(); return; }
    try {
      mics = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId && !/^(default|communications)$/.test(d.deviceId))
        .map((d, i) => ({ id: d.deviceId, label: d.label || 'Microphone ' + (i + 1) }));
    } catch (e) { mics = []; }
    send({ t: 'mics', list: mics, label: tr.label || '' });
    renderMic();
  }
  if (navigator.mediaDevices && navigator.mediaDevices.addEventListener) navigator.mediaDevices.addEventListener('devicechange', () => { if (stream) sendMics(); });
  // the microphone button, next to Front / back (with Sound only): the list of the phone's microphones
  const micName = () => { const tr = stream && stream.getAudioTracks()[0]; return tr ? (tr.label || 'Microphone') : ''; };
  function renderMic() {
    const b = $('#micBtn'), on = !!(set.sound && stream && stream.getAudioTracks().length);
    b.hidden = !on;
    if (!on) { $('#micPick').hidden = true; return; }
    const nm = micName();
    b.textContent = '🎤 ' + (nm.length > 18 ? nm.slice(0, 17) + '…' : nm) + ' ▾';
    b.title = 'Microphone: ' + nm;
  }
  function openMics() {
    const box = $('#micPick');
    if (!box.hidden) { box.hidden = true; return; }
    const tr = stream && stream.getAudioTracks()[0], cur = tr && tr.getSettings ? tr.getSettings().deviceId || '' : '';
    const rows = [['', 'Automatic', 'the phone’s choice: a plugged-in mic takes over']].concat(mics.map(m => [m.id, m.label, m.id === cur ? 'in use' : '']));
    box.innerHTML = '<div class="mic-h">Microphone</div>' + rows.map(([id, t, note]) => `<button type="button" data-mic="${esc(id)}" class="${(set.mic || '') === id ? 'on' : ''}"><span>${esc(t)}</span>${note ? `<small>${esc(note)}</small>` : ''}</button>`).join('');
    box.hidden = false;
  }
  $('#micBtn').onclick = openMics;
  $('#micPick').addEventListener('click', e => {
    const b = e.target.closest('[data-mic]'); if (!b) return;
    $('#micPick').hidden = true;
    if ((set.mic || '') === b.dataset.mic) return;
    set.mic = b.dataset.mic; send({ t: 'mic', mic: set.mic });   // the computer keeps it for this camera
    restartCamera();
  });
  async function startSending() {
    if (starting) return;
    starting = true;
    try {
      if (!stream || !stream.getVideoTracks().some(t => t.readyState === 'live') || stream._key !== key()) { await getCamera(); stream._key = key(); }
      screen('liveScreen'); keepAwake(); renderLive();
      placeCall();
    } catch (e) {
      want = 0; store.del('cm-cam-live'); send({ t: 'stop' });
      showPick(cameraError(e));
    } finally { starting = false; }
  }
  const key = () => JSON.stringify([set.res, set.fps, set.face, set.sound, set.mic || '']);
  async function restartCamera() {
    try { await getCamera(); stream._key = key(); renderLive(); if (ready && !(await swapTracks(stream))) placeCall(); }
    catch (e) { toast(cameraError(e), 6000); }
  }
  // 1.4.2: the same kinds of tracks as the call already sends (another microphone, the other camera, another size or
  // frame rate): swapped on the picture's link as it is. No new call, so no gap on the stream or in OBS, and nothing to
  // ask of the connection service. Sound turned on or off changes the kinds: that needs a new call (as before).
  async function swapTracks(s) {
    const c = call, pc = c && c.peerConnection;
    if (!pc || !want || !pc.getSenders || !/connected|completed/.test(pc.iceConnectionState)) return false;
    const senders = pc.getSenders().filter(sn => sn.track), tracks = s.getTracks();
    const kinds = a => a.map(t => t.kind).sort().join();
    if (!senders.length || kinds(senders.map(sn => sn.track)) !== kinds(tracks)) return false;
    try { await Promise.all(senders.map(sn => sn.replaceTrack(tracks.find(t => t.kind === sn.track.kind)))); }
    catch (e) { return false; }
    if (c === call) { tune(pc); renderLive(); }
    return c === call && stream === s;
  }
  function hangUp() { clearTimeout(iceTimer); clearTimeout(connTimer); const c = call; call = null; if (c) try { c.close(); } catch (e) { /* ignore */ } renderLive(); }
  // 1.4.1, the Wi-Fi way: the picture link set up through the computer's own server (no connection service, nothing
  // in between: straight over the Wi-Fi). Shaped like a PeerJS call (peerConnection, close, on('close')).
  let callGen = 0;
  function lanCall(st) {
    const pc = new RTCPeerConnection({ iceServers: [] }), g = ++callGen, h = {};
    const c = { lan: true, g, peerConnection: pc, on(ev, fn) { (h[ev] = h[ev] || []).push(fn); },
      close() { if (c.closed) return; c.closed = true; try { pc.close(); } catch (e) { /* ignore */ } (h.close || []).forEach(fn => fn()); } };
    st.getTracks().forEach(t => pc.addTrack(t, st));
    pc.onicecandidate = e => { if (e.candidate && call === c) send({ t: 'ice', g, c: e.candidate.toJSON() }); };
    pc.createOffer().then(o => pc.setLocalDescription(o))
      .then(() => { if (call === c) send({ t: 'offer', g, n: want, pid: PID, sdp: pc.localDescription.sdp }); })
      .catch(() => { if (call === c) c.close(); });
    return c;
  }
  let calls = 0;   // calls placed (the tests: a swap places none)
  function placeCall() {
    hangUp();
    if (!ready || (!LANMODE && !peer) || !stream || !want) return;
    let c;
    try { c = call = LANMODE ? lanCall(stream) : peer.call(link.id, stream, { metadata: { pid: PID, n: want } }); } catch (e) { return; }
    if (!c) return;
    calls++;
    // the picture's own link: watched, and placed again if it fails while the computer link is fine
    const watch = () => {
      const pc = c.peerConnection;
      if (!pc) { setTimeout(watch, 200); return; }
      const check = () => {
        if (c !== call) return;
        const st = pc.iceConnectionState;
        if ((st === 'connected' || st === 'completed') && !c._tuned) { c._tuned = true; tune(pc); }
        renderLive();
        if (st === 'failed') placeCall();
        else if (st === 'disconnected') { clearTimeout(iceTimer); iceTimer = setTimeout(() => { if (c === call && pc.iceConnectionState === 'disconnected') placeCall(); }, 6000); }
      };
      pc.addEventListener('iceconnectionstatechange', check);
      check();
    };
    watch();
    // not connected after 15 s (the computer never got it, e.g. its link to the service was down): place it again
    clearTimeout(connTimer);
    connTimer = setTimeout(() => { const pc = c.peerConnection; if (c === call && ready && want && !(pc && /connected|completed/.test(pc.iceConnectionState))) placeCall(); }, 15000);
    c.on('close', () => { if (c === call) { call = null; renderLive(); if (ready && want) setTimeout(() => { if (!call && ready && want) placeCall(); }, 1500); } });
  }
  // Enough bits for the size chosen (the browser's own limit can be lower), so the picture stays sharp on a good Wi-Fi
  const BITRATE = { '480p': 1500000, '720p': 3000000, '1080p': 6000000 };
  function tune(pc) {
    pc.getSenders().forEach(sn => {
      if (!sn.track || sn.track.kind !== 'video') return;
      const p = sn.getParameters();
      if (!p.encodings || !p.encodings[0]) return;
      p.encodings[0].maxBitrate = BITRATE[set.res] || BITRATE['720p'];
      sn.setParameters(p).catch(() => {});
    });
  }
  // A tip until the camera is allowed for good: phones otherwise ask every time
  async function updateTip() {
    let state = '';
    try { state = (await navigator.permissions.query({ name: 'camera' })).state; } catch (e) { /* not on every phone */ }
    const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    let tip = '';
    if (state === 'denied') tip = ios ? 'The camera is blocked for this page. In Safari: tap aA in the address bar → Website Settings → Camera → Allow.'
      : 'The camera is blocked for this page. Tap the icon to the left of the address → Permissions → Camera → Allow.';
    else if (state !== 'granted') tip = ios ? (standalone ? 'iPhone asks for the camera each time this app opens: tap Allow.'
      : 'So Safari doesn’t ask every time: tap aA in the address bar → Website Settings → Camera → Allow (and Microphone, for Sound).')
      : 'So the phone doesn’t ask every time: when it asks for the camera, choose “Allow while visiting the site” (not “Allow this time”).';
    document.querySelectorAll('.cam-tip').forEach(p => { p.textContent = tip; p.hidden = !tip; });
  }
  function stopSending(silent) {
    if (want && !silent) send({ t: 'stop' });
    want = 0; store.del('cm-cam-live');
    hangUp();
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
    $('#preview').srcObject = null; $('#micPick').hidden = true;
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  }
  $('#stopBtn').onclick = () => { if (!confirm('Stop sending this camera?')) return; stopSending(); showPick(); };
  $('#flipBtn').onclick = () => { set.face = set.face === 'front' ? 'back' : 'front'; send({ t: 'face', face: set.face }); restartCamera(); };

  function applyIdle() { if (stream) stream.getTracks().forEach(t => { t.enabled = !idle; }); renderLive(); }
  function banner(text) { const b = $('#banner'); b.hidden = !text; b.textContent = text || ''; }
  function renderLive() {
    if ($('#liveScreen').hidden) return;
    const pc = call && call.peerConnection, st = pc ? pc.iceConnectionState : '';
    const on = ready && (st === 'connected' || st === 'completed');
    $('#liveTag').textContent = (on ? (idle ? '● Standby · ' : '● LIVE · ') : '○ Connecting… · ') + `Camera ${n}` + (name ? ' · ' + name : '');
    $('#liveTag').classList.toggle('off', !on);
    $('#liveTag').classList.toggle('idle', on && idle);
    $('#liveTag').title = idle ? 'Not shown anywhere just now: no picture is sent until the computer needs it' : '';
    const tr = stream && stream.getVideoTracks()[0], ts = tr && tr.getSettings ? tr.getSettings() : {};
    $('#liveInfo').textContent = (ts.height ? Math.min(ts.width, ts.height) + 'p' : set.res) + ' · ' + (Math.round(ts.frameRate) || set.fps) + ' fps · ' + (stream && stream.getAudioTracks().length ? '🎤 ' + micName() : '🎤 off');
    renderMic();
    if (ready) banner('');
  }
  async function keepAwake() {
    try { if ('wakeLock' in navigator && !wakeLock && !document.hidden) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { wakeLock = null; }); } } catch (e) { /* ignore */ }
  }
  // back on screen: the camera again if the phone stopped it (screen locked, another app), and the link checked
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { stopScan(); return; }
    if (want) { keepAwake(); if (!stream || !stream.getVideoTracks().some(t => t.readyState === 'live')) restartCamera(); }
    if (link && !ready && !denied) { tries = 0; connect(); }
  });
  window.addEventListener('online', () => { if (link && !ready && !denied) { tries = 0; connect(); } });
  const portrait = window.matchMedia('(orientation: portrait)');
  const turn = () => { $('#turnHint').hidden = !portrait.matches; };
  if (portrait.addEventListener) portrait.addEventListener('change', turn); else portrait.addListener(turn);
  turn();

  /* ---------- Scanning the QR code (no link yet, or a new PIN) ---------- */
  let scanStream = null, scanRaf = 0, scanTok = null;
  function loadQr() {
    if (window.jsQR) return Promise.resolve();
    return new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'vendor/jsqr.js'; s.onload = res; s.onerror = () => rej(new Error(LANMODE ? 'The QR reader did not load' : 'The QR reader did not load — check the internet')); document.head.appendChild(s); });
  }
  async function startScan() {
    if (scanStream || scanTok) return;
    const tok = scanTok = {};   // Reconnect (or a scan elsewhere) while the camera is starting: it gives up
    let st;
    try { await loadQr(); st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); }
    catch (e) {
      if (scanTok !== tok) return;
      scanTok = null;
      $('#startErr').textContent = e.name === 'NotAllowedError' ? 'The camera was not allowed. Allow it in the phone settings, or paste the link instead.' : (e.message || 'The camera could not start');
      updateTip(); return;
    }
    if (scanTok !== tok) { st.getTracks().forEach(t => t.stop()); return; }
    scanStream = st; updateTip();
    const v = $('#scanVideo'); v.srcObject = scanStream; await v.play().catch(() => {});
    $('#scanBtn').hidden = true; $('#scanBox').hidden = false;
    const cv = document.createElement('canvas'), ctx = cv.getContext('2d', { willReadFrequently: true });
    const tick = () => {
      if (!scanStream) return;
      if (v.readyState >= 2 && v.videoWidth) {
        const k = Math.min(1, 640 / Math.max(v.videoWidth, v.videoHeight));
        cv.width = Math.round(v.videoWidth * k); cv.height = Math.round(v.videoHeight * k);
        ctx.drawImage(v, 0, 0, cv.width, cv.height);
        const code = window.jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height, { inversionAttempts: 'dontInvert' });
        if (code && code.data) { const l = parseLink(code.data); if (l) { if (navigator.vibrate) navigator.vibrate(60); useLink(l); return; } $('#startErr').textContent = 'That QR code is not a WorshipLink camera code (Stream → Cameras…).'; }
      }
      scanRaf = requestAnimationFrame(tick);
    };
    scanRaf = requestAnimationFrame(tick);
  }
  function stopScan() {
    cancelAnimationFrame(scanRaf); scanTok = null;
    if (scanStream) { scanStream.getTracks().forEach(t => t.stop()); scanStream = null; }
    $('#scanVideo').srcObject = null; $('#scanBox').hidden = true; $('#scanBtn').hidden = false;
  }
  function useLink(l) {
    stopScan();
    // 1.4.2: in the home-screen app a desktop app's Wi-Fi code is used here, through the internet, with the same code:
    // such an app can't open the computer's own page (an iPhone opens it inside the app, which refuses the computer's
    // certificate: "nothing happens")
    if (l.url && !(l.wifi && standalone)) { location.href = l.url; return; }   // another WorshipLink website's camera page, or the computer's
    viaSite = !!l.url;
    $('#viaNote').hidden = !viaSite;
    link = { id: l.id, pin: l.pin, from: location.hash.length > 1 ? location.hash : '' };
    saveLink(link);
    // in the browser the link goes into the address too (a reload connects again). Not in the shortcut: an iPhone
    // takes the camera permission back whenever a home-screen app's address changes.
    if (!standalone && (!location.hash || location.hash.length < 2)) try { history.replaceState(null, '', location.pathname + `#id=${l.id}&pin=${l.pin}`); link.from = location.hash; saveLink(link); } catch (e) { /* ignore */ }
    denied = false; tries = 0; want = 0; $('#startErr').textContent = '';
    screen('pickScreen'); $('#slotList').innerHTML = '<p class="hint">Connecting to the computer…</p>';
    connect();
  }
  $('#scanBtn').onclick = startScan;
  $('#scanStop').onclick = stopScan;
  $('#linkGo').onclick = () => { const l = parseLink($('#linkInput').value); if (!l) { $('#startErr').textContent = 'That is not a camera link. On the computer: Connect → scan its code (or Copy link under a camera).'; return; } useLink(l); };

  /* ---------- Start ---------- */
  document.querySelectorAll('.app-ver').forEach(p => { p.textContent = 'WorshipLink ' + (window.CM_VERSION || ''); });
  if (LANMODE) {
    // the Wi-Fi page: no home-screen shortcut (the page comes from the computer, with its own certificate)
    ['#scStart', '#scPick'].forEach(q => { const b = $(q); if (!b) return; b.hidden = false; b.className = 'lan-note';
      b.innerHTML = '<b>Straight from the computer, over the Wi-Fi.</b> No internet needed. No shortcut for this page: next time, scan the <b>Wi-Fi</b> code again (Connect on the computer).'; });
  } else if (window.CMShortcut) { CMShortcut.mount($('#scStart'), 'WorshipLink Camera', 'icons/camera-192.png'); CMShortcut.mount($('#scPick'), 'WorshipLink Camera', 'icons/camera-192.png'); }
  if (!LANMODE && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('camera-sw.js', { scope: './camera' }).catch(() => {});
  if (!window.isSecureContext || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showStart('This page can’t use the camera here: open it from your WorshipLink website (https).', true);
    $('#scanBtn').disabled = true;
  } else if (!LANMODE && typeof Peer === 'undefined') showStart('The connection library did not load — check the internet, then reload.', true);
  else if (link) { screen('pickScreen'); $('#slotList').innerHTML = '<p class="hint">Connecting to the computer…</p>'; updateTip(); connect(); }
  else showStart();
  window.CMCamera = { get state() { return { ready, want, n, live: !!(call && call.peerConnection && /connected|completed/.test(call.peerConnection.iceConnectionState)), slots, link, wifi: LANMODE, calls }; } };
})();
