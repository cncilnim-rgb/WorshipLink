/* Stage window (17.5) — for the people on stage (a confidence monitor): the live slide as the projector shows it but
   without the background (white text on black), the date and time at the upper left and the countdown timer
   (Function tab) at the upper right. Like the output window it is a pop-up that this page draws into; its clock runs
   on the pop-up's own timer, so it keeps ticking when the control window is minimised or covered. */
(function () {
  'use strict';
  let win = null, display = null, els = null, ticker = 0;
  let timer = { run: false, end: 0, left: 0, dur: 0 }, lastState = null, lastTheme = null;
  let shape = 'auto';   // 1.4.2: the Stage's slide shape (the ▾ panel beside Stage: Slide shape), set by app.js

  const CSS = `html,body{margin:0;height:100%;background:#000;color:#fff;overflow:hidden;font-family:system-ui,'Segoe UI',Roboto,sans-serif;-webkit-user-select:none;user-select:none}
#bar{position:fixed;left:0;top:0;right:0;height:13vh;display:flex;align-items:center;gap:3vw;padding:0 3vw;box-sizing:border-box;border-bottom:.3vh solid #262626;background:#000;z-index:2}
#clock{font-size:6.4vh;font-weight:650;font-variant-numeric:tabular-nums;white-space:nowrap;line-height:1}
#clock small{font-size:4vh;font-weight:500;color:#a8a8a8;margin-right:1.6vw}
#mode{flex:1;text-align:center}
#mode span{display:inline-block;font-size:3.4vh;font-weight:800;letter-spacing:.12em;padding:.6vh 1.6vw;border-radius:1vh;background:#2b2b2b;color:#ddd}
#mode span.black{background:#fff;color:#000}
#timer{font-size:8.6vh;font-weight:750;font-variant-numeric:tabular-nums;white-space:nowrap;line-height:1;min-width:1ch;text-align:right}
#timer.warn{color:#f5b942}
#timer.over{color:#ff4d4f}
#timer.paused{opacity:.5}
#timer small{font-size:3vh;font-weight:700;letter-spacing:.1em;margin-right:1vw;vertical-align:middle;color:#a8a8a8}
#slide{position:fixed;left:0;right:0;top:13vh;bottom:0;width:auto;height:auto}
body.idle{cursor:none}
.fs{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);cursor:pointer;z-index:5}
.fs div{font:600 22px system-ui,sans-serif;background:#e2b04a;color:#1b1505;padding:16px 26px;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.5);text-align:center;line-height:1.4}
.fs small{display:block;font-weight:400;font-size:14px;opacity:.8}
body.full .fs{display:none}`;

  const pad = n => String(n).padStart(2, '0');
  // 5:00 → 0:01 while counting down (rounded up, so 0:00 is the moment it ends); after that the extra time, −0:12.
  function fmt(ms) {
    const over = ms < 0, s = over ? Math.floor(-ms / 1000) : Math.ceil(ms / 1000);
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return (over ? '−' : '') + (h ? h + ':' + pad(m) : m) + ':' + pad(sec);
  }
  const remaining = t => (t.run ? t.end - Date.now() : t.left);

  // 17.5.2: the date and time formats are made once (making them four times a second cost more than the clock itself)
  const DATE_FMT = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  const TIME_FMT = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' });
  function tick() {
    if (!els) return;
    const now = new Date();
    const date = DATE_FMT.format(now);
    const time = TIME_FMT.format(now);
    const c = `<small>${date}</small>${time}`;
    if (els.clock._c !== c) { els.clock.innerHTML = c; els.clock._c = c; }
    const t = timer, on = t.run || t.left !== 0 || t.dur > 0;
    let text = '', cls = '';
    if (on && (t.dur || t.run || t.left)) {
      const r = remaining(t);
      text = (t.run ? '' : '<small>PAUSED</small>') + fmt(r);
      cls = (r < 0 ? 'over' : r <= 60000 ? 'warn' : '') + (t.run ? '' : ' paused');
    }
    if (els.timer._t !== text) { els.timer.innerHTML = text; els.timer._t = text; }
    if (els.timer.className !== cls.trim()) els.timer.className = cls.trim();
  }

  function open(onKey) {
    if (win && !win.closed) { win.focus(); return win; }
    const w = window.open('', 'cm-stage', 'popup,width=960,height=540');
    if (!w) return null;
    const d = w.document;
    d.title = 'Stage — WorshipLink';
    d.body.innerHTML = '';
    const st = d.createElement('style'); st.textContent = CSS; d.head.appendChild(st);
    d.body.insertAdjacentHTML('beforeend', '<div id="bar"><div id="clock"></div><div id="mode"></div><div id="timer"></div></div><div id="slide"></div>');
    els = { clock: d.getElementById('clock'), mode: d.getElementById('mode'), timer: d.getElementById('timer') };
    const desk = window.cmDesktop && window.cmDesktop.isDesktop ? window.cmDesktop : null;
    if (desk) {   // the desktop app puts this window full screen on the chosen screen itself
      d.body.classList.add('full');
      d.addEventListener('dblclick', () => desk.stageFullscreen && desk.stageFullscreen());
    } else {
      const fs = d.createElement('div'); fs.className = 'fs';
      fs.innerHTML = '<div>Click here to fill this screen<small>Stage display · press Esc to leave fullscreen</small></div>';
      d.body.appendChild(fs);
      const goFull = () => d.documentElement.requestFullscreen().catch(() => {});
      fs.addEventListener('click', goFull);
      d.addEventListener('dblclick', () => { if (d.fullscreenElement) d.exitFullscreen(); else goFull(); });
      d.addEventListener('fullscreenchange', () => d.body.classList.toggle('full', !!d.fullscreenElement));
    }
    let idle;
    d.addEventListener('mousemove', () => { d.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => d.body.classList.add('idle'), 2000); });
    d.addEventListener('keydown', e => onKey && onKey(e));
    win = w;
    display = new CMOutput.Display(d.getElementById('slide'), { animate: true, muted: true, stillBackground: true });
    display.setShape(shape);
    w.addEventListener('resize', () => display && display.scale());
    w.addEventListener('pagehide', () => { if (win === w) { win = null; display = null; els = null; } });
    // The clock ticks on the stage window's own timer (a visible window is not slowed down by the browser).
    ticker = w.setInterval(tick, 250);
    tick();
    if (lastState) render(lastState, lastTheme);
    return w;
  }

  // The projector's state, without the background: white text on black, a video slide as its still first frame.
  function render(state, theme) {
    lastState = state; lastTheme = theme;
    if (!isOpen()) return;
    let slide = state.slide;
    if (slide && slide.custom && slide.custom.layout === 'video') slide = Object.assign({}, slide, { custom: Object.assign({}, slide.custom, { videoUrl: '' }) });
    const th = Object.assign({}, theme, { bg: '#000000', fg: '#ffffff', bgImage: '', bgVideo: '', dim: 0, shadow: false });
    display.render(Object.assign({}, state, { slide }), th);
    const m = state.mode || 'live';
    const label = { black: 'BLACK', clear: 'CLEAR', logo: 'LOGO' }[m] || '';
    const html = label ? `<span class="${m}">${label}</span>` : '';
    if (els.mode._h !== html) { els.mode.innerHTML = html; els.mode._h = html; }
  }
  function setTimer(t) { timer = Object.assign({ run: false, end: 0, left: 0, dur: 0 }, t || {}); tick(); }
  function isOpen() {
    if (win && win.closed) { win = null; display = null; els = null; }
    return !!(win && display);
  }
  function close() { if (win && !win.closed) win.close(); win = null; display = null; els = null; }
  function move(screen) {
    if (!isOpen() || !screen) return false;
    try { win.moveTo(screen.availLeft, screen.availTop); win.resizeTo(screen.availWidth, screen.availHeight); return true; } catch (e) { return false; }
  }

  function setShape(s) { shape = s || 'auto'; if (display) display.setShape(shape); }
  window.CMStage = { open, render, setTimer, isOpen, close, move, fmt, setShape, get window() { return isOpen() ? win : null; } };
})();
