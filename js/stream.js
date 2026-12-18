/* Live stream output — the stream window for online sharing, and (1.5.0) the Stream Screen.
   It shows the camera (or a green-screen or black background, for keying in OBS or a video switcher) with the live
   song lyrics and Bible verses as a lower third. OBS, Zoom, Teams or Meet capture or share the stream window; the Stream
   Screen is one of the screens of Activate screen (a TV in the kids room, say).
   The lower third follows the live slide: it hides on Clear, Black and Logo, and can be hidden for the stream only.
   ES2017, like output.js. */
(function () {
  'use strict';
  const W = 1920, H = 1080;
  const BAND = { small: 0.22, medium: 0.28, large: 0.34 };   // height of the lower third, as a share of the frame
  const GREEN = '#00b140';                                     // the usual chroma-key green
  const MIN_FONT = 24;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Padding of the text box for each style: [top, right/left, bottom], plus the outer margin of the "box" style.
  const PAD = { band: [26, 110, 34], box: [22, 44, 26], text: [20, 110, 46] };
  const BOX_MARGIN = { side: 96, bottom: 56 };

  const CSS = `
.lt-wrap{position:relative;width:100%;height:100%;overflow:hidden;background:#000}
.lt-stage{position:absolute;left:0;top:0;width:${W}px;height:${H}px;transform-origin:0 0;overflow:hidden;background:#000}
.lt-cam{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:cover;display:none;background:#000}
.lt-wrap.camera .lt-cam{display:block}
.lt-layer{position:absolute;left:0;right:0;bottom:0;display:flex;align-items:flex-end;justify-content:center;transition-property:opacity;transition-timing-function:ease}
.lt-layer.out{opacity:0}
.lt-bar{box-sizing:border-box;display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center;color:#fff}
.lt-layer.band .lt-bar,.lt-layer.text .lt-bar{width:100%;height:100%}
.lt-layer.band .lt-bar{padding:${PAD.band[0]}px ${PAD.band[1]}px ${PAD.band[2]}px;background:linear-gradient(180deg,rgba(6,10,18,0) 0,rgba(6,10,18,.76) 28px,rgba(6,10,18,.86) 100%)}
.lt-layer.box .lt-bar{max-width:${W - 2 * BOX_MARGIN.side}px;margin:0 ${BOX_MARGIN.side}px ${BOX_MARGIN.bottom}px;padding:${PAD.box[0]}px ${PAD.box[1]}px ${PAD.box[2]}px;border-radius:18px;background:rgba(6,10,18,.84);box-shadow:0 10px 40px rgba(0,0,0,.35)}
.lt-layer.text .lt-bar{padding:${PAD.text[0]}px ${PAD.text[1]}px ${PAD.text[2]}px;text-shadow:0 0 3px #000,0 2px 6px #000,0 4px 24px rgba(0,0,0,.9)}
.lt-wrap.key .lt-layer.band .lt-bar{background:#0b0f17}
.lt-wrap.key .lt-layer.box .lt-bar{background:#0b0f17;box-shadow:none}
.lt-wrap.key .lt-layer.text .lt-bar{text-shadow:-2px -2px 0 #000,2px -2px 0 #000,-2px 2px 0 #000,2px 2px 0 #000,0 3px 0 #000}
.lt-label{font-size:30px;line-height:1.2;letter-spacing:.06em;text-transform:uppercase;opacity:.85;margin-bottom:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
.lt-text{line-height:1.2;font-weight:600;text-wrap:balance;overflow:hidden;max-width:100%}
.lt-text .ln{display:block}
.lt-text sup{font-size:.55em;vertical-align:.6em;opacity:.75;margin:0 .15em 0 .3em}
.lt-stage>.lt-whole{position:absolute;left:0;top:0;width:100%;height:100%;display:none}
.lt-tgrid{display:flex;width:100%;text-align:left;line-height:1.15}
.lt-tc{flex:1 1 0;min-width:0}
.lt-tc+.lt-tc{margin-left:1.4em}
.lt-tl{display:block;font-size:.6em;letter-spacing:.07em;text-transform:uppercase;opacity:.8}
.lt-tv{display:block;font-weight:600;white-space:nowrap}
`;
  function ensureCss(doc) {
    if (doc.getElementById('lt-css')) return;
    const st = doc.createElement('style');
    st.id = 'lt-css'; st.textContent = CSS;
    doc.head.appendChild(st);
  }

  // The words of a slide for the lower third. Lyrics are joined in pairs (4 lines → 2 longer lines) unless
  // Settings says to keep every line on its own; Bible verses run on as one paragraph.
  // Custom slides: the text (the heading goes in the label above it); a picture-only or video slide shows nothing.
  function customLines(c) {
    if (c && String(c.ltText || '').trim()) return String(c.ltText).split('\n').map(l => l.trim()).filter(Boolean);   // 17.5: the slide's own lower-third text
    if (!c || c.layout === 'image' || c.layout === 'video') return [];
    const lines = String(c.text || '').split('\n').map(l => l.trim()).filter(Boolean);
    return lines.length ? lines : (c.heading ? [c.heading] : []);
  }
  // The tithes slide (17.5): on the stream the lower third shows only the online giving details, in two columns —
  // Account Name and Account Details on the left, Code and Reference on the right, each label above its value.
  const TITHE_LT = [[['name', 'Account Name'], ['number', 'Account Details']], [['code', 'Code'], ['reference', 'Reference']]];
  function tithesGridHTML(t) {
    return '<div class="lt-tgrid">' + TITHE_LT.map(col => '<div class="lt-tc">' + col.filter(r => t[r[0]])
      .map(r => '<span class="lt-tl">' + r[1] + '</span><span class="lt-tv">' + esc(t[r[0]]).replace(/-/g, '\u2011') + '</span>').join('') + '</div>').join('') + '</div>';
  }
  function tithesLines(t) {
    const items = [['Account Name', t.name], ['Account Details', t.number], ['Code', t.code], ['Reference', t.reference]]
      .filter(p => p[1]).map(p => p[0] + ': ' + p[1]);
    return [items.slice(0, 2).join('   ·   '), items.slice(2).join('   ·   ')].filter(Boolean);
  }
  function lowerThirdHTML(slide, theme) {
    if (slide.tithes) return tithesLines(slide.tithes).map(l => '<span class="ln">' + esc(l).replace(/-/g, '\u2011') + '</span>').join('');
    if (slide.verses) return slide.verses.map(v => (theme.verseNumbers ? '<sup>' + v.n + '</sup>' : '') + esc(v.t)).join(' ');
    let lines = slide.custom ? customLines(slide.custom) : (slide.lines || []).map(l => (theme.uppercase ? l.toUpperCase() : l));
    if (theme.ltJoin !== false && lines.length > 2) {
      const pairs = [];
      for (let i = 0; i < lines.length; i += 2) pairs.push(lines.slice(i, i + 2).join(' '));
      lines = pairs;
    }
    return lines.map(l => '<span class="ln">' + esc(l) + '</span>').join('');
  }
  function lowerThirdLabel(slide, theme) {
    if (slide.tithes) return '';
    if (slide.verses) return theme.ltRef !== false ? (slide.footer || '') : '';
    if (slide.custom) { const c = slide.custom; return c.layout !== 'image' && c.layout !== 'video' && c.heading && (String(c.text || '').trim() || String(c.ltText || '').trim()) ? c.heading : ''; }
    return theme.ltSongTitle ? (slide.title || '') : '';
  }

  class LowerThird {
    // container: element to fill. opts: { animate: bool }
    constructor(container, opts) {
      this.c = container;
      this.doc = container.ownerDocument;
      this.opts = opts || {};
      ensureCss(this.doc);
      this.c.classList.add('lt-wrap');
      this.c.innerHTML = '<div class="lt-stage"><video class="lt-cam" autoplay muted playsinline></video><div class="lt-layers"></div></div>';
      this.stage = this.c.querySelector('.lt-stage');
      this.video = this.c.querySelector('.lt-cam');
      this.layers = this.c.querySelector('.lt-layers');
      this.key = null;
      this.W = W;   // 1.5.0: the frame's width (the Stream Screen's Slide shape); always 1080 high
      this.setBackground('black');
      this.scale();
      const win = this.doc.defaultView;
      if (win.ResizeObserver) { this.ro = new win.ResizeObserver(() => this.scale()); this.ro.observe(this.c); }
      else win.addEventListener('resize', () => this.scale());
    }
    scale() {
      const w = this.c.clientWidth, h = this.c.clientHeight;
      if (!w || !h) return;
      const s = Math.min(w / this.W, h / H);
      this.stage.style.transform = 'translate(' + (w - this.W * s) / 2 + 'px,' + (h - H * s) / 2 + 'px) scale(' + s + ')';
    }
    // 1.5.0: the frame's shape, as width ÷ height (16:9 unless the Stream Screen has another Slide shape); true if changed.
    // The camera fills the frame and the lower third runs across its width.
    setFrame(ratio) {
      const w = Math.round(H * (ratio > 0 ? ratio : W / H));
      if (w === this.W) return false;
      this.W = w; this.stage.style.width = w + 'px'; this.key = null;
      this.scale();
      return true;
    }
    // The whole slide on the stream (17.5): drawn like the projector (js/output.js), over the camera; a video slide as
    // its first frame. Pages without the slide renderer (output.js) just show nothing for it.
    showWhole(slide, theme) {
      if (!slide) { if (this.whole) this.whole.style.display = 'none'; return; }
      if (!window.CMOutput) return;
      if (!this.whole) {
        this.whole = this.doc.createElement('div');
        this.whole.className = 'lt-whole';
        this.stage.insertBefore(this.whole, this.layers);   // above the camera, under the lower third
        this.wholeDisplay = new CMOutput.Display(this.whole, { animate: true, muted: true, stillBackground: true });
      }
      this.whole.style.display = 'block';
      let c = slide.custom;
      if (c.layout === 'video') c = Object.assign({}, c, { layout: 'image', image: c.poster || '', poster: '', videoUrl: '' });
      this.wholeDisplay.scale();
      this.wholeDisplay.render({ slide: Object.assign({}, slide, { custom: c }), mode: 'live' }, Object.assign({}, theme, { bgVideo: '' }));
    }
    // 'camera' (the video), 'green' (chroma key), 'black', or 'transparent' (the OBS link: the page itself is see-through).
    // Bars around a non-16:9 window take the same colour.
    setBackground(kind) {
      this.kind = kind;
      const col = kind === 'green' ? GREEN : kind === 'transparent' ? 'transparent' : '#000';
      this.c.style.background = col; this.stage.style.background = col;
      this.c.classList.toggle('camera', kind === 'camera');
      // Keying (green screen / black): solid colours and hard edges, so nothing half-transparent tints or fringes.
      this.c.classList.toggle('key', kind === 'green' || kind === 'black');
    }
    setStream(stream) {
      try {
        this.video.srcObject = stream || null;
        if (stream) { const p = this.video.play(); if (p && p.catch) p.catch(() => {}); }
      } catch (e) { /* ignore */ }
    }
    // state: { slide, mode } as for the other outputs; hidden: the operator hid the lower third for the stream.
    render(state, theme, hidden) {
      const live = state && (state.mode === 'live' || !state.mode);
      let slide = !hidden && live ? state.slide : null;
      // 17.5: a presentation slide set to "The whole slide" for the live stream fills the frame instead of a lower third
      const whole = slide && slide.custom && slide.custom.stream === 'slide' ? slide : null;
      this.showWhole(whole, theme);
      if (whole) slide = null;
      const size = BAND[theme.ltSize] ? theme.ltSize : 'medium';
      const style = PAD[theme.ltStyle] ? theme.ltStyle : 'band';
      const html = slide ? lowerThirdHTML(slide, theme) : '';
      const label = slide ? lowerThirdLabel(slide, theme) : '';
      const key = slide ? JSON.stringify([html, label, size, style, theme.font, theme.ltMaxFont, this.W]) : '';
      if (key === this.key) return;
      this.key = key;
      const dur = this.opts.animate ? (theme.fade || 0) : 0;
      Array.prototype.slice.call(this.layers.children).forEach(old => {
        if (!dur) { old.remove(); return; }
        old.style.transitionDuration = dur + 'ms';
        old.classList.add('out');
        setTimeout(() => old.remove(), dur + 50);
      });
      if (!slide || !html) return;
      const bandH = Math.round(H * BAND[size]);
      if (slide.tithes) {   // 17.5: the tithes details in two columns, in the lower third's own style and size
        const tl = this.doc.createElement('div');
        tl.className = 'lt-layer ' + style;
        tl.style.height = bandH + 'px';
        tl.innerHTML = '<div class="lt-bar">' + tithesGridHTML(slide.tithes) + '</div>';
        tl.firstChild.style.fontFamily = theme.font || '';
        if (dur) { tl.style.opacity = '0'; tl.style.transitionDuration = dur + 'ms'; }
        this.layers.appendChild(tl);
        // as large as the lower-third settings allow, smaller if it doesn't fit the band or a value its column
        const grid = tl.querySelector('.lt-tgrid'), cols = Array.prototype.slice.call(grid.children), p = PAD[style];
        const room = bandH - p[0] - p[2] - (style === 'box' ? BOX_MARGIN.bottom : 0);
        let px = Math.max(MIN_FONT, Math.min(140, +theme.ltMaxFont || 64));
        grid.style.fontSize = px + 'px';
        while (px > MIN_FONT && (grid.scrollHeight > room || cols.some(c => c.scrollWidth > c.clientWidth + 1))) { px -= 2; grid.style.fontSize = px + 'px'; }
        if (dur) { void tl.offsetWidth; tl.style.opacity = '1'; }
        return;
      }
      const layer = this.doc.createElement('div');
      layer.className = 'lt-layer ' + style;
      layer.style.height = bandH + 'px';
      layer.innerHTML = '<div class="lt-bar">' + (label ? '<div class="lt-label">' + esc(label) + '</div>' : '') + '<div class="lt-text' + (slide.verses && !slide.tithes ? ' bible' : '') + '">' + html + '</div></div>';
      const bar = layer.firstChild;
      bar.style.fontFamily = theme.font || '';
      if (dur) { layer.style.opacity = '0'; layer.style.transitionDuration = dur + 'ms'; }
      this.layers.appendChild(layer);
      const pad = PAD[style];
      if (style === 'box') bar.style.maxWidth = (this.W - 2 * BOX_MARGIN.side) + 'px';
      const availW = (style === 'box' ? this.W - 2 * BOX_MARGIN.side : this.W) - 2 * pad[1];
      const availH = bandH - pad[0] - pad[2] - (style === 'box' ? BOX_MARGIN.bottom : 0) - (label ? 44 : 0);
      this.fit(bar.querySelector('.lt-text'), availW, availH, Math.max(MIN_FONT, Math.min(140, +theme.ltMaxFont || 64)), bar.style.fontFamily);
      if (dur) { void layer.offsetWidth; layer.style.opacity = '1'; }
    }
    // Largest font size (MIN_FONT…max) at which the words fit the lower third, measured off-screen.
    fit(el, availW, availH, max, font) {
      const doc = this.doc;
      let m = doc.getElementById('lt-measure');
      if (!m) {
        m = doc.createElement('div');
        m.id = 'lt-measure';
        m.setAttribute('aria-hidden', 'true');
        m.style.cssText = 'position:absolute;left:-40000px;top:0;visibility:hidden;pointer-events:none';
        doc.body.appendChild(m);
      }
      m.style.width = availW + 'px'; m.style.fontFamily = font;
      m.textContent = '';
      const c = el.cloneNode(true);
      m.appendChild(c);
      const fits = px => { c.style.fontSize = px + 'px'; return c.scrollHeight <= availH && c.scrollWidth <= availW + 2; };
      const largest = () => {
        if (fits(max)) return max;
        let lo = MIN_FONT, hi = max;
        while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (fits(mid)) lo = mid; else hi = mid; }
        return lo;
      };
      // Lyrics read best with every line on one line (a clean two-line lower third): take that unless it makes the
      // words much smaller than letting them wrap. Bible verses (one paragraph) always wrap.
      let size, nowrap = false;
      if (el.querySelector('.ln')) {
        c.style.whiteSpace = 'nowrap';
        const one = largest();
        c.style.whiteSpace = '';
        const wrapped = largest();
        nowrap = one >= Math.max(MIN_FONT + 8, Math.round(wrapped * 0.72));
        size = nowrap ? one : wrapped;
      } else size = largest();
      m.textContent = '';
      el.style.whiteSpace = nowrap ? 'nowrap' : '';
      el.style.fontSize = size + 'px';
    }
  }

  /* ---------- 1.5.0: the stream on this computer: the stream window and the Stream Screen ----------
     The stream window (as before): an ordinary window to share in Zoom, Teams or Google Meet, or to capture in OBS on
     this computer — silent and 16:9, whatever the Stream Screen does. The Stream Screen: the stream as one of the screens
     of Activate screen (a TV in the kids room, say), full screen there, in its own Slide shape, with the camera's sound on
     a speaker chosen for it (off at first). Both can be open at once; both show the same camera and lower third. */
  let src = { kind: 'camera', deviceId: '' }, camStream = null;
  const outs = {
    window: { name: 'cm-stream', title: 'Zoom/OBS — WorshipLink', size: 'popup,width=1280,height=720', win: null, display: null },
    screen: { name: 'cm-stream-screen', title: 'Stream Screen — WorshipLink', size: 'popup,width=960,height=540', win: null, display: null, screen: true, ratio: 0, sound: '' }
  };
  const FS_CSS = '.fs{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.55);cursor:pointer;z-index:5}' +
    '.fs div{font:600 22px system-ui,sans-serif;background:#e2b04a;color:#1b1505;padding:16px 26px;border-radius:12px;box-shadow:0 10px 40px rgba(0,0,0,.5);text-align:center;line-height:1.4}' +
    '.fs small{display:block;font-weight:400;font-size:14px;opacity:.8}body.full .fs{display:none}';
  function alive(o) {
    if (o.win && o.win.closed) { o.win = null; o.display = null; }
    return !!o.win;
  }
  const isOpen = () => alive(outs.window);
  const isScreenOpen = () => alive(outs.screen);
  const openOuts = () => [outs.window, outs.screen].filter(alive);

  // Opens the window at once (inside the click, or pop-up blockers stop it). onClose: called when it is closed;
  // onFrame (the Stream Screen): its shape changed, so the lower third is drawn again.
  function openOutlet(o, onKey, onClose, onFrame) {
    if (alive(o)) { o.win.focus(); return o.win; }
    const w = window.open('', o.name, o.size);
    if (!w) return null;
    const d = w.document;
    // The window may still be open from before this page was reloaded: stop its old camera first.
    Array.prototype.forEach.call(d.querySelectorAll('video'), v => {
      const s = v.srcObject;
      if (s && s.getTracks) s.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* ignore */ } });
    });
    d.title = o.title;
    d.body.innerHTML = '';
    const st = d.createElement('style');
    st.textContent = 'html,body{margin:0;height:100%;background:#000;overflow:hidden}#lt{position:fixed;left:0;top:0;right:0;bottom:0}body.idle{cursor:none}' + (o.screen ? FS_CSS : '');
    d.head.appendChild(st);
    const box = d.createElement('div'); box.id = 'lt'; d.body.appendChild(box);
    const desk = window.cmDesktop && window.cmDesktop.isDesktop ? window.cmDesktop : null;
    // No buttons or hints on the stream window: whatever is on it goes out on the stream. Double-click = full screen.
    // The Stream Screen, on the website, asks for one click to fill its screen (like the Main Screen and the Stage);
    // the desktop app puts it full screen itself.
    if (o.screen && desk) d.body.classList.add('full');
    else if (o.screen) {
      const fs = d.createElement('div'); fs.className = 'fs';
      fs.innerHTML = '<div>Click here to fill this screen<small>Stream Screen · press Esc to leave fullscreen</small></div>';
      d.body.appendChild(fs);
      fs.addEventListener('click', () => d.documentElement.requestFullscreen().catch(() => {}));
    }
    d.addEventListener('dblclick', () => {
      if (o.screen && desk) { if (desk.streamFullscreen) desk.streamFullscreen(); return; }
      if (d.fullscreenElement) d.exitFullscreen().catch(() => {});
      else d.documentElement.requestFullscreen().catch(() => {});
    });
    d.addEventListener('fullscreenchange', () => { if (!desk) d.body.classList.toggle('full', !!d.fullscreenElement); if (o.display) { frame(o); o.display.scale(); } });
    let idle;
    d.addEventListener('mousemove', () => { d.body.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => d.body.classList.add('idle'), 1500); });
    d.addEventListener('keydown', e => { if (onKey) onKey(e); });
    if (o.screen) d.addEventListener('pointerdown', () => { if (o.display && o.sound && o.display.video.muted) applySound(o); });   // a blocked sound, after a click
    w.addEventListener('resize', () => { if (o.display) { frame(o); o.display.scale(); } });
    w.addEventListener('beforeunload', () => setTimeout(() => { if (!openOuts().length) stopCamera(); if (onClose) onClose(); }, 50));
    o.win = w; o.onFrame = onFrame || null;
    o.display = new LowerThird(box, { animate: true });
    o.display.setBackground(src.kind === 'camera' ? 'black' : src.kind);
    frame(o);
    return w;
  }
  function closeOutlet(o) {
    const w = o.win;
    o.win = null; o.display = null;
    if (w && !w.closed) w.close();
    if (!openOuts().length) stopCamera();
  }
  // 1.5.0: the Stream Screen's shape: its Slide shape, or Match screen (the shape of the screen it fills)
  function frame(o) {
    if (!o.screen || !o.display) return;
    const r = o.ratio > 0 ? o.ratio : o.win && o.win.innerHeight > 0 ? Math.max(1.2, Math.min(2.4, o.win.innerWidth / o.win.innerHeight)) : W / H;
    if (o.display.setFrame(r) && o.onFrame) o.onFrame();
  }
  // 1.5.0: the Stream Screen's sound: the camera's (when it sends sound) on the speaker chosen for it, or none.
  // Resolves with a note to show ('' when all is well).
  async function applySound(o) {
    if (!o.display) return '';
    const v = o.display.video, want = o.sound, s = v.srcObject;
    if (!want || !s || !s.getAudioTracks || !s.getAudioTracks().length) { v.muted = true; return ''; }
    if (typeof v.setSinkId === 'function') {
      try { if (v.sinkId !== want) await v.setSinkId(want); }
      catch (e) { v.muted = true; return 'The speaker chosen for the Stream Screen isn’t connected, so it has no sound. Choose it again under Stream Screen → Sound.'; }
    } else { v.muted = true; return 'This browser can’t choose a speaker, so the Stream Screen has no sound. The desktop app, Chrome and Edge can.'; }
    v.muted = false;
    try { await v.play(); } catch (e) { v.muted = true; return 'The browser kept the Stream Screen silent: click the Stream Screen once for its sound.'; }
    return '';
  }

  function stopCamera() {
    if (camStream) { camStream.getTracks().forEach(t => { try { t.stop(); } catch (e) { /* ignore */ } }); camStream = null; }
  }
  function show(o, stream, mirror) {
    o.display.setStream(stream || null);
    o.display.video.style.transform = mirror ? 'scaleX(-1)' : '';
    if (o.screen) applySound(o);
  }

  // Switches the stream's background, in both places. Resolves with a note to show (or ''), rejects with the camera error.
  async function setSource(next) {
    src = Object.assign({}, src, next || {});
    const list = openOuts();
    if (!list.length) return '';
    list.forEach(o => o.display.setBackground(src.kind));
    stopCamera();
    if (src.kind !== 'camera') { list.forEach(o => show(o, null)); return ''; }
    // 1.4.0: one of WorshipLink's cameras (a phone or a camera set up in Connect → Cameras): its picture comes from js/cameras.js
    const slot = /^slot:(\d)$/.exec(src.deviceId || '');
    if (slot) { showSlot(+slot[1]); return ''; }
    const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) throw Object.assign(new Error('This browser cannot use a camera here'), { name: 'NotSupportedError' });
    const want = { width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } };
    let note = '';
    if (src.deviceId) want.deviceId = { exact: src.deviceId };
    try {
      camStream = await md.getUserMedia({ video: want, audio: false });
    } catch (e) {
      if (!src.deviceId || (e.name !== 'OverconstrainedError' && e.name !== 'NotFoundError')) throw e;
      delete want.deviceId;   // the chosen camera is unplugged: take the default one
      camStream = await md.getUserMedia({ video: want, audio: false });
      note = 'The chosen camera was not found, so the default camera is used.';
    }
    if (!openOuts().length) { stopCamera(); return ''; }
    openOuts().forEach(o => show(o, camStream));
    return note;
  }

  function showSlot(n) {
    const C = window.CMCameras;
    openOuts().forEach(o => show(o, C ? C.stream(n) : null, C && C.mirror(n)));
  }
  // 1.4.0: a camera's picture changed (a phone came back after a drop, a setting changed): show the new one
  function slotChanged(n) { if (openOuts().length && src.kind === 'camera' && src.deviceId === 'slot:' + n) showSlot(n); }

  // The website: the Stream Screen onto a screen (the desktop app does this itself, with the screen's id)
  function moveScreen(sc) {
    const o = outs.screen;
    if (!alive(o) || !sc) return false;
    try { o.win.moveTo(sc.availLeft, sc.availTop); o.win.resizeTo(sc.availWidth, sc.availHeight); return true; } catch (e) { return false; }
  }

  // The cameras of this computer. ask: first ask for camera permission (needed once for their names).
  async function cameras(ask) {
    const md = navigator.mediaDevices;
    if (!md || !md.enumerateDevices) return [];
    if (ask) {
      const s = await md.getUserMedia({ video: true, audio: false });
      s.getTracks().forEach(t => t.stop());
    }
    const list = (await md.enumerateDevices()).filter(d => d.kind === 'videoinput');
    return list.map((d, i) => ({ id: d.deviceId, label: d.label || '', name: d.label || 'Camera ' + (i + 1) }));
  }

  window.CMStream = {
    LowerThird, lowerThirdHTML, setSource, cameras, slotChanged,
    // the stream window
    open: (onKey, onClose) => openOutlet(outs.window, onKey, onClose),
    close: () => closeOutlet(outs.window),
    isOpen,
    display: () => (isOpen() ? outs.window.display : null),
    get window() { return isOpen() ? outs.window.win : null; },   // 1.4.0: Share a screen puts its picture over this window
    // 1.5.0: the Stream Screen
    openScreen: (onKey, onClose, onFrame) => openOutlet(outs.screen, onKey, onClose, onFrame),
    closeScreen: () => closeOutlet(outs.screen),
    isScreenOpen, moveScreen,
    screenDisplay: () => (isScreenOpen() ? outs.screen.display : null),
    get screenWindow() { return isScreenOpen() ? outs.screen.win : null; },
    setScreenShape(ratio) { outs.screen.ratio = ratio > 0 ? ratio : 0; frame(outs.screen); },
    setScreenSound(id) { outs.screen.sound = id || ''; return applySound(outs.screen); },
    // both places: drawn alike (js/app.js updateOutputs), and Share a screen covers both
    displays: () => openOuts().map(o => o.display),
    windows: () => openOuts().map(o => o.win),
    get source() { return Object.assign({}, src); },
    get cameraOn() { return !!camStream; },
    get slot() { const m = /^slot:(\d)$/.exec(src.kind === 'camera' ? src.deviceId || '' : ''); return openOuts().length && m ? +m[1] : 0; }
  };
})();
