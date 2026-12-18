/* 1.4.0: "Create shortcut" — puts the phone remote or the phone camera on the home screen as its own app.
   Android (Chrome, Edge, Samsung Internet): the button opens the phone's own "Install app" box — once the browser
   offers it (Chrome waits until the page has been used a little); until then it shows the browser-menu steps.
   iPhone / iPad: websites can't do that themselves, so the button shows the three taps in Safari.
   Hidden once the page runs from the shortcut, and on computers.
   Also here: a small cookie store for the link (CMShortcut.keep/recall/forget). An iPhone shortcut has its own storage,
   but is given the website's cookies when it is made (iOS 17.2 and later), so the link goes there too. */
(function () {
  'use strict';
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const iosOther = ios && /CriOS|EdgiOS|FxiOS/.test(ua);   // Chrome, Edge or Firefox on iPhone: Share is in the address bar
  const android = /Android/.test(ua);
  const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
  let deferred = null, installed = false;
  const cards = [];
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; show(); });
  window.addEventListener('appinstalled', () => { deferred = null; installed = true; show(); });

  const CSS = `.sc-card{margin:18px 0 0;padding:14px;border-radius:14px;border:1px solid var(--line,#2c313b);background:var(--panel,#1b1e24);text-align:left}
.sc-row{display:flex;gap:12px;align-items:center}.sc-row img{width:44px;height:44px;border-radius:10px;flex:none}
.sc-row div{font-size:14px;line-height:1.35;color:var(--muted,#c9ced8)}.sc-row b{color:var(--text,#fff)}
.sc-btn{margin-top:12px;width:100%;height:44px;border-radius:10px;border:1px solid var(--accent,#e8b14a);background:transparent;color:var(--accent,#e8b14a);font:inherit;font-weight:700;font-size:15px;cursor:pointer}
.sc-shade{position:fixed;inset:0;background:#000a;z-index:99}
.sc-sheet{position:fixed;left:0;right:0;bottom:0;z-index:100;background:var(--panel,#1b1e24);color:var(--text,#e9ecf1);border-radius:20px 20px 0 0;padding:20px 22px calc(26px + env(safe-area-inset-bottom));border-top:1px solid var(--line,#2c313b);font-size:15px;text-align:left}
.sc-head{display:flex;justify-content:space-between;align-items:center}.sc-head b{font-size:18px}
.sc-x{background:none;border:0;color:var(--muted,#98a1b3);font-size:22px;padding:4px 8px;cursor:pointer}
.sc-sheet p{color:var(--muted,#98a1b3);margin:6px 0 14px;font-size:13.5px}
.sc-steps{display:grid;gap:12px}.sc-step{display:flex;gap:12px;align-items:center}
.sc-n{flex:none;width:28px;height:28px;border-radius:50%;background:var(--accent,#e8b14a);color:#1d1300;font-weight:700;display:grid;place-items:center}
.sc-tip{margin-top:16px;padding:10px 12px;border-radius:10px;background:#16202c;border:1px solid #2b4a6a;font-size:13px;color:#b9d6f5}
.sc-arrow{text-align:center;margin-top:12px;font-size:40px;line-height:1;color:#4da3ff}`;
  const SHARE = '<svg width="20" height="22" viewBox="0 0 20 22" style="vertical-align:-4px"><path d="M10 2v12M5.5 6.5 10 2l4.5 4.5M4 9H2.5v11h15V9H16" fill="none" stroke="#4da3ff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const ADD = '<span style="display:inline-grid;place-items:center;width:20px;height:20px;border:1.6px solid currentColor;border-radius:5px;font-size:15px;line-height:1;vertical-align:-4px">+</span>';

  function guide(name) {
    const shade = document.createElement('div'), sheet = document.createElement('div');
    shade.className = 'sc-shade'; sheet.className = 'sc-sheet';
    sheet.setAttribute('role', 'dialog');
    if (!ios) {   // Android before the browser offers its Install box
      sheet.innerHTML = `<div class="sc-head"><b>Create a shortcut</b><button class="sc-x" aria-label="Close">✕</button></div>
      <p>From the browser’s menu:</p>
      <div class="sc-steps">
        <div class="sc-step"><span class="sc-n">1</span><span>Tap the menu: <b>⋮</b> at the top right (Chrome, Edge), or <b>≡</b> at the bottom (Samsung Internet)</span></div>
        <div class="sc-step"><span class="sc-n">2</span><span>Tap <b>Add to Home screen</b> or <b>Install app</b> (Samsung Internet: <b>Add page to → Home screen</b>)</span></div>
        <div class="sc-step"><span class="sc-n">3</span><span>Tap <b>Install</b> or <b>Add</b></span></div></div>
      <div class="sc-tip">${esc(name)} then opens from the home screen, on the QR scanner, with <b>Reconnect</b> for the last computer.</div>`;
    } else sheet.innerHTML = `<div class="sc-head"><b>Create a shortcut on ${/iPad/.test(ua) || navigator.maxTouchPoints > 1 && !/iPhone/.test(ua) ? 'iPad' : 'iPhone'}</b><button class="sc-x" aria-label="Close">✕</button></div>
      <p>${iosOther ? 'It takes three taps:' : 'iPhone doesn’t let websites add it for you. It takes three taps in Safari:'}</p>
      <div class="sc-steps">
        <div class="sc-step"><span class="sc-n">1</span><span>Tap Share ${SHARE} ${iosOther ? 'in the address bar (top)' : 'at the bottom of Safari'}</span></div>
        <div class="sc-step"><span class="sc-n">2</span><span>Scroll down, tap <b>Add to Home Screen</b> ${ADD}</span></div>
        <div class="sc-step"><span class="sc-n">3</span><span>Tap <b>Add</b> (top right)</span></div></div>
      <div class="sc-tip">${esc(name)} then opens from the home screen, on the QR scanner, with <b>Reconnect</b> for the last computer.</div>
      ${iosOther ? '' : '<div class="sc-arrow">↓</div>'}`;
    const close = () => { shade.remove(); sheet.remove(); };
    shade.onclick = close; sheet.querySelector('.sc-x').onclick = close;
    document.body.append(shade, sheet);
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const can = () => !standalone() && !installed && (!!deferred || ios || android);
  function show() { cards.forEach(c => { c.hidden = !can(); }); }

  // el: where the card goes. name: the app's name. icon: its icon.
  function mount(el, name, icon) {
    if (!el) return;
    if (!document.getElementById('sc-css')) { const st = document.createElement('style'); st.id = 'sc-css'; st.textContent = CSS; document.head.appendChild(st); }
    el.classList.add('sc-card');
    el.innerHTML = `<div class="sc-row"><img src="${esc(icon)}" alt=""><div><b>${esc(name)}</b><br>Open it from your home screen next time.</div></div>
      <button type="button" class="sc-btn">📲 Create shortcut</button>`;
    el.querySelector('.sc-btn').onclick = () => {
      if (deferred) {
        const d = deferred;
        d.prompt();
        (d.userChoice || Promise.resolve({})).then(r => { if (r && r.outcome === 'accepted') { deferred = null; installed = true; show(); } });
      } else if (ios || android) guide(name);
    };
    cards.push(el);
    show();
  }
  // the link, kept in a cookie too (see above): only for this page (…/camera and …/camera.html), about a year
  const paths = () => { const p = location.pathname; return /\.html$/.test(p) ? [p, p.slice(0, -5)] : [p, p + '.html']; };
  function keep(name, value) {
    try {
      const v = encodeURIComponent(JSON.stringify(value));
      paths().forEach(p => { document.cookie = `${name}=${v}; path=${p}; max-age=${400 * 86400}; SameSite=Strict${location.protocol === 'https:' ? '; Secure' : ''}`; });
    } catch (e) { /* ignore */ }
  }
  function recall(name) {
    try { const m = document.cookie.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)')); return m ? JSON.parse(decodeURIComponent(m[1])) : null; } catch (e) { return null; }
  }
  function forget(name) { try { paths().forEach(p => { document.cookie = `${name}=; path=${p}; max-age=0`; }); } catch (e) { /* ignore */ } }
  window.CMShortcut = { mount, standalone, keep, recall, forget, get available() { return can(); } };
})();
